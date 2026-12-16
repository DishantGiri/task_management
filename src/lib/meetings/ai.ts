import crypto from "node:crypto";
import type {
  MeetingAiActionItem,
  MeetingAiDecision,
  MeetingTranscriptSegmentDTO,
} from "@/lib/meetings/types";

export function formatOffsetTimestamp(offsetSec: number): string {
  const s = Math.max(0, Math.floor(offsetSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(rem).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

function buildTranscriptPromptText(segments: MeetingTranscriptSegmentDTO[]): string {
  return segments
    .map(
      (s) =>
        `[${formatOffsetTimestamp(s.offsetSec)} | ${s.offsetSec}s] ${s.speakerName}: ${s.text}`
    )
    .join("\n");
}

function runGroundedExtractiveNotes(
  title: string,
  segments: MeetingTranscriptSegmentDTO[]
): {
  summary: string;
  decisions: MeetingAiDecision[];
  actionItems: MeetingAiActionItem[];
  provider: string;
} {
  if (segments.length === 0) {
    return {
      summary: `No saved transcript segments were available for "${title}". Enable saved transcription during the meeting to generate grounded notes.`,
      decisions: [],
      actionItems: [],
      provider: "extractive-local",
    };
  }

  const speakers = Array.from(new Set(segments.map((s) => s.speakerName)));
  const decisionRe =
    /\b(decided|agreed|approved|confirmed|we will go with|final decision|let's go with|settled on)\b/i;
  const actionRe =
    /\b(action item|todo|to-do|will follow up|i'll|i will|please|need to|needs to|assign|ship|fix|update|review|prepare|send|create)\b/i;

  const decisions: MeetingAiDecision[] = [];
  const actionItems: MeetingAiActionItem[] = [];

  for (const seg of segments) {
    const clean = seg.text.trim();
    if (!clean) continue;
    if (decisionRe.test(clean) && decisions.length < 10) {
      decisions.push({
        text: clean,
        timestampSec: seg.offsetSec,
        speaker: seg.speakerName,
        sourceQuote: clean,
      });
    }
    if (actionRe.test(clean) && actionItems.length < 12) {
      // Only suggest assignee if a known speaker is explicitly mentioned at the start or said "I will / I'll"
      let suggestedAssigneeName: string | null = null;
      if (/\b(i'll|i will)\b/i.test(clean)) {
        suggestedAssigneeName = seg.speakerName;
      } else {
        for (const sp of speakers) {
          const first = sp.split(" ")[0];
          if (
            first.length >= 3 &&
            new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(clean)
          ) {
            suggestedAssigneeName = sp;
            break;
          }
        }
      }

      actionItems.push({
        id: crypto.randomUUID(),
        title: clean.length > 140 ? `${clean.slice(0, 137)}...` : clean,
        suggestedAssigneeName,
        dueDateMentioned: null,
        timestampSec: seg.offsetSec,
        sourceQuote: clean,
        convertedTaskId: null,
      });
    }
  }

  const keyLines = segments.slice(0, 5).map(
    (s) => `[${formatOffsetTimestamp(s.offsetSec)}] ${s.speakerName}: ${s.text}`
  );

  const summary = [
    `Grounded extractive recap for "${title}" (${segments.length} transcript segment${
      segments.length === 1 ? "" : "s"
    }, speakers: ${speakers.join(", ")}).`,
    "",
    "Key recorded excerpts:",
    ...keyLines.map((l) => `• ${l}`),
  ].join("\n");

  return {
    summary,
    decisions,
    actionItems,
    provider: "extractive-local",
  };
}

export async function generateGroundedMeetingNotes(params: {
  title: string;
  segments: MeetingTranscriptSegmentDTO[];
}): Promise<{
  summary: string;
  decisions: MeetingAiDecision[];
  actionItems: MeetingAiActionItem[];
  provider: string;
}> {
  if (params.segments.length === 0) {
    return runGroundedExtractiveNotes(params.title, params.segments);
  }

  const transcriptText = buildTranscriptPromptText(params.segments);
  const systemPrompt = [
    "You are a strict, factual meeting note assistant for Taskquay.",
    "RULES:",
    "1. Only use information explicitly stated in the provided timestamped transcript.",
    "2. NEVER invent an assignee, due date, quote, or decision.",
    "3. If no assignee or due date is explicitly stated, return null.",
    "4. Every decision and action item MUST include exact timestampSec and verbatim sourceQuote from the transcript.",
    "5. Return ONLY valid JSON with shape:",
    '{ "summary": string, "decisions": [{ "text": string, "timestampSec": number, "speaker": string, "sourceQuote": string }], "actionItems": [{ "title": string, "suggestedAssigneeName": string | null, "dueDateMentioned": string | null, "timestampSec": number, "sourceQuote": string }] }',
  ].join("\n");

  const groqKey = (process.env.GROQ_API_KEY || "").trim();
  const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
  const openaiKey = (process.env.OPENAI_API_KEY || "").trim();

  if (groqKey) {
    try {
      const model = (
        process.env.GROQ_MODEL || "llama-3.3-70b-versatile"
      ).trim();
      const res = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${groqKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            temperature: 0.1,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: systemPrompt },
              {
                role: "user",
                content: `Meeting Title: ${params.title}\n\nTranscript:\n${transcriptText}`,
              },
            ],
          }),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const raw = json.choices?.[0]?.message?.content;
        if (raw) {
          const parsed = JSON.parse(raw) as {
            summary?: string;
            decisions?: MeetingAiDecision[];
            actionItems?: Omit<MeetingAiActionItem, "id" | "convertedTaskId">[];
          };
          return {
            summary: parsed.summary || "",
            decisions: Array.isArray(parsed.decisions) ? parsed.decisions : [],
            actionItems: Array.isArray(parsed.actionItems)
              ? parsed.actionItems.map((a) => ({
                  ...a,
                  id: crypto.randomUUID(),
                  suggestedAssigneeName: a.suggestedAssigneeName ?? null,
                  dueDateMentioned: a.dueDateMentioned ?? null,
                  convertedTaskId: null,
                }))
              : [],
            provider: `groq:${model}`,
          };
        }
      }
    } catch {
      // fall through to next configured provider or local analyzer
    }
  }

  if (geminiKey) {
    try {
      const model = (process.env.GEMINI_MODEL || "gemini-2.0-flash").trim();
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `${systemPrompt}\n\nMeeting Title: ${params.title}\n\nTranscript:\n${transcriptText}`,
                  },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.1,
            },
          }),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const raw = json.candidates?.[0]?.content?.parts?.[0]?.text;
        if (raw) {
          const parsed = JSON.parse(raw) as {
            summary?: string;
            decisions?: MeetingAiDecision[];
            actionItems?: Omit<MeetingAiActionItem, "id" | "convertedTaskId">[];
          };
          return {
            summary: parsed.summary || "",
            decisions: Array.isArray(parsed.decisions) ? parsed.decisions : [],
            actionItems: Array.isArray(parsed.actionItems)
              ? parsed.actionItems.map((a) => ({
                  ...a,
                  id: crypto.randomUUID(),
                  suggestedAssigneeName: a.suggestedAssigneeName ?? null,
                  dueDateMentioned: a.dueDateMentioned ?? null,
                  convertedTaskId: null,
                }))
              : [],
            provider: `gemini:${model}`,
          };
        }
      }
    } catch {
      // fall back to extractive local analyzer
    }
  }

  if (openaiKey) {
    try {
      const model = (process.env.OPENAI_MODEL || "gpt-4o-mini").trim();
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openaiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            {
              role: "user",
              content: `Meeting Title: ${params.title}\n\nTranscript:\n${transcriptText}`,
            },
          ],
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const raw = json.choices?.[0]?.message?.content;
        if (raw) {
          const parsed = JSON.parse(raw) as {
            summary?: string;
            decisions?: MeetingAiDecision[];
            actionItems?: Omit<MeetingAiActionItem, "id" | "convertedTaskId">[];
          };
          return {
            summary: parsed.summary || "",
            decisions: Array.isArray(parsed.decisions) ? parsed.decisions : [],
            actionItems: Array.isArray(parsed.actionItems)
              ? parsed.actionItems.map((a) => ({
                  ...a,
                  id: crypto.randomUUID(),
                  suggestedAssigneeName: a.suggestedAssigneeName ?? null,
                  dueDateMentioned: a.dueDateMentioned ?? null,
                  convertedTaskId: null,
                }))
              : [],
            provider: `openai:${model}`,
          };
        }
      }
    } catch {
      // fall back to extractive local analyzer
    }
  }

  return runGroundedExtractiveNotes(params.title, params.segments);
}

