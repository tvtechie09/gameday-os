import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root=fileURLToPath(new URL("../../",import.meta.url));
function git(args){
 const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith("GIT_")));
 const result=spawnSync("git",args,{cwd:root,env,encoding:"utf8",timeout:5000,maxBuffer:65536});
 if(result.status!==0)throw Error("Git candidate unavailable.");
 return result.stdout.trim();
}
export function cleanCandidate(){
 const sha=git(["rev-parse","--verify","HEAD"]);
 if(!/^[0-9a-f]{40}$/.test(sha)||git(["status","--porcelain","--untracked-files=no"])!=="")throw Error("Use a clean tracked candidate checkout.");
 return sha;
}
