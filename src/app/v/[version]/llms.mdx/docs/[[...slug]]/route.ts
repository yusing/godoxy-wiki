import { notFound } from "next/navigation";
import { getLLMText, getSource } from "@/lib/source";
import { latestVersion } from "@/lib/versions";

export const revalidate = false;

export async function GET(
  _req: Request,
  { params }: RouteContext<"/v/[version]/llms.mdx/docs/[[...slug]]">,
) {
  const { version, slug } = await params;
  const page = getSource(version)?.getPage(slug);
  if (!page) notFound();

  return new Response(await getLLMText(version, page), {
    headers: {
      "Content-Type": "text/markdown",
    },
  });
}

// Only the latest docs are prerendered. Past versions never change, so each of
// their pages renders on its first request and stays cached for the deployment.
export function generateStaticParams() {
  return [latestVersion].flatMap((version) =>
    (getSource(version)?.generateParams() ?? []).map((params) => ({
      ...params,
      version,
    })),
  );
}
