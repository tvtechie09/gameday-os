import assert from "node:assert/strict";
import { test } from "node:test";
import { sanitizeEvidenceJpeg, parseFindings, parseReview, MAX_PHOTO_BYTES } from "../src/lib/equipment-evidence.ts";
const base = { category:"camera", manufacturer:"Example", model:"X", count:2, visibleLabel:null, confidence:"medium", question:null };
test("unlabeled AI result cannot assert manufacturer/model", () => {
  const [finding] = parseFindings([base]);
  assert.equal(finding.manufacturer,null); assert.equal(finding.model,null);
});
test("legible labels and multi-device findings are retained", () => {
  const result = parseFindings([{...base,visibleLabel:"Example X"},{...base,category:"audio",count:null}]);
  assert.equal(result.length,2); assert.equal(result[0].model,"X"); assert.equal(result[1].count,null);
});
test("invalid category, confidence, count and too many findings rejected", () => {
  for (const bad of [{...base,category:"bad"},{...base,confidence:"certain"},{...base,count:0}]) assert.throws(()=>parseFindings([bad]));
  assert.throws(()=>parseFindings(Array(13).fill(base)));
});
test("operator can manually confirm or reject; review has no implicit approval", () => {
  assert.throws(()=>parseReview([base]));
  assert.equal(parseReview([{...base,decision:"confirmed"}])[0].manufacturer,"Example");
  assert.equal(parseReview([{...base,decision:"rejected"}])[0].decision,"rejected");
});
const frame = [255,192,0,8,8,0,1,0,1,0];
const scan = [255,218,0,2,42,255,0,43,255,217];
test("JPEG metadata removal strips APP and comment and preserves scan", () => {
  const image = Uint8Array.from([255,216,255,225,0,6,1,2,3,4,255,254,0,3,9,...frame,...scan]);
  assert.deepEqual([...sanitizeEvidenceJpeg(image)], [255,216,...frame,...scan]);
});
test("reject oversized, truncated, progressive, malformed, trailing and oversize dimensions", () => {
  const invalid = [new Uint8Array(MAX_PHOTO_BYTES+1),Uint8Array.from([255,216,...frame,...scan,7]),Uint8Array.from([255,216,...frame,255,218,0,2,42]),Uint8Array.from([255,216,255,194,0,8,8,0,1,0,1,0,...scan]),Uint8Array.from([255,216,255,192,0,8,8,7,0,0,1,0,...scan])];
  for (const value of invalid) assert.throws(()=>sanitizeEvidenceJpeg(value));
});
