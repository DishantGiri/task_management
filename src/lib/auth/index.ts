import dns from "node:dns";
import net from "node:net";
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { prisma } from "@/lib/prisma";
import { invalidateWorkspaceCache } from "@/lib/cache/redis";
import {
  findMatchingHrmsEmployee,
  resolveOrCreateDepartmentId,
} from "@/lib/hrms";
import { getDiceBearAvatarUrl } from "@/lib/avatar";
import { authConfig, SUPER_ADMIN_EMAIL } from "./auth.config";

/**
 * Checks whether a Google OAuth profile picture is an actual uploaded photo.
 * Uses Google People API (when available with the granted access token) to
 * detect Google's auto-generated letter placeholder (`default: true`).
 * Returns `null` when the user has no real Google profile image so we can
 * fall back to a deterministic DiceBear avatar.
 */
async function resolveGoogleAvatar(
  rawPicture: string | null | undefined,
  accessToken?: string | null
): Promise<string | null> {
  const trimmed = rawPicture?.trim();
  if (!trimmed) return null;

  // Known Google placeholder URL markers
  if (
    trimmed.includes("default-user") ||
    trimmed.includes("/photo.jpg") ||
    trimmed.includes("AAAAAAAAAAI/AAAAAAAAAAA")
  ) {
    return null;
  }

  if (!accessToken) return trimmed;

  try {
    const res = await fetch(
      "https://people.googleapis.com/v1/people/me?personFields=photos",
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(2000),
      }
    );
    if (res.ok) {
      const data = (await res.json()) as {
        photos?: Array<{
          url?: string;
          default?: boolean;
          metadata?: { primary?: boolean };
        }>;
      };
      const primary =
        data.photos?.find((p) => p.metadata?.primary) ?? data.photos?.[0];
      if (primary?.default === true) {
        return null;
      }
    }
  } catch {
    // People API may not be enabled or may time out — fall back to rawPicture
  }

  return trimmed;
}

// Force IPv4 for Google OAuth endpoints to prevent Node 22 undici IPv6 ETIMEDOUT
try {
  dns.setDefaultResultOrder("ipv4first");
  if (typeof net.setDefaultAutoSelectFamily === "function") {
    net.setDefaultAutoSelectFamily(false);
  }
  const originalLookup = dns.lookup.bind(dns) as (
    ...args: unknown[]
  ) => unknown;
  // @ts-expect-error override dns.lookup to filter out unreachable IPv6 AAAA records for Google hosts
  dns.lookup = function (
    hostname: string,
    options: unknown,
    callback?: unknown
  ) {
    const isGoogleHost =
      typeof hostname === "string" &&
      (hostname.endsWith("google.com") || hostname.endsWith("googleapis.com"));

    if (typeof options === "function") {
      return originalLookup(
        hostname,
        isGoogleHost ? { family: 4 } : {},
        options
      );
    }

    if (isGoogleHost && typeof options === "object" && options !== null) {
      const opts = { ...(options as Record<string, unknown>) };
      if (opts.all) {
        return originalLookup(
          hostname,
          opts,
          (err: NodeJS.ErrnoException | null, addresses: unknown) => {
            if (Array.isArray(addresses)) {
              const ipv4Only = addresses.filter(
                (a: { family?: number }) => a.family === 4
              );
              return (callback as CallableFunction)(
                err,
                ipv4Only.length > 0 ? ipv4Only : addresses
              );
            }
            return (callback as CallableFunction)(err, addresses);
          }
        );
      }
      opts.family = 4;
      return originalLookup(hostname, opts, callback);
    }

    return originalLookup(hostname, options, callback);
  };
} catch {
  // Ignore if unsupported in edge runtime
}

export interface GoogleIdentity {
  /** Verified Google account email. */
  email: string;
  name?: string | null;
  picture?: string | null;
  /** Google OAuth access token, when available (used to detect placeholder avatars). */
  accessToken?: string | null;
}

/**
 * Creates or updates the Taskquay user for a verified Google identity,
 * applying HRMS auto-approval and the ADMIN approval hold. Shared by the
 * NextAuth web sign-in and the native mobile Google sign-in so both follow
 * exactly the same account rules. Returns the user id.
 */
