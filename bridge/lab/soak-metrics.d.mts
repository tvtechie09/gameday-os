export function parseSoakDuration(args:string[]):number;
export function isFaultWindow(elapsedMs:number,attempt:number):boolean;
export function decideSoak(report:{requestedSeconds:number;elapsedSeconds:number;interrupted:boolean;earlyExit:boolean;exitCode:number|null;unexpectedRequests:number;secretOutput:boolean;identityUnchanged:boolean;successes:number;recoveries:number;injectedFailures:number;maxRecoveryMs:number;maxHealthyGapMs:number;lastHeartbeatAgeMs:number|null;resourceSamples:number;peakRssKiB:number}):{passed:boolean;qualification:string;reasons:string[]};
