import {createIdentity,persistIdentity} from '../../bridge/lib/gateway-agent.mjs';
try{
 const identity=createIdentity('http://127.0.0.1:9','00000000-0000-4000-8000-000000000001');
 persistIdentity(process.env.TS_LAB_IDENTITY,identity);
 process.exitCode=0;
}catch{process.exitCode=1;}
