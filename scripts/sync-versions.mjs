#!/usr/bin/env node
// Fetches the docs that each GoDoxy release line pinned, so the site can serve
// the docs matching a user's running version (see src/proxy.ts).
//
// For every release line (v0.34, v0.33, ...) the newest tag decides the docs:
// the tag pins godoxy-wiki as the `wiki` submodule, or, in releases before that
// existed, as `webui` -> `wiki`. Lines without a pin are skipped.
//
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

/** Newest release tag of each release line, newest line first. */
function latestTagPerLine() {
  const lines = new Map();
  for (const line of git("ls-remote", "--tags", "--refs", "godoxy").split(
    "\n",
  )) {
    const tag = line.split("\t")[1]?.replace("refs/tags/", "");
    const match = tag?.match(releaseTag);
    if (!match) continue;
    const [gen, major, minor] = match.slice(1).map(Number);
    const id = `v${gen}.${major}`;
    const current = lines.get(id);
    if (!current || minor > current.minor) {
      lines.set(id, { id, tag, gen, major, minor });
    }
  }
  return [...lines.values()].sort((a, b) => b.gen - a.gen || b.major - a.major);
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
  fetchTrees("webui", [...new Set(webuiPins.values())]);
  for (const [line, webui] of webuiPins) {
    line.commit = gitlink(webui, "wiki");
  }
  return lines.filter((line) => line.commit);
}

function exportDocs(line) {
  const dest = path.join(contentDir, line.id);
  mkdirSync(dest, { recursive: true });
  // content/docs/<path> -> versions/content/<line>/<path>. Images make the
  // archive too large to buffer, so git writes straight into tar.
  const archive = spawnSync(
    "sh",
    [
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
  const lines = wikiCommits(latestTagPerLine());
  const commits = [...new Set(lines.map(({ commit }) => commit))];
  git("fetch", "--quiet", "--depth=1", "wiki", ...commits);

  mkdirSync(apiDir, { recursive: true });
  for (const line of lines) {
    exportDocs(line);
    console.log(
      `[versions] ${line.id}: ${line.tag} -> ${line.commit.slice(0, 7)}`,
    );
  }
  writeManifest(lines);
}

main();
