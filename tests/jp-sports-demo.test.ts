import assert from "node:assert/strict";
import test from "node:test";
import { initialJpDemoState, jpDemoReducer, jpDemoGames, getJpCommandCenter, jpDemoGameId, jpDestinationAvailable } from "../src/lib/demo/jp-sports.ts";
import { jpSponsorForField, jpSponsorInventoryExamples, jpPackageNames } from "../src/lib/demo/jp-sponsors.ts";
import { jpDemoAvailable, isJpIsolatedPreview, jpPreviewPathAllowed, jpReviewRef } from "../src/lib/demo/jp-preview-isolation.ts";

test("JP review demo is available only in preview and local development", () => {
  assert.equal(jpDemoAvailable("production","production"), false);
  assert.equal(jpDemoAvailable("production",undefined), false);
  assert.equal(jpDemoAvailable("production","preview"), true);
  assert.equal(jpDemoAvailable("development",undefined), true);
  assert.equal(jpDemoAvailable("production","preview",jpReviewRef,"1"),true);
  assert.equal(jpDemoAvailable("production","preview","unrelated-preview","1"),false);
  assert.equal(isJpIsolatedPreview("preview",jpReviewRef,"1"),true);
  assert.equal(isJpIsolatedPreview("preview",undefined,"1"),true);
  assert.equal(isJpIsolatedPreview("production",jpReviewRef,"1"),false);
  for (const route of ["/", "/admin", "/login", "/dev-login", "/venues/real", "/api/health", "/display/venue/real", "/demo/crossroads/today"]) assert.equal(jpPreviewPathAllowed(route),false,route);
  for (const route of ["/demo/jp-sports","/demo/jp-sports/","/_next/static/chunks/demo.js"]) assert.equal(jpPreviewPathAllowed(route),true,route);
});
test("pending source revision is not distributed before confirmation", () => {
  const initial=initialJpDemoState(), pending=jpDemoReducer(initial,{type:"receive"});
  assert.equal(pending.sourceField,4);
  assert.equal(pending.publishedField,2);
  assert.equal(jpDestinationAvailable(pending),true);
  assert.equal(jpDemoReducer(pending,{type:"publish"}),pending);
  assert.equal(getJpCommandCenter(pending).board.find(f=>f.fieldId==="jp-field-2")?.nextGame?.id,jpDemoGameId);
});
test("confirmed publication uses actual field board, preserves time, and leaves unrelated games unchanged", () => {
  const original=initialJpDemoState();
  const pending=jpDemoReducer(original,{type:"receive"});
  const verified=jpDemoReducer(pending,{type:"verify",checked:true});
  const published=jpDemoReducer(verified,{type:"publish"});
  assert.equal(published.publishedField,4);
  assert.equal(published.pending,false);
  assert.equal(published.previousField,2);
  assert.equal(getJpCommandCenter(published).board.find(f=>f.fieldId==="jp-field-4")?.nextGame?.id,jpDemoGameId);
  assert.equal(getJpCommandCenter(published).board.find(f=>f.fieldId==="jp-field-2")?.nextGame,null);
  const before=jpDemoGames(original), after=jpDemoGames(published);
  assert.equal(before[0].startTime,after[0].startTime);
  assert.equal(before[0].externalSourceId,after[0].externalSourceId);
  assert.deepEqual(before.slice(1),after.slice(1));
});
test("verify can be revoked and correction needs another explicit approval", () => {
  let s=jpDemoReducer(initialJpDemoState(),{type:"receive"});
  s=jpDemoReducer(s,{type:"verify",checked:true});
  s=jpDemoReducer(s,{type:"verify",checked:false});
  assert.equal(jpDemoReducer(s,{type:"publish"}),s);
  s=jpDemoReducer(jpDemoReducer(s,{type:"verify",checked:true}),{type:"publish"});
  s=jpDemoReducer(s,{type:"receive"});
  assert.equal(s.sourceField,2);
  assert.equal(s.publishedField,4);
  assert.equal(s.verified,false);
  assert.equal(jpDemoReducer(s,{type:"publish"}),s);
  s=jpDemoReducer(jpDemoReducer(s,{type:"verify",checked:true}),{type:"publish"});
  assert.equal(s.publishedField,2);
  assert.deepEqual(jpDemoReducer(s,{type:"reset"}),initialJpDemoState());
});

test("JP field and schedule sponsorship follows publication and applies youth-safe policy", () => {
  let s=initialJpDemoState();
  const sponsor=() => jpSponsorForField(jpDemoGames(s).find(g=>g.id===jpDemoGameId)!.fieldId);
  assert.equal(sponsor(),"Sample Sporting Goods Partner");
  s=jpDemoReducer(s,{type:"receive"});
  assert.equal(sponsor(),"Sample Sporting Goods Partner");
  s=jpDemoReducer(jpDemoReducer(s,{type:"verify",checked:true}),{type:"publish"});
  assert.equal(sponsor(),"Sample Community Bank");
  assert.equal(jpSponsorForField("jp-field-4",["bank_financial"]),"Sample Tournament Partner");
  assert.equal(jpSponsorForField("jp-field-4",["bank_financial","retail"]),null);
  assert.equal(jpSponsorForField("real-field-4"),null);
  assert.equal(jpSponsorForField("jp-field-7"),null);
  assert.ok(jpSponsorInventoryExamples.some(p=>p.label.includes("Livestream")));
  assert.ok(jpPackageNames.includes("Field Sponsor"));
});
