import { getLLMText, source } from "@/lib/source";
import { latestVersion } from "@/lib/versions";

export const revalidate = false;

export async function GET() {
  const scan = source
    .getPages()
    .filter((page) => page.slugs?.[0] === "godoxy")
    .map((page) => getLLMText(latestVersion, page));
  const scanned = await Promise.all(scan);

  return new Response(scanned.join("\n\n"));
}
