const DAY=86400;
export function parseSoakDuration(args){
 if(args.length===0)return DAY;
 if(args.length!==1||!/^--seconds=[1-9][0-9]*$/.test(args[0]))throw new Error("Use --seconds=5..86400.");
 const seconds=Number(args[0].split("=")[1]);
 if(!Number.isInteger(seconds)||seconds<5||seconds>DAY)throw new Error("Use --seconds=5..86400.");
 return seconds;
}
// First heartbeat fails once; subsequent 90-second outages every six hours.
// No outbound traffic is blocked or changed; the isolated server returns 503.
export function isFaultWindow(elapsedMs,attempt){
 if(attempt===1)return true;
 const sixHours=21600000;
 return elapsedMs>=sixHours&&elapsedMs%sixHours<90000;
}
export function decideSoak(r){
 const reasons=[];
 if(r.interrupted||r.earlyExit||r.exitCode!==0)reasons.push("Agent did not run and stop cleanly.");
 if(!Number.isFinite(r.elapsedSeconds)||r.elapsedSeconds<r.requestedSeconds)reasons.push("Requested wall-clock duration not reached.");
 if(r.unexpectedRequests!==0||r.secretOutput||!r.identityUnchanged)reasons.push("Scope or credential invariant failed.");
 const expected=Math.max(1,Math.floor((r.requestedSeconds-Math.floor(r.requestedSeconds/21600)*150)/35));
 const expectedRecoveries=1+Math.floor(Math.max(0,r.requestedSeconds-150)/21600);
 if(r.successes<expected||r.recoveries<expectedRecoveries||r.injectedFailures<1||r.maxRecoveryMs>150000||r.maxHealthyGapMs>45000||r.lastHeartbeatAgeMs===null||r.lastHeartbeatAgeMs>75000)reasons.push("Heartbeat cadence or recovery failed.");
 if(r.resourceSamples<Math.max(1,Math.floor(r.requestedSeconds/30))||r.peakRssKiB<=0)reasons.push("Missing process resource evidence.");
 const passed=reasons.length===0;
 return {passed,qualification:passed?(r.requestedSeconds===DAY?"isolated-24h-soak-passed":"smoke-only-passed"):"failed",reasons};
}
