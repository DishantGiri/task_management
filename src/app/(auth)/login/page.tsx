"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "@/components/icons";
import { BrandLogo } from "@/components/shared/brand-logo";
import { googleLoginAction } from "@/actions/auth";

function LoginCard() {
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(false);
  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const authError = searchParams.get("error");

  useEffect(() => {
    let completed = false;
    const cleanup = () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };

    const completeLogin = () => {
      if (completed) return;
      completed = true;
      cleanup();
      try {
        popupRef.current?.close();
      } catch {
        // ignore close errors
      }
      popupRef.current = null;
      window.location.href = "/dashboard";
    };

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "lakshya-auth-complete") {
        completeLogin();
      }
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key === "taskquay-auth-complete" && event.newValue) {
        completeLogin();
      }
    };

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        bc = new BroadcastChannel("taskquay-auth");
        bc.onmessage = (event: MessageEvent) => {
          if (event.data?.type === "lakshya-auth-complete") {
            completeLogin();
          }
        };
      }
    } catch {
      // ignore BroadcastChannel errors
    }

    window.addEventListener("message", onMessage);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("storage", onStorage);
      if (bc) {
        try {
          bc.close();
        } catch {
          // ignore
        }
      }
      cleanup();
    };
  }, []);

  const handleGoogleSignIn = async () => {
    setLoading(true);

    // Open Google OAuth in a centered, scrollbar-free compact popup window
    const width = Math.min(520, Math.max(460, window.screen.availWidth - 40));
    const height = Math.min(680, Math.max(560, window.screen.availHeight - 80));
    const left = Math.max(
      0,
      Math.round(window.screenX + (window.outerWidth - width) / 2)
    );
    const top = Math.max(
      0,
      Math.round(window.screenY + (window.outerHeight - height) / 2)
    );

    const popup = window.open(
      "/google-popup",
      "lakshya-google-auth",
      `width=${width},height=${height},left=${left},top=${top},popup=yes,resizable=yes,scrollbars=no,toolbar=no,menubar=no,location=no,status=no`
    );

    // Fallback to full-page redirect only if the browser blocked popups
    if (!popup || popup.closed) {
      try {
        await googleLoginAction();
      } catch {
        // NextAuth signIn throws NEXT_REDIRECT which Next.js handles automatically
      }
      return;
    }

    popupRef.current = popup;
    popup.focus();

    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
    }

    // Detect popup close OR live session established (even if opener/channel was blocked)
    let tickCount = 0;
    let checkingSession = false;
    pollTimerRef.current = setInterval(async () => {
      tickCount += 1;
      const isClosed = !popupRef.current || popupRef.current.closed;

      if (!isClosed && tickCount % 3 !== 0) {
        return;
      }

      if (isClosed && pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }

      if (checkingSession) return;
      checkingSession = true;
      try {
        const res = await fetch("/api/auth/session", { cache: "no-store" });
        const session = res.ok ? await res.json() : null;
        if (session?.user?.email) {
          if (pollTimerRef.current) {
            clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          try {
            popupRef.current?.close();
          } catch {
            // ignore
          }
          popupRef.current = null;
          window.location.href = "/dashboard";
          return;
        }
      } catch {
        // ignore
      } finally {
        checkingSession = false;
      }

      if (isClosed) {
        popupRef.current = null;
        setLoading(false);
      }
    }, 500);
  };

  return (
    <div className="w-full max-w-[360px]">
      <div className="mb-10 lg:hidden">
        <Link
          href="/"
          aria-label="Taskquay home"
          className="inline-flex rounded-lg transition-opacity hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B55E27]/50"
        >
          <BrandLogo variant="full" size="md" />
        </Link>
      </div>

      <h1 className=" text-[30px] font-semibold leading-[1.15] tracking-[-0.02em] text-[#20232B] dark:text-[#F4F6FA]">
        Sign in to your team
      </h1>
      <p className="mt-3 text-[14.5px] leading-relaxed text-[#6B7280] dark:text-[#9AA1AD]">
        Use your company Google account.
      </p>

      {authError && (
        <div
          role="alert"
          className="mt-6 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12.5px] text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300"
        >
          Sign-in didn&apos;t finish. Please try again.
        </div>
      )}

      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={loading}
        className="group mt-8 flex h-[52px] w-full items-center justify-center gap-3 rounded-2xl border border-[#D5D9E2] bg-white text-[14.5px] font-medium text-[#20232B] shadow-none transition-[border-color,transform] hover:border-[#B55E27]/50 active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B55E27]/50 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-80 dark:border-white/[0.1] dark:bg-[#17191E] dark:text-[#F4F6FA] dark:hover:border-[#E29763]/50 dark:focus-visible:ring-offset-[#0E0F13]"
      >
        {loading ? (
          <Loader2 className="h-[18px] w-[18px] animate-spin text-[#B55E27] dark:text-[#E29763]" />
        ) : (
        <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
        )}
        {loading ? "Waiting for Google…" : "Continue with Google"}
      </button>
    </div>
  );
}

