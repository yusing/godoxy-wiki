import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { releaseCandidates, selectWikiLines } from "./sync-versions.mjs";

test("sorts numeric release lines and patches, excluding prerelease tags", () => {
  const groups = releaseCandidates([
    "v0.9.9",
    "v0.10.2",
    "v0.10.11",
    "v1.0.0",
    "v2.0.0-rc.1",
  ]);
  assert.deepEqual(
    groups.map((group) => group.map(({ tag }) => tag)),
    [["v1.0.0"], ["v0.10.11", "v0.10.2"], ["v0.9.9"]],
  );
});

test("retains the newest usable snapshot without replacing valid latest tags", () => {
  const groups = releaseCandidates([
    "v0.35.0",
    "v0.35.1",
    "v0.35.2",
    "v0.34.4",
    "v0.34.3",
    "v0.33.0",
  ]);
  const usable = new Set(["v0.35.0", "v0.34.4", "v0.34.3"]);
  const rounds = [];
  const selected = selectWikiLines(groups, (lines) => {
    rounds.push(lines.map(({ tag }) => tag));
    return lines
      .filter(({ tag }) => usable.has(tag))
      .map((line) => ({ ...line, commit: "wiki-sha" }));
  });
  assert.deepEqual(rounds, [
    ["v0.35.2", "v0.34.4", "v0.33.0"],
    ["v0.35.1"],
    ["v0.35.0"],
  ]);
  assert.deepEqual(
    selected.map(({ tag }) => tag),
    ["v0.35.0", "v0.34.4"],
  );
});

test("exports an older release after a real Git fetch rejects the newest pin", (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), "godoxy-docs-versions-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_EDITOR: "false",
    GIT_AUTHOR_NAME: "Fixture",
    GIT_AUTHOR_EMAIL: "fixture@example.invalid",
    GIT_COMMITTER_NAME: "Fixture",
    GIT_COMMITTER_EMAIL: "fixture@example.invalid",
    WIKI_VERSIONS: "on",
  };
  const git = (cwd, ...args) =>
    execFileSync("git", args, { cwd, env, encoding: "utf8" }).trim();
  const repo = (name) => {
    const dir = path.join(root, name);
    mkdirSync(dir);
    git(dir, "init", "--quiet");
    return dir;
  };
  const wiki = repo("wiki");
  mkdirSync(path.join(wiki, "content/docs/godoxy"), { recursive: true });
  mkdirSync(path.join(wiki, "public"));
  writeFileSync(path.join(wiki, "content/docs/godoxy/Setup.mdx"), "# Fixture");
  writeFileSync(path.join(wiki, "public/api.json"), "{}");
  git(wiki, "add", ".");
  git(wiki, "commit", "--quiet", "-m", "Wiki fixture");
  const valid = git(wiki, "rev-parse", "HEAD");
  const server = repo("server");
  const webui = repo("webui");
  const tag = (name, pin) => {
    git(server, "update-index", "--add", "--cacheinfo", `160000,${pin},wiki`);
    git(server, "commit", "--allow-empty", "--quiet", "-m", name);
    git(server, "tag", "--no-sign", "-m", name, name);
  };
  tag("v0.34.4", valid);
  tag("v0.35.0", valid);
  tag("v0.35.1", "0000000000000000000000000000000000000001");

  const scripts = path.join(root, "scripts");
  const cache = path.join(root, "versions/.git");
  mkdirSync(scripts);
  mkdirSync(cache, { recursive: true });
  const script = path.join(scripts, "sync-versions.mjs");
  copyFileSync(new URL("./sync-versions.mjs", import.meta.url), script);
  git(cache, "init", "--quiet", "--bare");
  for (const [name, dir] of Object.entries({ godoxy: server, wiki, webui })) {
    git(cache, "remote", "add", name, pathToFileURL(dir).href);
  }
  const run = () =>
    spawnSync(process.execPath, [script], { env, encoding: "utf8" });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /retaining v0\.35\.0/);
  const manifest = JSON.parse(
    readFileSync(path.join(root, "versions/manifest.json"), "utf8"),
  );
  assert.deepEqual(manifest, [
    { id: "v0.35", release: "v0.35.0", commit: valid },
    { id: "v0.34", release: "v0.34.4", commit: valid },
  ]);
  assert.equal(
    readFileSync(
      path.join(root, "versions/content/v0.35/godoxy/Setup.mdx"),
      "utf8",
    ),
    "# Fixture",
  );

  git(
    cache,
    "remote",
    "set-url",
    "wiki",
    pathToFileURL(path.join(root, "unreachable")).href,
  );
  const failed = run();
  assert.notEqual(failed.status, 0);
  assert.match(failed.stderr, /fetching pinned objects from wiki failed/);
});
