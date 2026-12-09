import assert from "node:assert/strict";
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
