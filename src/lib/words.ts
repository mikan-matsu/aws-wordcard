import outputs from "../../amplify_outputs.json";

// Server-side word loading shared by the word list, the per-word pages and the sitemap.
// Uses the public read-only API key (the same one the browser bundle carries).

export type WordItem = {
  id: string;
  word: string;
  meaning: string;
  category: string | null;
  description: string | null;
  supplement: string | null;
  example: string | null;
  requiresLogin: boolean | null;
  status: number | null;
};

export const CATEGORY_ORDER = [
  "基本用語",
  "ネットワーク用語",
  "コンピューティング",
  "ストレージ/データベース",
  "セキュリティ関連",
];

export const REVALIDATE_SECONDS = 3600;

export async function fetchAllWords(): Promise<WordItem[]> {
  const endpoint = outputs.data.url;
  const apiKey = outputs.data.api_key;

  const query = `
    query ListWords($nextToken: String) {
      listWords(limit: 1000, nextToken: $nextToken, filter: {
        or: [
          { del_flg: { ne: 1 } }
          { del_flg: { attributeExists: false } }
        ]
      }) {
        items { id word meaning category description supplement example requiresLogin status }
        nextToken
      }
    }
  `;

  const items: WordItem[] = [];
  let nextToken: string | null = null;

  try {
    do {
      const res: Response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": apiKey },
        body: JSON.stringify({ query, variables: { nextToken } }),
        next: { revalidate: REVALIDATE_SECONDS },
      });
      const json = (await res.json()) as {
        data?: { listWords?: { items?: WordItem[]; nextToken?: string | null } };
        errors?: unknown;
      };
      if (json.errors) throw new Error("ListWords GraphQL errors: " + JSON.stringify(json.errors));
      items.push(...(json.data?.listWords?.items ?? []));
      nextToken = json.data?.listWords?.nextToken ?? null;
    } while (nextToken);
  } catch (e) {
    // Throw, so that when an hourly re-render fails Next.js keeps serving the last good page
    // (returning [] would turn every word page into a 404 and empty the sitemap until the next try).
    // CI builds against a placeholder AppSync URL and sets WORDS_FETCH_SOFT_FAIL=1 to build with no words.
    if (process.env.WORDS_FETCH_SOFT_FAIL === "1") {
      console.error("単語一覧の取得に失敗(WORDS_FETCH_SOFT_FAIL=1 のため空で続行):", e);
      return [];
    }
    throw e;
  }

  return items.sort((a, b) => (parseInt(a.id) || 0) - (parseInt(b.id) || 0));
}

// Words that get a public page: not hidden in the app and not reserved for signed-in users.
export function isPublicWord(w: WordItem): boolean {
  return w.requiresLogin !== true && String(w.status) !== "hidden";
}

export async function fetchPublicWords(): Promise<WordItem[]> {
  return (await fetchAllWords()).filter(isPublicWord);
}

export function groupByCategory(words: WordItem[]): Map<string, WordItem[]> {
  const grouped = new Map<string, WordItem[]>();
  for (const category of CATEGORY_ORDER) grouped.set(category, []);
  for (const w of words) {
    const category = w.category && grouped.has(w.category) ? w.category : "その他";
    if (!grouped.has(category)) grouped.set(category, []);
    grouped.get(category)!.push(w);
  }
  return grouped;
}

// Up to `n` other words of the same category, taken from both sides of this word (the list is
// ordered by id, and nearby ids were added together, so they tend to be on the same topic).
export function relatedWords(all: WordItem[], w: WordItem, n = 8): WordItem[] {
  const same = all.filter((x) => x.category === w.category);
  const i = same.findIndex((x) => x.id === w.id);
  const out: WordItem[] = [];
  // No wrap-around: the first word's neighbours are the next ones, not the last words of the list.
  for (let k = 1; out.length < n && k < same.length; k++) {
    for (const j of [i - k, i + k]) {
      if (j >= 0 && j < same.length && out.length < n) out.push(same[j]);
    }
  }
  return out;
}
