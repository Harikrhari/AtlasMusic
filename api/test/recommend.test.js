import { test } from "node:test";
import assert from "node:assert/strict";
import { localRank } from "../src/recommend.js";
import { SAMPLE } from "../src/sample-catalog.js";

test("local ranking returns ten picks with reasons and skips the seed", () => {
  const picks = localRank(SAMPLE.tracks, { moods: ["calm"], energy: 30, seedTrackId: "t1" });
  assert.equal(picks.length, 10);
  assert.ok(picks.every(p => p.reason && p.trackId !== "t1"));
});

test("calm, low-energy request favours calm tracks", () => {
  const picks = localRank(SAMPLE.tracks, { moods: ["calm"], energy: 10 });
  const top = SAMPLE.tracks.find(t => t.id === picks[0].trackId);
  assert.ok(top.moods.includes("calm"));
});
