export type Target={jobId:string;host:string;port:number;authorized:true};
export function parseLocalTarget(value:unknown):Omit<Target,"authorized">;
export function verifySingleEndpoint(target:Omit<Target,"authorized">):Promise<"reachable"|"unreachable">;
export function runApprovedDiscovery(identity:{gatewayId:string;token:string;origin:string},target:unknown,post:(identity:{gatewayId:string;token:string;origin:string},operation:string,payload:unknown,bearer:string)=>Promise<number>,probe?:(target:Omit<Target,"authorized">)=>Promise<string>):Promise<boolean>;
