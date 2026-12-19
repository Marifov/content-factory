import { test } from "node:test";
import assert from "node:assert/strict";
import { validateTimeline, TimelineValidationError } from "../src/index.ts";

const minimal = {
  version: 1,
  meta: { title: "Test" },
  scenes: [{ id: "s1", duration: 2, layers: [{ id: "t", type: "text", text: "Salom" }] }],
};

test("minimal timeline is accepted and defaults are filled", () => {
  const t = validateTimeline(minimal);
  assert.equal(t.meta.format, "9:16");
  assert.equal(t.meta.fps, 30);
  assert.equal(t.style.font, "Inter Display");
  const layer = t.scenes[0]!.layers[0]!;
  assert.equal(layer.type, "text");
  if (layer.type === "text") assert.equal(layer.size, 72);
});

test("unknown keys are rejected (strict contract)", () => {
  const bad = structuredClone(minimal) as any;
  bad.scenes[0].layers[0].onRender = "fetch('https://evil')";
  assert.throws(() => validateTimeline(bad), TimelineValidationError);
});

test("unknown layer types are rejected", () => {
  const bad = structuredClone(minimal) as any;
  bad.scenes[0].layers[0] = { id: "x", type: "html", html: "<script>alert(1)</script>" };
  assert.throws(() => validateTimeline(bad), TimelineValidationError);
});

test("asset paths cannot escape the sandbox", () => {
  for (const src of ["../secret.mp4", "/etc/passwd", "https://x.y/a.mp4", "a/../../b.png", "file:///a"]) {
    const bad = structuredClone(minimal) as any;
    bad.scenes[0].layers.push({ id: "v", type: "video", src });
    assert.throws(() => validateTimeline(bad), TimelineValidationError, src);
  }
});

test("scene needs duration or voice", () => {
  const bad = structuredClone(minimal) as any;
  delete bad.scenes[0].duration;
  assert.throws(() => validateTimeline(bad), /duration/);
  bad.scenes[0].voice = "Salom dunyo";
  assert.doesNotThrow(() => validateTimeline(bad));
});

test("duplicate ids and unsorted keyframes are rejected", () => {
  const dupScene = structuredClone(minimal) as any;
  dupScene.scenes.push(structuredClone(dupScene.scenes[0]));
  assert.throws(() => validateTimeline(dupScene), /takrorlangan/);

  const dupLayer = structuredClone(minimal) as any;
  dupLayer.scenes[0].layers.push({ id: "t", type: "text", text: "b" });
  assert.throws(() => validateTimeline(dupLayer), /takrorlangan/);

  const kf = structuredClone(minimal) as any;
  kf.scenes[0].layers[0].tracks = [{ prop: "x", keyframes: [{ t: 1, v: 0 }, { t: 0.5, v: 10 }] }];
  assert.throws(() => validateTimeline(kf), /o'sish/);
});

test("bad colours are rejected with a readable message", () => {
  const bad = structuredClone(minimal) as any;
  bad.scenes[0].layers[0].color = "red";
  try {
    validateTimeline(bad);
    assert.fail("should throw");
  } catch (e) {
    assert.ok(e instanceof TimelineValidationError);
    assert.match(e.message, /scenes\.0\.layers\.0\.color/);
  }
});
