import Link from "next/link";
import { fetchPublicWords, groupByCategory } from "../../lib/words";

export const metadata = {
  title: "用語一覧 | AWS WordCard",
  description: "AWS WordCardに収録されているクラウド・ネットワーク・セキュリティ用語の一覧です。基本用語からAWSの実サービス名まで、カテゴリ別に確認できます。",
  alternates: {
    canonical: "/words",
  },
};

export const revalidate = 3600;

export default async function WordsPage() {
  const words = await fetchPublicWords();
  const grouped = groupByCategory(words);

  return (
    <main className="min-h-screen bg-white text-slate-800">
      {/* 【固定ヘッダー】スクロールしても常にトップページへの導線が見えるようにする */}
      <div className="sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-slate-100 px-6 py-3">
        <Link href="/" className="text-sm text-blue-500 hover:underline">
          ← AWS WordCardで学習する
        </Link>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-8">
        <h1 className="text-2xl font-bold mb-2">用語一覧</h1>
        <p className="text-sm text-slate-500 mb-10">
          AWS WordCardに収録されている全{words.length}語です。用語を選ぶと、くわしい説明が読めます。カード形式での学習は
          <Link href="/" className="text-blue-500 hover:underline">トップページ</Link>
          からご利用いただけます。
        </p>

        <div className="space-y-10">
          {Array.from(grouped.entries())
            .filter(([, list]) => list.length > 0)
            .map(([category, list]) => (
              <section key={category}>
                <h2 className="text-lg font-bold mb-4 pb-2 border-b border-slate-200">
                  {category}({list.length}語)
                </h2>
                <dl className="space-y-4">
                  {list.map((w) => (
                    <div key={w.id}>
                      <dt>
                        <Link href={`/words/${w.id}`} className="font-bold text-blue-600 underline underline-offset-2 break-words">
                          {w.word}
                        </Link>
                      </dt>
                      <dd className="text-sm text-slate-500">{w.meaning}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
        </div>
      </div>
    </main>
  );
}
