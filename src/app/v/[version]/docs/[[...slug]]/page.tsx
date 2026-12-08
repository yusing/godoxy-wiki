import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
} from "fumadocs-ui/layouts/docs/page";
import { createRelativeLink } from "fumadocs-ui/mdx";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LLMCopyButton, ViewOptions } from "@/components/ai/page-actions";
import { APIPage } from "@/components/api-page";
import { getPageImage, getSource, getSourceUrl } from "@/lib/source";
import { latestVersion } from "@/lib/versions";
import { getMDXComponents } from "@/mdx-components";

export default async function Page(
  props: PageProps<"/v/[version]/docs/[[...slug]]">,
) {
  const { version, slug } = await props.params;
  const source = getSource(version);
  const page = source?.getPage(slug);
  if (!source || !page) notFound();

  if (page.data.type === "openapi") {
    return (
      <DocsPage toc={page.data.toc} full>
        <DocsTitle>{page.data.title}</DocsTitle>
        <DocsBody className="max-w-none w-full">
          <APIPage {...page.data.getOpenAPIPageProps()} />
        </DocsBody>
      </DocsPage>
    );
  }

  const MDX = page.data.body;

  return (
    <DocsPage toc={page.data.toc} full={page.data.full}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription className="mb-0">
        {page.data.description}
      </DocsDescription>
      <div className="flex flex-row gap-2 items-center border-b pb-6">
        <LLMCopyButton markdownUrl={`${page.url}.mdx`} />
        <ViewOptions
          markdownUrl={`${page.url}.mdx`}
          githubUrl={getSourceUrl(version, page)}
        />
      </div>
      <DocsBody>
        <MDX
          components={getMDXComponents({
            // this allows you to link to other pages with relative file paths
            a: createRelativeLink(source, page),
          })}
        />
      </DocsBody>
    </DocsPage>
  );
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

export async function generateMetadata(
  props: PageProps<"/v/[version]/docs/[[...slug]]">,
): Promise<Metadata> {
  const { version, slug } = await props.params;
  const page = getSource(version)?.getPage(slug);
  if (!page) notFound();

  return {
    title: page.data.title,
    description: page.data.description,
    openGraph: {
      images: getPageImage(version, page).url,
    },
  };
}
