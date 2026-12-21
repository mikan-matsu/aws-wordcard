// The commit production was built from; CI polls this after a merge to know when
// the new version is live (see .github/workflows/ci.yml, prod-check).
export const dynamic = "force-dynamic";

export function GET() {
  return new Response(`${process.env.COMMIT_ID ?? "local"}\n`, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}
