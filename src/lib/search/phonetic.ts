/**
 * Phonetic (Metaphone + Soundex) & Fuzzy (Damerau-Levenshtein) Search Engine
 *
 * Powers:
 * 1. Pre-computed phonetic tokens indexed into Elasticsearch (works on any ES
 *    cluster even without installing the optional analysis-phonetic plugin).
 * 2. Instant server-side fallback in /api/search when Elasticsearch is offline
 *    or not yet configured.
 * 3. Client-side phonetic & typo-tolerant filtering across Tasks & Projects.
 */

export type MatchType = "exact" | "prefix" | "fuzzy" | "phonetic";

/**
 * Classic Soundex encoder (4-char phonetic code, e.g. "Dishant" -> "D253", "Dishunt" -> "D253").
 */
export function encodeSoundex(raw: string): string {
  const word = raw.toUpperCase().replace(/[^A-Z]/g, "");
  if (!word) return "";

  const map: Record<string, string> = {
    B: "1", F: "1", P: "1", V: "1",
    C: "2", G: "2", J: "2", K: "2", Q: "2", S: "2", X: "2", Z: "2",
    D: "3", T: "3",
    L: "4",
    M: "5", N: "5",
    R: "6",
  };

  let code = word[0];
  let prev = map[word[0]] ?? "";

  for (let i = 1; i < word.length && code.length < 4; i++) {
    const ch = word[i];
    const digit = map[ch] ?? "";
    if (digit && digit !== prev) {
      code += digit;
    }
    if (ch !== "H" && ch !== "W") {
      prev = digit;
    }
  }

  return code.padEnd(4, "0");
}

/**
 * Refined Metaphone encoder — handles English & South-Asian / international
 * phonetic equivalents (PH->F, KN->N, WR->R, SH/CH/TCH->X, C->K/S, Z->S, etc.).
 * Examples:
 * - "Fishtail" & "Phishtail" -> "FXTL"
 * - "Dishant" & "Dishunt" -> "DXNT"
 * - "Authentication" & "Autentication" -> "ATNTKXN"
 * - "Stephen" & "Steven" -> "STFN"
 */
export function encodeMetaphone(raw: string): string {
  let w = raw.toUpperCase().replace(/[^A-Z]/g, "");
  if (!w) return "";
  if (w.length <= 2) return w;

  // Drop silent leading letters
  if (/^(KN|GN|PN|AE|WR)/.test(w)) {
    w = w.slice(1);
  }
  if (w.startsWith("X")) {
    w = "S" + w.slice(1);
  }
  if (w.startsWith("WH")) {
    w = "W" + w.slice(2);
  }

  // Normalize common phonetic digraphs & silent clusters
  w = w
    .replace(/PH/g, "F")
    .replace(/SH|CH|TCH|SCH|TION|SION|CIA/g, "X")
    .replace(/TH/g, "T")
    .replace(/GH(?=[AEIOU])/g, "G")
    .replace(/GH/g, "")
    .replace(/CK/g, "K")
    .replace(/DG(?=[EIY])/g, "J")
    .replace(/C(?=[EIY])/g, "S")
    .replace(/C/g, "K")
    .replace(/Q/g, "K")
    .replace(/V/g, "F")
    .replace(/Z/g, "S")
    .replace(/W(?![AEIOU])/g, "")
    .replace(/Y(?![AEIOU])/g, "")
    .replace(/MB$/g, "M");

  // Deduplicate adjacent identical letters
  let deduped = "";
  for (let i = 0; i < w.length; i++) {
    if (i === 0 || w[i] !== w[i - 1]) {
      deduped += w[i];
    }
  }

  // Keep leading vowel if present, strip internal vowels
  const first = deduped[0] ?? "";
  const rest = deduped.slice(1).replace(/[AEIOU]/g, "");
  return (first + rest).slice(0, 8);
}

/**
 * Tokenizes text into lowercase alphanumeric words.
 */
export function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

/**
 * Generates a space-separated string of phonetic codes (Metaphone + Soundex)
 * suitable for storing inside an Elasticsearch `phonetic_tokens` text field.
 */
export function buildPhoneticTokens(fields: Array<string | null | undefined>): string {
  const codes = new Set<string>();
  for (const field of fields) {
    if (!field) continue;
    for (const token of tokenizeText(field)) {
      const m = encodeMetaphone(token);
      const s = encodeSoundex(token);
      if (m) codes.add(m);
      if (s) codes.add(s);
    }
  }
  return Array.from(codes).join(" ");
}

/**
 * Damerau-Levenshtein edit distance (supports adjacent transpositions like "teh" -> "the").
 */
export function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  if (Math.abs(m - n) > 3) return Math.abs(m - n);

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        val = Math.min(val, dp[i - 2][j - 2] + cost);
      }
      dp[i][j] = val;
    }
  }

  return dp[m][n];
}

/**
 * Scores a document's text fields against a search query using:
 * 1. Exact / substring match
 * 2. Prefix token match
 * 3. Fuzzy edit-distance match (1-2 typos)
 * 4. Phonetic match (Metaphone + Soundex)
 */
