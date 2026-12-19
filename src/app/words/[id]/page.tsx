import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchPublicWords, relatedWords } from "../../../lib/words";

export const revalidate = 3600;
export const dynamicParams = true;

type Props = { params: Promise<{ id: string }> };

export async function generateStaticParams() {
  return (await fetchPublicWords()).map((w) => ({ id: w.id }));
}

async function findWord(id: string) {
  const words = await fetchPublicWords();
  const index = words.findIndex((w) => w.id === id);
  return { words, index, word: index >= 0 ? words[index] : null };
}

function summary(text: string, max = 110) {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max - 1) + "…" : t;
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const { word } = await findWord(id);
  if (!word) return { title: "用語が見つかりません | AWS WordCard", robots: { index: false } };
  const title = `${word.word}とは?意味をわかりやすく解説 | AWS WordCard`;
  const description = summary(`${word.word}とは、${word.meaning}のこと。${word.description ?? ""}`);
  return {
    title,
    description,
    alternates: { canonical: `/words/${word.id}` },
    openGraph: { title, description, url: `https://wordcard.link/words/${word.id}`, type: "article" },
    twitter: { card: "summary", title, description },
  };
}

export default async function WordPage({ params }: Props) {
  const { id } = await params;
  const { words, index, word } = await findWord(id);
  if (!word) notFound();

  const related = relatedWords(words, word);
  const prev = index > 0 ? words[index - 1] : null;
  const next = index < words.length - 1 ? words[index + 1] : null;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "DefinedTerm",
    name: word.word,
    description: word.meaning,
    url: `https://wordcard.link/words/${word.id}`,
    inDefinedTermSet: { "@type": "DefinedTermSet", name: "AWS WordCard 用語集", url: "https://wordcard.link/words" },
  };

  return (
    <main className="min-h-screen bg-white text-slate-800">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div className="sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-slate-100 px-6 py-3 flex items-center justify-between gap-4">
        <Link href="/" className="text-sm font-bold text-slate-700">AWS WordCard</Link>
        <Link href="/words" className="text-sm text-blue-600 underline underline-offset-2">用語一覧</Link>
      </div>

      <article className="max-w-2xl mx-auto px-5 sm:px-6 py-8 [word-break:auto-phrase]">
        <nav className="text-xs text-slate-500 mb-4" aria-label="現在の位置">
          <Link href="/words" className="text-blue-600 underline underline-offset-2">用語一覧</Link>
          <span className="mx-1.5">/</span>
          <span>{word.category ?? "その他"}</span>
        </nav>

        <h1 className="text-xl sm:text-3xl font-bold mb-5 break-words">{word.word}とは</h1>

        <p className="text-lg font-bold text-slate-700 bg-blue-50 border border-blue-100 rounded-xl px-5 py-4 mb-6">
          {word.meaning}
        </p>

        {word.description && (
          <section className="mb-6">
            <h2 className="text-base font-bold mb-2">くわしく</h2>
            <p className="leading-relaxed text-slate-700">{word.description}</p>
          </section>
        )}
        {word.example && (
          <section className="mb-6">
            <h2 className="text-base font-bold mb-2">例</h2>
            <p className="leading-relaxed text-slate-700">{word.example}</p>
          </section>
        )}
        {word.supplement && (
          <section className="mb-6">
            <h2 className="text-base font-bold mb-2">補足</h2>
            <p className="leading-relaxed text-slate-700">{word.supplement}</p>
          </section>
        )}

        <div className="my-8 rounded-2xl border border-slate-200 px-4 py-5 text-center">
          <p className="text-sm text-slate-600 mb-3">
            AWS WordCard では、この用語をふくむ{words.length}語を、カードをめくって覚えられます。
          </p>
          <a
            href={`/?word=${encodeURIComponent(word.id)}`}
            className="inline-block whitespace-nowrap px-6 py-3 rounded-full bg-blue-500 text-white font-bold hover:bg-blue-600 active:scale-95 transition"
          >
            この用語をカードで覚える
          </a>
        </div>

        {related.length > 0 && (
          <section className="mb-8">
            <h2 className="text-base font-bold mb-3 pb-2 border-b border-slate-200">
              関連する用語({word.category ?? "その他"})
            </h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
              {related.map((r) => (
                <li key={r.id} className="min-w-0">
                  <Link href={`/words/${r.id}`} className="text-blue-600 underline underline-offset-2 font-bold break-words">
                    {r.word}
                  </Link>
                  <p className="text-xs text-slate-500 break-words">{r.meaning}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <nav className="flex justify-between gap-4 text-sm border-t border-slate-200 pt-4" aria-label="前後の用語">
          <div className="min-w-0">
            {prev && (
              <>
                <span className="block text-xs text-slate-500">前の用語</span>
                <Link href={`/words/${prev.id}`} className="text-blue-600 underline underline-offset-2 break-words">{prev.word}</Link>
              </>
            )}
          </div>
          <div className="min-w-0 text-right">
            {next && (
              <>
                <span className="block text-xs text-slate-500">次の用語</span>
                <Link href={`/words/${next.id}`} className="text-blue-600 underline underline-offset-2 break-words">{next.word}</Link>
              </>
            )}
          </div>
        </nav>
      </article>
    </main>
  );
}
