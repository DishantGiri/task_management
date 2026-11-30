import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAccessibleProjectIds, getCurrentUser } from "@/lib/permissions";
import { searchWorkspaceElastic } from "@/lib/search/elasticsearch";
import {
  buildPhoneticTokens,
  scorePhoneticMatch,
} from "@/lib/search/phonetic";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const q = new URL(request.url).searchParams.get("q")?.trim() || "";
  if (q.length < 2) {
    return NextResponse.json({
      tasks: [],
      projects: [],
      people: [],
      engine: "phonetic-local",
    });
  }

  const accessibleProjectIds = await getAccessibleProjectIds(user);

  // 1. Primary engine: Elasticsearch (multi-match + fuzziness + phonetic tokens)
  const elasticResult = await searchWorkspaceElastic({
    query: q,
    accessibleProjectIds,
  });
  if (elasticResult) {
    return NextResponse.json(elasticResult);
  }

  // 2. Automatic fallback: MySQL + Local Phonetic (Metaphone + Soundex) & Fuzzy engine
  const [rawTasks, rawProjects, rawPeople] = await Promise.all([
    prisma.task.findMany({
      where:
        accessibleProjectIds !== null
          ? { projectId: { in: accessibleProjectIds } }
          : undefined,
      take: 300,
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        taskKey: true,
        title: true,
        status: true,
        priority: true,
        project: { select: { name: true, color: true } },
      },
    }),
    prisma.project.findMany({
      where:
        accessibleProjectIds !== null
          ? { id: { in: accessibleProjectIds } }
          : undefined,
      take: 150,
      orderBy: { updatedAt: "desc" },
      select: { id: true, code: true, name: true, color: true, status: true },
    }),
    prisma.user.findMany({
      where: { status: { not: "INACTIVE" } },
      take: 250,
      select: {
        id: true,
        name: true,
        email: true,
        designation: true,
        role: true,
        avatarUrl: true,
      },
    }),
  ]);

  const tasks = rawTasks
    .map((t) => {
      const { score, matchType } = scorePhoneticMatch(q, [
        { text: t.taskKey, weight: 2.0 },
        { text: t.title, weight: 1.6 },
        { text: t.project.name, weight: 0.9 },
      ]);
      return { ...t, score, matchType };
    })
    .filter((t) => t.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map(({ score: _score, ...rest }) => rest);

  const projects = rawProjects
    .map((p) => {
      const { score, matchType } = scorePhoneticMatch(q, [
        { text: p.code, weight: 2.0 },
        { text: p.name, weight: 1.6 },
      ]);
      return { ...p, score, matchType };
    })
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map(({ score: _score, ...rest }) => rest);

  const people = rawPeople
    .map((u) => {
      const { score, matchType } = scorePhoneticMatch(q, [
        { text: u.name, weight: 2.0 },
        { text: u.designation, weight: 1.3 },
        { text: u.email, weight: 1.1 },
      ]);
      return { ...u, score, matchType };
    })
    .filter((u) => u.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map(({ score: _score, ...rest }) => rest);

  return NextResponse.json({
    tasks,
    projects,
    people,
    engine: "phonetic-local",
    phoneticQuery: buildPhoneticTokens([q]),
  });
}
