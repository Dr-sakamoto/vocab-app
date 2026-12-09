import assert from "node:assert/strict";
import test from "node:test";

import { mixWithOtherAudio } from "../lib/audioSession.js";

test("sets the audio session to ambient so other apps' music keeps playing", () => {
  const nav = { audioSession: { type: "auto" } };
  assert.equal(mixWithOtherAudio(nav), true);
  assert.equal(nav.audioSession.type, "ambient");
});

test("does nothing where the Audio Session API is missing", () => {
  assert.equal(mixWithOtherAudio({}), false);
  assert.equal(mixWithOtherAudio(undefined), false);
});

test("does not throw when the session refuses the change", () => {
  const nav = {
    audioSession: {
      get type() {
        return "auto";
      },
      set type(_v) {
        throw new Error("not allowed");
      },
    },
  };
  assert.equal(mixWithOtherAudio(nav), false);
});
