import {
  buildPhoneticTokens,
  type MatchType,
} from "@/lib/search/phonetic";

const ES_URL = (process.env.ELASTICSEARCH_URL || "").replace(/\/+$/, "");
const ES_API_KEY = process.env.ELASTICSEARCH_API_KEY || "";
const ES_USERNAME = process.env.ELASTICSEARCH_USERNAME || "";
const ES_PASSWORD = process.env.ELASTICSEARCH_PASSWORD || "";
const INDEX_PREFIX = process.env.ELASTICSEARCH_INDEX_PREFIX || "lakshya";

export const ES_INDICES = {
  tasks: `${INDEX_PREFIX}_tasks`,
  projects: `${INDEX_PREFIX}_projects`,
  users: `${INDEX_PREFIX}_users`,
} as const;

export function isElasticsearchConfigured(): boolean {
  return Boolean(ES_URL);
}

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (ES_API_KEY) {
    headers.Authorization = `ApiKey ${ES_API_KEY}`;
  } else if (ES_USERNAME && ES_PASSWORD) {
    const encoded = Buffer.from(`${ES_USERNAME}:${ES_PASSWORD}`).toString("base64");
    headers.Authorization = `Basic ${encoded}`;
  }
  return headers;
}

async function esFetch<T = unknown>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 2500
): Promise<{ ok: boolean; status: number; data: T | null }> {
  if (!ES_URL) return { ok: false, status: 0, data: null };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${ES_URL}${path}`, {
      ...init,
      headers: {
        ...getAuthHeaders(),
        ...(init.headers as Record<string, string> | undefined),
      },
      signal: controller.signal,
    });
    const text = await res.text();
    let data: T | null = null;
    try {
      data = text ? (JSON.parse(text) as T) : null;
    } catch {
      data = null;
    }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Checks whether the optional Elasticsearch `analysis-phonetic` plugin is installed.
 */
async function hasPhoneticPlugin(): Promise<boolean> {
  const res = await esFetch<Array<{ component?: string }>>("/_cat/plugins?format=json");
  if (!res.ok || !Array.isArray(res.data)) return false;
  return res.data.some((p) => (p.component || "").includes("phonetic"));
}

/**
 * Ensures Elasticsearch indices exist with custom autocomplete + phonetic analyzers.
 * Always stores pre-computed `phoneticTokens` so phonetic search works even on
 * stock Elasticsearch clusters without the optional analysis-phonetic plugin.
 */
export async function ensureElasticIndices(): Promise<boolean> {
  if (!ES_URL) return false;
  const pluginInstalled = await hasPhoneticPlugin();

  const baseSettings = {
    number_of_shards: 1,
    number_of_replicas: 0,
    analysis: {
      filter: {
        edge_ngram_filter: {
          type: "edge_ngram",
          min_gram: 2,
          max_gram: 20,
        },
        ...(pluginInstalled
          ? {
              double_metaphone_filter: {
                type: "phonetic",
                encoder: "double_metaphone",
                replace: false,
              },
            }
          : {}),
      },
      analyzer: {
        autocomplete_analyzer: {
          type: "custom",
          tokenizer: "standard",
          filter: ["lowercase", "edge_ngram_filter"],
        },
        phonetic_analyzer: {
          type: "custom",
          tokenizer: "standard",
          filter: pluginInstalled
            ? ["lowercase", "double_metaphone_filter"]
            : ["lowercase"],
        },
      },
    },
  };

  const definitions: Array<{ index: string; properties: Record<string, unknown> }> = [
    {
      index: ES_INDICES.tasks,
      properties: {
        id: { type: "keyword" },
        taskKey: {
          type: "text",
          analyzer: "autocomplete_analyzer",
          search_analyzer: "standard",
          fields: { keyword: { type: "keyword" } },
        },
        title: {
          type: "text",
          analyzer: "phonetic_analyzer",
          fields: {
            autocomplete: {
              type: "text",
              analyzer: "autocomplete_analyzer",
              search_analyzer: "standard",
            },
          },
        },
        description: { type: "text", analyzer: "phonetic_analyzer" },
        phoneticTokens: { type: "text", analyzer: "standard" },
        status: { type: "keyword" },
        priority: { type: "keyword" },
        projectId: { type: "keyword" },
        projectName: { type: "text" },
        projectColor: { type: "keyword" },
        updatedAt: { type: "date" },
      },
    },
    {
      index: ES_INDICES.projects,
      properties: {
        id: { type: "keyword" },
        code: {
          type: "text",
          analyzer: "autocomplete_analyzer",
          search_analyzer: "standard",
          fields: { keyword: { type: "keyword" } },
        },
        name: {
          type: "text",
          analyzer: "phonetic_analyzer",
          fields: {
            autocomplete: {
              type: "text",
              analyzer: "autocomplete_analyzer",
              search_analyzer: "standard",
            },
          },
        },
        description: { type: "text", analyzer: "phonetic_analyzer" },
        phoneticTokens: { type: "text", analyzer: "standard" },
        color: { type: "keyword" },
        status: { type: "keyword" },
      },
    },
    {
      index: ES_INDICES.users,
      properties: {
        id: { type: "keyword" },
        name: {
          type: "text",
          analyzer: "phonetic_analyzer",
          fields: {
            autocomplete: {
              type: "text",
              analyzer: "autocomplete_analyzer",
              search_analyzer: "standard",
            },
          },
        },
        email: {
          type: "text",
          analyzer: "autocomplete_analyzer",
          search_analyzer: "standard",
        },
        designation: { type: "text", analyzer: "phonetic_analyzer" },
        phoneticTokens: { type: "text", analyzer: "standard" },
        role: { type: "keyword" },
        status: { type: "keyword" },
        avatarUrl: { type: "keyword", index: false },
      },
    },
  ];

  for (const def of definitions) {
    const exists = await esFetch(`/${def.index}`, { method: "HEAD" });
    if (exists.status === 404) {
      await esFetch(`/${def.index}`, {
        method: "PUT",
        body: JSON.stringify({
          settings: baseSettings,
          mappings: { properties: def.properties },
        }),
      });
    }
  }

  return true;
}

export interface ElasticTaskDoc {
  id: string;
  taskKey: string;
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  projectId: string;
  projectName: string;
  projectColor: string;
  updatedAt: string;
}

export interface ElasticProjectDoc {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  color: string;
  status: string;
}

export interface ElasticUserDoc {
  id: string;
  name: string;
  email: string;
  designation?: string | null;
  role: string;
  status: string;
  avatarUrl?: string | null;
}

export async function indexTaskToElastic(doc: ElasticTaskDoc): Promise<void> {
  if (!ES_URL) return;
  const phoneticTokens = buildPhoneticTokens([
    doc.title,
    doc.taskKey,
    doc.description,
    doc.projectName,
  ]);
  await esFetch(`/${ES_INDICES.tasks}/_doc/${encodeURIComponent(doc.id)}`, {
    method: "PUT",
    body: JSON.stringify({ ...doc, phoneticTokens }),
  });
}

export async function deleteTaskFromElastic(taskId: string): Promise<void> {
  if (!ES_URL) return;
  await esFetch(`/${ES_INDICES.tasks}/_doc/${encodeURIComponent(taskId)}`, {
    method: "DELETE",
  });
}

export async function indexProjectToElastic(doc: ElasticProjectDoc): Promise<void> {
  if (!ES_URL) return;
  const phoneticTokens = buildPhoneticTokens([
    doc.name,
    doc.code,
    doc.description,
  ]);
  await esFetch(`/${ES_INDICES.projects}/_doc/${encodeURIComponent(doc.id)}`, {
    method: "PUT",
    body: JSON.stringify({ ...doc, phoneticTokens }),
  });
}

export async function deleteProjectFromElastic(projectId: string): Promise<void> {
  if (!ES_URL) return;
  await esFetch(`/${ES_INDICES.projects}/_doc/${encodeURIComponent(projectId)}`, {
    method: "DELETE",
  });
}

export async function indexUserToElastic(doc: ElasticUserDoc): Promise<void> {
  if (!ES_URL) return;
  const phoneticTokens = buildPhoneticTokens([
    doc.name,
    doc.designation,
    doc.email.split("@")[0],
  ]);
  await esFetch(`/${ES_INDICES.users}/_doc/${encodeURIComponent(doc.id)}`, {
    method: "PUT",
    body: JSON.stringify({ ...doc, phoneticTokens }),
  });
}

interface EsHit<T> {
  _score: number;
  _source: T;
}

interface EsSearchResponse<T> {
  hits?: {
    hits?: Array<EsHit<T>>;
  };
}

function inferMatchType(query: string, primaryText: string): MatchType {
  const q = query.trim().toLowerCase();
  const t = primaryText.toLowerCase();
  if (t.includes(q)) return t.startsWith(q) ? "prefix" : "exact";
  return "phonetic";
}

/**
 * Executes a parallel multi-index Elasticsearch query combining:
 * - Exact & prefix autocomplete
 * - Fuzzy typo-tolerant matching (`fuzziness: "AUTO"`)
 * - Phonetic matching (`phoneticTokens` + `phonetic_analyzer`)
 *
 * Returns `null` if Elasticsearch is unreachable so callers seamlessly fall back
 * to the local MySQL + Phonetic search engine.
 */
export async function searchWorkspaceElastic(params: {
  query: string;
  accessibleProjectIds: string[] | null;
}) {
  if (!ES_URL) return null;

  const { query, accessibleProjectIds } = params;
  const queryPhonetic = buildPhoneticTokens([query]);

  const projectFilter =
    accessibleProjectIds !== null
      ? [{ terms: { projectId: accessibleProjectIds } }]
      : [];

  const projectIdFilter =
    accessibleProjectIds !== null
      ? [{ terms: { id: accessibleProjectIds } }]
      : [];

  const [tasksRes, projectsRes, usersRes] = await Promise.all([
    esFetch<EsSearchResponse<ElasticTaskDoc>>(`/${ES_INDICES.tasks}/_search`, {
      method: "POST",
      body: JSON.stringify({
        size: 6,
        query: {
          bool: {
            filter: projectFilter,
            should: [
              {
                multi_match: {
                  query,
                  fields: ["taskKey^5", "title^4", "title.autocomplete^3", "description"],
                  fuzziness: "AUTO",
                  prefix_length: 1,
                },
              },
              ...(queryPhonetic
                ? [
                    {
                      match: {
                        phoneticTokens: {
                          query: queryPhonetic,
                          boost: 2.2,
                        },
                      },
                    },
                  ]
                : []),
            ],
            minimum_should_match: 1,
          },
        },
      }),
    }),
    esFetch<EsSearchResponse<ElasticProjectDoc>>(`/${ES_INDICES.projects}/_search`, {
      method: "POST",
      body: JSON.stringify({
        size: 5,
        query: {
          bool: {
            filter: projectIdFilter,
            should: [
              {
                multi_match: {
                  query,
                  fields: ["code^5", "name^4", "name.autocomplete^3", "description"],
                  fuzziness: "AUTO",
                  prefix_length: 1,
                },
              },
              ...(queryPhonetic
                ? [
                    {
                      match: {
                        phoneticTokens: {
                          query: queryPhonetic,
                          boost: 2.2,
                        },
                      },
                    },
                  ]
                : []),
            ],
            minimum_should_match: 1,
          },
        },
      }),
    }),
    esFetch<EsSearchResponse<ElasticUserDoc>>(`/${ES_INDICES.users}/_search`, {
      method: "POST",
      body: JSON.stringify({
        size: 5,
        query: {
          bool: {
            must_not: [{ term: { status: "INACTIVE" } }],
            should: [
              {
                multi_match: {
                  query,
                  fields: ["name^5", "name.autocomplete^3", "designation^3", "email^2"],
                  fuzziness: "AUTO",
                  prefix_length: 1,
                },
              },
              ...(queryPhonetic
                ? [
                    {
                      match: {
                        phoneticTokens: {
                          query: queryPhonetic,
                          boost: 2.5,
                        },
                      },
                    },
                  ]
                : []),
            ],
            minimum_should_match: 1,
          },
        },
      }),
    }),
  ]);

  if (!tasksRes.ok || !projectsRes.ok || !usersRes.ok) {
    return null;
  }

  const tasks = (tasksRes.data?.hits?.hits || []).map((h) => ({
    id: h._source.id,
    taskKey: h._source.taskKey,
    title: h._source.title,
    status: h._source.status,
    priority: h._source.priority,
    project: {
      name: h._source.projectName,
      color: h._source.projectColor,
    },
    matchType: inferMatchType(query, `${h._source.taskKey} ${h._source.title}`),
  }));

  const projects = (projectsRes.data?.hits?.hits || []).map((h) => ({
    id: h._source.id,
    code: h._source.code,
    name: h._source.name,
    color: h._source.color,
    status: h._source.status,
    matchType: inferMatchType(query, `${h._source.code} ${h._source.name}`),
  }));

  const people = (usersRes.data?.hits?.hits || []).map((h) => ({
    id: h._source.id,
    name: h._source.name,
    email: h._source.email,
    designation: h._source.designation ?? null,
    role: h._source.role,
    avatarUrl: h._source.avatarUrl ?? null,
    matchType: inferMatchType(
      query,
      `${h._source.name} ${h._source.designation || ""} ${h._source.email}`
    ),
  }));

  return {
    tasks,
    projects,
    people,
    engine: "elasticsearch" as const,
    phoneticQuery: queryPhonetic,
  };
}
