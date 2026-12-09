#!/usr/bin/env node
// Fetches the docs that each GoDoxy release line pinned, so the site can serve
// the docs matching a user's running version (see src/proxy.ts).
//
// For each release line, use the newest tag with a usable wiki pin.
// Older tags may pin it through webui -> wiki. If no tag in the line has
// both docs content and an API schema, omit that line.
// Output (ignored by Git):
//   versions/content/<line>/  docs content, read by the `versions` collection
//   versions/api/<line>.json  OpenAPI schema for the API reference
//   versions/manifest.json    [{ id, release, commit }], newest first
//
// Set WIKI_VERSIONS=off to skip fetching and serve only the current content.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repos = {
  godoxy: "https://github.com/yusing/godoxy",
  webui: "https://github.com/yusing/godoxy-webui",
  wiki: "https://github.com/yusing/godoxy-wiki",
};

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "versions");
const contentDir = path.join(outDir, "content");
const apiDir = path.join(outDir, "api");
const cacheDir = path.join(outDir, ".git");
const manifestPath = path.join(outDir, "manifest.json");

const releaseTag = /^v(\d+)\.(\d+)\.(\d+)$/;

function git(...args) {
  return execFileSync("git", ["--git-dir", cacheDir, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

function initCache() {
  if (existsSync(cacheDir)) return;
  execFileSync("git", ["init", "--quiet", "--bare", cacheDir]);
  for (const [name, url] of Object.entries(repos)) {
    git("remote", "add", name, url);
  }
}

/** Release candidates grouped by line, newest first at both levels. */
export function releaseCandidates(tags) {
  const lines = new Map();
  for (const tag of tags) {
    const match = tag?.match(releaseTag);
    if (!match) continue;
    const [gen, major, minor] = match.slice(1).map(Number);
    const id = `v${gen}.${major}`;
    const group = lines.get(id) ?? [];
    group.push({ id, tag, gen, major, minor });
    lines.set(id, group);
  }
  const groups = [...lines.values()];
  for (const group of groups) group.sort((a, b) => b.minor - a.minor);
  return groups.sort((a, b) => b[0].gen - a[0].gen || b[0].major - a[0].major);
}

/** Resolve one candidate per unresolved line per round, in release-line order. */
export function selectWikiLines(groups, resolve) {
  const selected = new Map();
  const maxDepth = Math.max(0, ...groups.map((group) => group.length));
  for (let depth = 0; depth < maxDepth; depth++) {
    const pending = groups
      .map((group) => group[depth])
      .filter((line) => line && !selected.has(line.id));
    if (pending.length === 0) break;
    for (const line of resolve(pending)) selected.set(line.id, line);
  }
  return groups.flatMap(([{ id }]) =>
    selected.has(id) ? [selected.get(id)] : [],
  );
}

/** Commit of the gitlink at `path` in `treeish`, or undefined. */
function gitlink(treeish, path) {
  const entry = git("ls-tree", treeish, path);
  const [mode, type, sha] = entry.split(/\s+/);
  return mode === "160000" && type === "commit" ? sha : undefined;
}

// Trees are enough to read submodule pins; blobs are only needed for the wiki.
function fetchTrees(remote, refs) {
  if (refs.length === 0) return;
  git("fetch", "--quiet", "--depth=1", "--filter=blob:none", remote, ...refs);
}

// A stale gitlink can point at an object the remote no longer serves. Retry
// the batch without explicitly rejected object IDs; transport/auth failures
// must still fail the build rather than silently publishing older docs.
function fetchPinnedObjects(remote, commits, treeOnly = false) {
  let remaining = [...new Set(commits)];
  while (remaining.length > 0) {
    const result = spawnSync(
      "git",
      [
        "--git-dir",
        cacheDir,
        "fetch",
        "--quiet",
        "--depth=1",
        ...(treeOnly ? ["--filter=blob:none"] : []),
        remote,
        ...remaining,
      ],
      { encoding: "utf8", env: { ...process.env, LC_ALL: "C" } },
    );
    if (result.error) throw result.error;
    if (result.status === 0) return new Set(remaining);
    const stderr = result.stderr ?? "";
    const denied = new Set(
      [
        ...stderr.matchAll(
          /(?:not our ref|unadvertised object)\s+([a-f0-9]{40}(?:[a-f0-9]{24})?)\b/gi,
        ),
      ].map(([, sha]) => sha.toLowerCase()),
    );
    const next = remaining.filter((sha) => !denied.has(sha));
    if (next.length === remaining.length) {
      throw new Error(
        `fetching pinned objects from ${remote} failed:\n${stderr.trim()}`,
      );
    }
    for (const sha of remaining.filter((sha) => denied.has(sha))) {
      console.warn(`[versions] ${remote} does not serve pinned object ${sha}`);
    }
    remaining = next;
  }
  return new Set();
}

function wikiCommits(lines) {
  fetchTrees(
    "godoxy",
    lines.map(({ tag }) => `refs/tags/${tag}:refs/tags/${tag}`),
  );
  const webuiPins = new Map();
  for (const line of lines) {
    line.commit = gitlink(line.tag, "wiki");
    if (!line.commit) {
      const webui = gitlink(line.tag, "webui");
      if (webui) webuiPins.set(line, webui);
    }
  }
  const availableWebui = fetchPinnedObjects("webui", webuiPins.values(), true);
  for (const [line, webui] of webuiPins) {
    if (availableWebui.has(webui)) line.commit = gitlink(webui, "wiki");
  }
  const pinned = lines.filter((line) => line.commit);
  const availableWiki = fetchPinnedObjects(
    "wiki",
    pinned.map(({ commit }) => commit),
  );
  return pinned.filter(({ tag, commit }) => {
    if (!availableWiki.has(commit)) return false;
    const entries = git("ls-tree", commit, "content/docs", "public/api.json");
    const hasDocs = /^040000 tree [a-f0-9]+\tcontent\/docs$/m.test(entries);
    const hasApi = /^100(?:644|755) blob [a-f0-9]+\tpublic\/api\.json$/m.test(
      entries,
    );
    if (!hasDocs || !hasApi) {
      console.warn(
        `[versions] ${tag}: wiki ${commit.slice(0, 7)} lacks docs or API schema`,
      );
    }
    return hasDocs && hasApi;
  });
}

function exportDocs(line) {
  const dest = path.join(contentDir, line.id);
  mkdirSync(dest, { recursive: true });
  // content/docs/<path> -> versions/content/<line>/<path>. Images make the
  // archive too large to buffer, so git writes straight into tar.
  const archive = spawnSync(
    "bash",
    [
      "-o",
      "pipefail",
      "-c",
      'git --git-dir "$0" archive --format=tar "$1" content/docs | tar -x -C "$2" --strip-components=2',
      cacheDir,
      line.commit,
      dest,
    ],
    { stdio: ["ignore", "inherit", "inherit"] },
  );
  if (archive.status !== 0) {
    throw new Error(`export ${line.id} (${line.commit}) failed`);
  }
  const api = execFileSync(
    "git",
    ["--git-dir", cacheDir, "show", `${line.commit}:public/api.json`],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  writeFileSync(path.join(apiDir, `${line.id}.json`), api);
}

function writeManifest(lines) {
  mkdirSync(contentDir, { recursive: true });
  const manifest = lines.map(({ id, tag, commit }) => ({
    id,
    release: tag,
    commit,
  }));
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}

function main() {
  rmSync(contentDir, { recursive: true, force: true });
  rmSync(apiDir, { recursive: true, force: true });
  if (process.env.WIKI_VERSIONS === "off") {
    writeManifest([]);
    console.log("[versions] WIKI_VERSIONS=off, serving current docs only");
    return;
  }

  initCache();
  const tags = git("ls-remote", "--tags", "--refs", "godoxy")
    .split("\n")
    .map((line) => line.split("\t")[1]?.replace("refs/tags/", ""));
  const groups = releaseCandidates(tags);
  const lines = selectWikiLines(groups, wikiCommits);
  const selected = new Map(lines.map((line) => [line.id, line]));
  for (const [latest] of groups) {
    const fallback = selected.get(latest.id);
    if (fallback && fallback.tag !== latest.tag) {
      console.warn(
        `[versions] ${latest.tag} has no usable wiki pin; retaining ${fallback.tag}`,
      );
    }
  }

  mkdirSync(apiDir, { recursive: true });
  for (const line of lines) {
    exportDocs(line);
    console.log(
      `[versions] ${line.id}: ${line.tag} -> ${line.commit.slice(0, 7)}`,
    );
  }
  writeManifest(lines);
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main();
}