export function scorePhoneticMatch(
  query: string,
  fields: Array<{ text: string | null | undefined; weight?: number }>
): { score: number; matchType: MatchType | null } {
  const q = query.trim().toLowerCase();
  if (!q) return { score: 0, matchType: null };

  const queryTokens = tokenizeText(q);
  if (queryTokens.length === 0) {
    // Fallback for single-char or symbol queries
    for (const f of fields) {
      if (f.text?.toLowerCase().includes(q)) {
        return { score: 50 * (f.weight ?? 1), matchType: "exact" };
      }
    }
    return { score: 0, matchType: null };
  }

  let bestTotalScore = 0;
  let bestMatchType: MatchType | null = null;

  for (const field of fields) {
    if (!field.text) continue;
    const weight = field.weight ?? 1;
    const rawLower = field.text.toLowerCase();

    // Direct full-query substring / exact match
    if (rawLower === q) {
      const s = 120 * weight;
      if (s > bestTotalScore) {
        bestTotalScore = s;
        bestMatchType = "exact";
      }
      continue;
    }
    if (rawLower.startsWith(q)) {
      const s = 100 * weight;
      if (s > bestTotalScore) {
        bestTotalScore = s;
        bestMatchType = "prefix";
      }
      continue;
    }
    if (rawLower.includes(q)) {
      const s = 85 * weight;
      if (s > bestTotalScore) {
        bestTotalScore = s;
        bestMatchType = "exact";
      }
      continue;
    }

    // Token-level evaluation (every query token should match via prefix, fuzzy, or phonetic)
    const fieldTokens = tokenizeText(rawLower);
    if (fieldTokens.length === 0) continue;

    let matchedTokenCount = 0;
    let tokenScoreSum = 0;
    let fieldMatchType: MatchType = "exact";

    for (const qt of queryTokens) {
      const qMeta = encodeMetaphone(qt);
      const qSound = encodeSoundex(qt);
      const maxEdits = qt.length >= 6 ? 2 : qt.length >= 4 ? 1 : 0;

      let bestTokenScore = 0;
      let tokenType: MatchType | null = null;

      for (const ft of fieldTokens) {
        if (ft === qt) {
          bestTokenScore = Math.max(bestTokenScore, 75);
          tokenType = "exact";
          break;
        }
        if (ft.startsWith(qt)) {
          if (65 > bestTokenScore) {
            bestTokenScore = 65;
            tokenType = "prefix";
          }
          continue;
        }
        if (ft.includes(qt)) {
          if (58 > bestTokenScore) {
            bestTokenScore = 58;
            tokenType = "exact";
          }
          continue;
        }

        // Fuzzy match (Damerau-Levenshtein)
        if (maxEdits > 0) {
          const dist = damerauLevenshtein(qt, ft);
          if (dist <= maxEdits) {
            const fuzzyScore = dist === 1 ? 52 : 42;
            if (fuzzyScore > bestTokenScore) {
              bestTokenScore = fuzzyScore;
              tokenType = "fuzzy";
            }
          }
        }

        // Phonetic match (Metaphone & Soundex)
        if (qt.length >= 3) {
          const fMeta = encodeMetaphone(ft);
          const fSound = encodeSoundex(ft);
          if (qMeta && fMeta && (qMeta === fMeta || (qMeta.length >= 3 && fMeta.startsWith(qMeta)))) {
            const phonScore = qMeta === fMeta ? 50 : 40;
            if (phonScore > bestTokenScore) {
              bestTokenScore = phonScore;
              tokenType = "phonetic";
            }
          } else if (qSound && fSound && qSound === fSound && qt[0] === ft[0]) {
            if (38 > bestTokenScore) {
              bestTokenScore = 38;
              tokenType = "phonetic";
            }
          }
        }
      }

      if (bestTokenScore > 0 && tokenType) {
        matchedTokenCount++;
        tokenScoreSum += bestTokenScore;
        if (tokenType === "phonetic") {
          fieldMatchType = "phonetic";
        } else if (tokenType === "fuzzy" && fieldMatchType !== "phonetic") {
          fieldMatchType = "fuzzy";
        } else if (tokenType === "prefix" && fieldMatchType === "exact") {
          fieldMatchType = "prefix";
        }
      }
    }

    if (matchedTokenCount === queryTokens.length) {
      const avgScore = (tokenScoreSum / queryTokens.length) * weight;
      if (avgScore > bestTotalScore) {
        bestTotalScore = avgScore;
        bestMatchType = fieldMatchType;
      }
    }
  }

  return { score: bestTotalScore, matchType: bestMatchType };
}

/**
 * Convenience boolean helper for client-side phonetic + fuzzy filtering.
 */
export function matchesPhoneticQuery(
  query: string,
  values: Array<string | null | undefined>
): boolean {
  if (!query.trim()) return true;
  const { score } = scorePhoneticMatch(
    query,
    values.map((text) => ({ text, weight: 1 }))
  );
  return score > 0;
}
