import { fetchAllWords } from "../../lib/words";

// All words for the card screen, built with the site and served from the CDN. The browser's own
// AppSync call has to wait for two Cognito requests first (about 1.7 s); this one does not.
// Same data the public read-only API key returns; an edit in the database shows within about an hour.
export const dynamic = "force-static";
export const revalidate = 3600;

export async function GET() {
  return Response.json(await fetchAllWords());
}
