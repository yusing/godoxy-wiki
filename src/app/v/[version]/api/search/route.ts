import { createFromSource } from "fumadocs-core/search/server";
import { notFound } from "next/navigation";
import { getSource } from "@/lib/source";

type Searcher = ReturnType<typeof createFromSource>;

// Each version's search index is built on its first search, not at startup.
const searchers = new Map<string, Searcher>();

function getSearcher(version: string) {
  let search = searchers.get(version);
  if (search) return search;
  const source = getSource(version);
  if (!source) return;
  search = createFromSource(source, {
    // https://docs.orama.com/docs/orama-js/supported-languages
    language: "english",
  });
  searchers.set(version, search);
  return search;
}

// Answers each query at request time, so it is not prerendered per version.
export async function GET(
  request: Request,
  { params }: RouteContext<"/v/[version]/api/search">,
) {
  const { version } = await params;
  const search = getSearcher(version);
  if (!search) notFound();
  return search.GET(request);
}
