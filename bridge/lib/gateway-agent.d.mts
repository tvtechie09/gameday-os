export type Identity={origin:string;gatewayId:string;token:string};
export const AGENT_VERSION:string;
export function gatewayOrigin(url:string):string;
export function validateIdentity(identity:unknown):Identity;
export function createIdentity(origin:string,gatewayId:string):Identity;
export function tokenDigest(token:string):string;
export function persistIdentity(path:string,identity:Identity):void;
export function readIdentity(path:string,options?:{durable?:boolean}):Identity;
export function heartbeatPayload(identity:Identity,transport:string,uptimeSeconds:number):{gatewayId:string;transport:string;version:string;uptimeSeconds:number};
export function postGateway(identity:Identity,operation:string,payload:unknown,bearer:string,fetcher?:typeof fetch):Promise<number>;
export function nextHeartbeatDelay(previous:number,success:boolean):number;

export function runHeartbeatLoop(send:()=>Promise<number>,wait:(delay:number,signal?:AbortSignal)=>Promise<unknown>,onRetry?:()=>void,signal?:AbortSignal):Promise<"revoked"|"stopped">;
