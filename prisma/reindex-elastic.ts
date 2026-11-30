import dotenv from "dotenv";
import path from "path";

for (const file of [".env", ".env.development", ".env.local"]) {
  dotenv.config({ path: path.resolve(process.cwd(), file), override: true });
}

import { prisma } from "../src/lib/prisma";
import {
  ensureElasticIndices,
  indexProjectToElastic,
  indexTaskToElastic,
  indexUserToElastic,
  isElasticsearchConfigured,
} from "../src/lib/search/elasticsearch";

async function main() {
  if (!isElasticsearchConfigured()) {
    console.error(
      "ELASTICSEARCH_URL is not set. Add ELASTICSEARCH_URL=http://localhost:9200 to your .env file first."
    );
    process.exit(1);
  }

  console.log("Ensuring Elasticsearch indices & phonetic analyzers...");
  await ensureElasticIndices();

  const [projects, tasks, users] = await Promise.all([
    prisma.project.findMany({
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        color: true,
        status: true,
      },
    }),
    prisma.task.findMany({
      select: {
        id: true,
        taskKey: true,
        title: true,
        description: true,
        status: true,
        priority: true,
        projectId: true,
        updatedAt: true,
        project: { select: { name: true, color: true } },
      },
    }),
    prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        designation: true,
        role: true,
        status: true,
        avatarUrl: true,
      },
    }),
  ]);

  console.log(
    `Indexing ${projects.length} projects, ${tasks.length} tasks, and ${users.length} users...`
  );

  for (const p of projects) {
    await indexProjectToElastic(p);
  }
  for (const t of tasks) {
    await indexTaskToElastic({
      id: t.id,
      taskKey: t.taskKey,
      title: t.title,
      description: t.description,
      status: t.status,
      priority: t.priority,
      projectId: t.projectId,
      projectName: t.project.name,
      projectColor: t.project.color,
      updatedAt: t.updatedAt.toISOString(),
    });
  }
  for (const u of users) {
    await indexUserToElastic(u);
  }

  console.log("Elasticsearch phonetic reindex complete.");
}

main()
  .catch((err) => {
    console.error("Reindex failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
