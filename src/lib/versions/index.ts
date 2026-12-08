import manifest from "../../../versions/manifest.json";

/** Release line whose docs a reader can select, e.g. "v0.34". */
export type DocsVersion = {
  id: string;
  /** Newest release of the line, e.g. "v0.34.4". */
  release: string;
  /** godoxy-wiki commit that release pinned. */
  commit: string;
};

/** Version id for the docs on the wiki's main branch. */
export const latestVersion = "latest";

/** Cookie holding the reader's selected version id. */
export const versionCookie = "docs-version";

/** Query parameter the WebUI sets to the running GoDoxy version. */
export const versionParam = "version";

/** URL prefix the proxy rewrites selected versions to. */
export const versionPrefix = "/v";

export const versions: DocsVersion[] = manifest;

/**
 * Resolves a version id ("v0.34") or GoDoxy version ("v0.34.4",
 * "v0.34.4-beta") to a known version id. Returns undefined for "latest",
 * unknown lines, and non-release builds such as nightlies, so callers fall
 * back to the latest docs.
 */
export function resolveVersion(value: string | undefined) {
  const match = value?.trim().match(/^v?(\d+)\.(\d+)(?:\.\d+(?:-[\w.]+)?)?$/);
  if (!match) return undefined;
  const id = `v${match[1]}.${match[2]}`;
  return versions.find((version) => version.id === id)?.id;
}
