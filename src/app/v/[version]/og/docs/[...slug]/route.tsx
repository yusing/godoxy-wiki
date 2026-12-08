import { generate as DefaultImage } from "fumadocs-ui/og";
import { notFound } from "next/navigation";
import { ImageResponse } from "next/og";
import { getPageImage, getSource } from "@/lib/source";
import { latestVersion } from "@/lib/versions";

export const revalidate = false;

export async function GET(
  _req: Request,
  { params }: RouteContext<"/v/[version]/og/docs/[...slug]">,
) {
  const { version, slug } = await params;
  const page = getSource(version)?.getPage(slug.slice(0, -1));
  if (!page) notFound();

  return new ImageResponse(
    <DefaultImage
      title={page.data.title}
      description={page.data.description}
      site="GoDoxy"
    />,
    {
      width: 1200,
      height: 630,
    },
  );
}

// Only the latest docs are prerendered. Past versions never change, so each of
// their pages renders on its first request and stays cached for the deployment.
export function generateStaticParams() {
  return [latestVersion].flatMap((version) =>
    (getSource(version)?.getPages() ?? []).map((page) => ({
      version,
      slug: getPageImage(version, page).segments,
    })),
  );
}