export async function answerTranscriptQuestion(params: {
  title: string;
  question: string;
  segments: MeetingTranscriptSegmentDTO[];
}): Promise<{
  answer: string;
  citations: { timestampSec: number; speaker: string; quote: string }[];
  provider: string;
}> {
  if (params.segments.length === 0) {
    return {
      answer: "There are no saved transcript segments for this meeting yet.",
      citations: [],
      provider: "extractive-local",
    };
  }

  // Deterministic keyword-grounded retrieval (always verified against actual transcript rows)
  const keywords = params.question
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const scored = params.segments
    .map((seg) => {
      const hay = `${seg.speakerName} ${seg.text}`.toLowerCase();
      let score = 0;
      for (const kw of keywords) {
        if (hay.includes(kw)) score += 1;
      }
      return { seg, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  const groqKey = (process.env.GROQ_API_KEY || "").trim();
  const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
  const openaiKey = (process.env.OPENAI_API_KEY || "").trim();

  if (groqKey || geminiKey || openaiKey) {
    const transcriptText = buildTranscriptPromptText(params.segments);
    const prompt = [
      "Answer the user's question ONLY using the provided meeting transcript.",
      "If the transcript does not contain the answer, say so explicitly. Never invent details.",
      'Return JSON: { "answer": string, "citations": [{ "timestampSec": number, "speaker": string, "quote": string }] }',
      `Meeting: ${params.title}`,
      `Question: ${params.question}`,
      `Transcript:\n${transcriptText}`,
    ].join("\n\n");

    if (groqKey) {
      try {
        const model = (
          process.env.GROQ_MODEL || "llama-3.3-70b-versatile"
        ).trim();
        const res = await fetch(
          "https://api.groq.com/openai/v1/chat/completions",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${groqKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model,
              temperature: 0.1,
              response_format: { type: "json_object" },
              messages: [{ role: "user", content: prompt }],
            }),
          }
        );
        if (res.ok) {
          const j = (await res.json()) as {
            choices?: { message?: { content?: string } }[];
          };
          const raw = j.choices?.[0]?.message?.content;
          if (raw) {
            const parsed = JSON.parse(raw) as {
              answer?: string;
              citations?: { timestampSec: number; speaker: string; quote: string }[];
            };
            return {
              answer: parsed.answer || "No answer found in transcript.",
              citations: Array.isArray(parsed.citations) ? parsed.citations : [],
              provider: `groq:${model}`,
            };
          }
        }
      } catch {
        // fall through to next provider
      }
    }

    if (geminiKey) {
      try {
        const model = (process.env.GEMINI_MODEL || "gemini-2.0-flash").trim();
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            model
          )}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: "application/json",
                temperature: 0.1,
              },
            }),
          }
        );
        if (res.ok) {
          const j = (await res.json()) as {
            candidates?: { content?: { parts?: { text?: string }[] } }[];
          };
          const raw = j.candidates?.[0]?.content?.parts?.[0]?.text;
          if (raw) {
            const parsed = JSON.parse(raw) as {
              answer?: string;
              citations?: { timestampSec: number; speaker: string; quote: string }[];
            };
            return {
              answer: parsed.answer || "No answer found in transcript.",
              citations: Array.isArray(parsed.citations) ? parsed.citations : [],
              provider: `gemini:${model}`,
            };
          }
        }
      } catch {
        // fallback below
      }
    }
    if (openaiKey) {
      try {
        const model = (process.env.OPENAI_MODEL || "gpt-4o-mini").trim();
        const res = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${openaiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            temperature: 0.1,
            response_format: { type: "json_object" },
            messages: [{ role: "user", content: prompt }],
          }),
        });
        if (res.ok) {
          const j = (await res.json()) as {
            choices?: { message?: { content?: string } }[];
          };
          const raw = j.choices?.[0]?.message?.content;
          if (raw) {
            const parsed = JSON.parse(raw) as {
              answer?: string;
              citations?: { timestampSec: number; speaker: string; quote: string }[];
            };
            return {
              answer: parsed.answer || "No answer found in transcript.",
              citations: Array.isArray(parsed.citations) ? parsed.citations : [],
              provider: `openai:${model}`,
            };
          }
        }
      } catch {
        // fallback below
      }
    }
  }

  if (scored.length === 0) {
    return {
      answer:
        "No matching lines were found in the saved transcript for that question.",
      citations: [],
      provider: "extractive-local",
    };
  }

  const citations = scored.map(({ seg }) => ({
    timestampSec: seg.offsetSec,
    speaker: seg.speakerName,
    quote: seg.text,
  }));

  const answer = scored
    .map(
      ({ seg }) =>
        `At ${formatOffsetTimestamp(seg.offsetSec)}, ${seg.speakerName} said: "${seg.text}"`
    )
    .join("\n");

  return {
    answer,
    citations,
    provider: "extractive-local",
  };
}
