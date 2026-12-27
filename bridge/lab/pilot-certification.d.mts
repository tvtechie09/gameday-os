export type Profile="software-only"|"gateway-health"|"read-only-integration";
export type Gate={id:string;status:"pending"|"failed"|"passed";evidence:unknown};
export type Manifest={schemaVersion:number;profile:Profile;candidateSha:string;environment:string;checks:Gate[]};
export function requiredGates(profile:Profile):Record<string,string>;
export function createManifest(profile:Profile,candidateSha:string):Manifest;
export function evaluatePilot(manifest:unknown,expectedSha:string,now?:number):{status:"blocked"|"ready-for-independent-review";candidateSha:string;profile:Profile;environment:string;gates:Array<{id:string;status:string}>;blockerCount:number;productionAuthorized:false};