export async function provisionGoogleUser(input: GoogleIdentity): Promise<string> {
  let userId = "";

  const email = input.email.toLowerCase().trim();
  const isSuperAdmin = email === SUPER_ADMIN_EMAIL;
  const googleAvatar = await resolveGoogleAvatar(
    input.picture,
    input.accessToken
  );

  const existing = await prisma.user.findUnique({
    where: { email },
  });

  if (isSuperAdmin) {
    const superAdminName = existing?.name || input.name || "Dishant Giri";
    const adminUser = await prisma.user.upsert({
      where: { email },
      update: {
        role: "ADMIN",
        status: "ACTIVE",
        name: superAdminName,
        avatarUrl:
          existing?.avatarUrl ||
          googleAvatar ||
          getDiceBearAvatarUrl(superAdminName),
        ...(googleAvatar ? { googleAvatarUrl: googleAvatar } : {}),
      },
      create: {
        name: input.name || "Dishant Giri",
        email,
        passwordHash: "",
        avatarUrl:
          googleAvatar ||
          getDiceBearAvatarUrl(input.name || "Dishant Giri"),
        googleAvatarUrl: googleAvatar || null,
        role: "ADMIN",
        status: "ACTIVE",
        designation: "Company Administrator",
      },
    });
    userId = adminUser.id;
    await invalidateWorkspaceCache();
    return userId;
  }

  if (!existing) {
    // Auto-approve immediately if the employee exists in Fishtail HRMS
    const hrmsMatch = await findMatchingHrmsEmployee({
      email,
      name: input.name,
      googleAvatar,
    });

    const displayName =
      input.name?.trim() || hrmsMatch?.name?.trim() || email.split("@")[0];
    const isPreApproved = Boolean(hrmsMatch);
    const mappedDepartmentId = hrmsMatch?.profession
      ? await resolveOrCreateDepartmentId(prisma, hrmsMatch.profession)
      : null;

    const created = await prisma.user.create({
      data: {
        name: displayName,
        email,
        passwordHash: "",
        avatarUrl:
          googleAvatar ||
          hrmsMatch?.pictureUrl ||
          getDiceBearAvatarUrl(displayName),
        googleAvatarUrl: googleAvatar || hrmsMatch?.pictureUrl || null,
        role: "EMPLOYEE",
        status: isPreApproved ? "ACTIVE" : "PENDING",
        designation: isPreApproved
          ? hrmsMatch?.profession || "Team Member"
          : "Awaiting Admin Approval",
        departmentId: mappedDepartmentId,
      },
    });
    userId = created.id;

    if (!isPreApproved) {
      // Notify all active Admins that a non-HRMS sign-in is on hold awaiting role & approval
      const admins = await prisma.user.findMany({
        where: { role: "ADMIN", status: "ACTIVE" },
        select: { id: true },
      });
      if (admins.length > 0) {
        await prisma.notification.createMany({
          data: admins.map((adm) => ({
            userId: adm.id,
            actorId: created.id,
            type: "PROJECT_ADDED",
            title: `Approval needed: ${displayName}`,
            message: `${displayName} (${email}) signed in with Google and is on hold awaiting role assignment and approval.`,
            link: "/team?status=PENDING",
          })),
        });
      }
    }
  } else {
    // If user was previously on hold (PENDING/INVITED) or has no department yet, check HRMS
    let shouldAutoApprove = false;
    let hrmsProfession: string | null = null;
    let hrmsPic: string | null = null;
    let mappedDepartmentId: string | null = null;

    if (
      existing.status === "PENDING" ||
      existing.status === "INVITED" ||
      !existing.departmentId
    ) {
      const hrmsMatch = await findMatchingHrmsEmployee({
        email,
        name: existing.name || input.name,
        googleAvatar,
      });
      if (hrmsMatch) {
        if (existing.status === "PENDING" || existing.status === "INVITED") {
          shouldAutoApprove = true;
        }
        hrmsProfession = hrmsMatch.profession || null;
        hrmsPic = hrmsMatch.pictureUrl || null;
        if (!existing.departmentId && hrmsMatch.profession) {
          mappedDepartmentId = await resolveOrCreateDepartmentId(
            prisma,
            hrmsMatch.profession
          );
        }
      }
    }

    const resolvedName =
      existing.name || input.name || email.split("@")[0];
    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: {
        avatarUrl:
          existing.avatarUrl ||
          googleAvatar ||
          hrmsPic ||
          getDiceBearAvatarUrl(resolvedName),
        ...(googleAvatar || hrmsPic
          ? { googleAvatarUrl: googleAvatar || hrmsPic }
          : {}),
        name: resolvedName,
        ...(mappedDepartmentId ? { departmentId: mappedDepartmentId } : {}),
        ...(shouldAutoApprove
          ? {
              status: "ACTIVE",
              designation:
                !existing.designation ||
                existing.designation === "Awaiting Admin Approval"
                  ? hrmsProfession || "Team Member"
                  : existing.designation,
            }
          : {}),
      },
    });
    userId = updated.id;
  }

  await invalidateWorkspaceCache();
  return userId;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Google({
      clientId: process.env.CLIENT_ID || process.env.GOOGLE_CLIENT_ID || "",
      clientSecret:
        process.env.CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || "",
      authorization: {
        url: "https://accounts.google.com/o/oauth2/v2/auth",
        params: {
          prompt: "select_account",
          scope: "openid email profile",
          response_type: "code",
        },
      },
      token: "https://oauth2.googleapis.com/token",
      userinfo: "https://openidconnect.googleapis.com/v1/userinfo",
      issuer: "https://accounts.google.com",
      jwks_endpoint: "https://www.googleapis.com/oauth2/v3/certs",
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user, account, profile }) {
      if (account?.provider !== "google" || !user?.email) {
        return false;
      }

      const rawGoogleAvatar =
        (profile as { picture?: string } | undefined)?.picture ||
        user.image ||
        null;
      user.id = await provisionGoogleUser({
        email: user.email,
        name: user.name,
        picture: rawGoogleAvatar,
        accessToken: account.access_token,
      });
      return true;
    },
    async jwt({ token, user, trigger, session }) {
      if (user?.email) {
        const email = user.email.toLowerCase().trim();
        const dbUser = await prisma.user.findUnique({
          where: { email },
        });
        if (dbUser) {
          token.id = dbUser.id;
          token.email = dbUser.email;
          token.name = dbUser.name;
          token.role = dbUser.role;
          token.status = dbUser.status;
          token.designation = dbUser.designation;
          // Keep JWT cookie small for Nginx; live avatarUrl is fetched from DB via getCurrentUser()
          token.avatarUrl = null;
          token.departmentId = dbUser.departmentId;
        }
      }
      if (trigger === "update" && session) {
        if (session.name) token.name = session.name;
        if (session.designation !== undefined)
          token.designation = session.designation;
      }
      delete token.picture;
      return token;
    },
  },
});