/* ------------------------------ side panel ------------------------------ */

function greeting(hour: number) {
  if (hour < 5) return "Working late";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function SidePanel() {
  // Rendered after mount so the server and the browser agree on the markup.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(timer);
  }, []);

  return (
    // `dark` here so the logo and anything themed uses its dark styling on this panel.
    <div className="dark relative hidden flex-col justify-between bg-[#111216] px-12 py-10 text-[#F4F6FA] lg:flex xl:px-16">
      <Link
        href="/"
        aria-label="Taskquay home"
        className="inline-flex w-fit rounded-lg transition-opacity hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E29763]/50"
      >
        <BrandLogo variant="full" size="md" />
      </Link>

      <div>
        <p className="text-[13px] font-medium text-[#8B919E]">
          {now
            ? now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })
            : "\u00A0"}
        </p>
        <h2 className="mt-3 text-[56px] font-semibold leading-[1] tracking-[-0.035em] xl:text-[68px]">
          {now ? greeting(now.getHours()) : "Welcome"}
          <span className="text-[#E29763]">.</span>
        </h2>
        <p className="mt-5 max-w-[380px] text-[15px] leading-relaxed text-[#9AA1AD]">
          Your tasks, team chat and the social feed are where you left them.
        </p>
      </div>

      <div className="flex items-end justify-between border-t border-white/[0.08] pt-5 text-[12px] text-[#8B919E]">
        <span className="tabular-nums text-[#C9CDD6]">
          {now ? now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "\u00A0"}
        </span>
        <span>
          Powered by{" "}
          <a
            href="https://fishtailinfosolutions.com"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#E6E8EE] underline-offset-2 hover:text-[#E29763] hover:underline"
          >
            Fishtail Infosolutions
          </a>
        </span>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="grid min-h-screen bg-white dark:bg-[#0E0F13] lg:grid-cols-[1fr_1fr]">
      <SidePanel />
      <div className="flex min-h-screen flex-col">
        <div className="flex flex-1 items-center justify-center px-6 py-12 sm:px-10">
          <Suspense>
            <LoginCard />
          </Suspense>
        </div>
        <footer className="px-6 pb-6 text-center lg:text-right lg:pr-10 text-[11.5px] text-[#8B919E]">
          <span className="lg:hidden">
            Powered by{" "}
            <a
              href="https://fishtailinfosolutions.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#20232B] underline-offset-2 transition-colors hover:text-[#B55E27] hover:underline dark:text-[#E6E8EE] dark:hover:text-[#E29763]"
            >
              Fishtail Infosolutions
            </a>
            <span className="mx-2 text-[#C4C8D0] dark:text-[#3A3E47]">·</span>
          </span>
          Built &amp; designed with love by{" "}
          <a
            href="https://dishantgiri.com.np"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#20232B] underline-offset-2 transition-colors hover:text-[#B55E27] hover:underline dark:text-[#E6E8EE] dark:hover:text-[#E29763]"
          >
            Dishant Giri
          </a>
        </footer>
      </div>
    </div>
  );
}
