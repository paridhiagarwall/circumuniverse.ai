import test from "node:test";
import assert from "node:assert/strict";
import { decodeImage, imageLimit } from "./images.js";

test("accepts matching image bytes and rejects spoofed, oversized or malformed input", () => {
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
  assert.ok(decodeImage("image/png", png.toString("base64")));
  assert.equal(decodeImage("image/jpeg", png.toString("base64")), null);
  assert.equal(decodeImage("image/svg+xml", png.toString("base64")), null);
  assert.equal(decodeImage("image/png", "<script>"), null);
  assert.equal(decodeImage("image/png", undefined), null);
  const big = Buffer.concat([png, Buffer.alloc(imageLimit)]);
  assert.equal(decodeImage("image/png", big.toString("base64")), null);
});
