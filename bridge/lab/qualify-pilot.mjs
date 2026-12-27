#!/usr/bin/env node
import { constants,openSync,fstatSync,readFileSync,closeSync } from "node:fs";
import { cleanCandidate } from "./candidate-context.mjs";
import { createManifest,evaluatePilot } from "./pilot-certification.mjs";
try{
 const args=process.argv.slice(2);
 const sha=cleanCandidate();
 if(args.length!==2)throw Error("Invalid command.");
 if(args[0]==="template"){
  console.log(JSON.stringify(createManifest(args[1],sha),null,2));
 }else if(args[0]==="check"){
  const fd=openSync(args[1],constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  let manifest;
  try{const stat=fstatSync(fd);if(!stat.isFile()||stat.size>262144)throw Error("Invalid evidence file.");manifest=JSON.parse(readFileSync(fd,"utf8"));}finally{closeSync(fd);}
  const result=evaluatePilot(manifest,sha);
  if(cleanCandidate()!==sha)throw Error("Candidate changed.");
  console.log(JSON.stringify(result,null,2));
  if(result.status==="blocked")process.exitCode=2;
 }else throw Error("Invalid command.");
}catch{console.error("Qualification blocked: use a clean checkout and a valid scope-specific manifest. No deployment authorized.");process.exitCode=1;}
