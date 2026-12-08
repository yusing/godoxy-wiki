import { docs, versions as versionDocs } from "fumadocs-mdx:collections/server";
import {
  type InferPageType,
  loader,
  multiple,
  type Source,
  update,
} from "fumadocs-core/source";
import { lucideIconsPlugin } from "fumadocs-core/source/lucide-icons";
import { openapiPlugin, openapiSource } from "fumadocs-openapi/server";
import { openapi, versionOpenAPI } from "@/lib/openapi";
import { latestVersion, versions } from "@/lib/versions";
import { gitConfig } from "./layout.shared";
import { getSection } from "./source/navigation";

type DocsSource = ReturnType<typeof docs.toFumadocsSource>;

// Every version serves its pages under /docs; src/proxy.ts picks the version.
// See https://fumadocs.dev/docs/headless/source-api for more info
async function createSource(
  content: DocsSource,
  api: ReturnType<typeof versionOpenAPI>,
) {
  return loader(
    multiple({
      docs: content,
      openapi: await openapiSource(api, {
        baseDir: "openapi/(generated)",
      }),
    }),
    {
      baseUrl: "/docs",
      plugins: [lucideIconsPlugin(), openapiPlugin()],
    },
  );
}

/** Pages of one past version, re-rooted from versions/content/<id>/. */
function versionContent(id: string): DocsSource {
  const prefix = `${id}/`;
  return update(versionDocs.toFumadocsSource() as Source as DocsSource)
    .files((files) =>
      files
        .filter((file) => file.path.startsWith(prefix))
        .map((file) => ({ ...file, path: file.path.slice(prefix.length) })),
    )
    .build() as DocsSource;
}

export const source = await createSource(docs.toFumadocsSource(), openapi);

export type DocsLoader = typeof source;

const versionSources = new Map<string, DocsLoader>(
  await Promise.all(
    versions.map(
      async ({ id }) =>
        [
          id,
          await createSource(versionContent(id), versionOpenAPI(id)),
        ] as const,
    ),
  ),
);

/** Source of a version id, or undefined for an unknown id. */
export function getSource(version: string): DocsLoader | undefined {
  if (version === latestVersion) return source;
  return versionSources.get(version);
}

/** godoxy-wiki commit or branch a version's content comes from. */
function contentRef(version: string) {
  return versions.find(({ id }) => id === version)?.commit ?? gitConfig.branch;
}

/** GitHub URL of a page's source file. */
export function getSourceUrl(version: string, page: InferPageType<DocsLoader>) {
  return `https://github.com/${gitConfig.user}/${gitConfig.repo}-wiki/blob/${contentRef(version)}/content/docs/${page.path}`;
}

export function getPageImage(version: string, page: InferPageType<DocsLoader>) {
  const segments = [...page.slugs, "image.png"];

  return {
    segments,
    url: `/v/${version}/og/docs/${segments.join("/")}`,
  };
}

export async function getLLMText(
  version: string,
  page: InferPageType<DocsLoader>,
) {
  if (page.data.type === "openapi") {
    return JSON.stringify(page.data.getSchema().bundled, null, 2);
  }

  const section = getSection(page.slugs[0]);
  const category =
    {
      godoxy: "GoDoxy",
      impl: "GoDoxy Implementation",
    }[section] ?? section;

  const processed = await page.data.getText("processed");

  return `# ${category}: ${page.data.title}
URL: ${page.url}
Source: https://raw.githubusercontent.com/${gitConfig.user}/${gitConfig.repo}-wiki/${contentRef(version)}/content/docs/${page.path}

${page.data.description ?? ""}

${processed}`;
}
