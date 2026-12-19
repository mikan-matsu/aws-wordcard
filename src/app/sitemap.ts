import type { MetadataRoute } from "next";
import { fetchPublicWords } from "../lib/words";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = "https://wordcard.link";
  const words = await fetchPublicWords();
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/words`, changeFrequency: "weekly", priority: 0.8 },
    ...words.map((w) => ({ url: `${base}/words/${w.id}`, changeFrequency: "monthly" as const, priority: 0.6 })),
    { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.3 },
  ];
}
