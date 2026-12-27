import fs from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
const fault=process.env.TS_LAB_CRASH;
const kill=()=>process.kill(process.pid,'SIGKILL');
const write=fs.writeFileSync, sync=fs.fsyncSync, link=fs.linkSync;
fs.writeFileSync=function(fd,data,...args){
 if(fault==='partial-write'&&typeof fd==='number'&&typeof data==='string'){
  write(fd,data.slice(0,Math.floor(data.length/2)),...args);kill();
 }
 return write(fd,data,...args);
};
let count=0;
fs.fsyncSync=function(fd){
 if(fault==='sync-error'&&++count===1)throw Object.assign(new Error('Injected sync failure'),{code:'EIO'});
 const result=sync(fd);
 if(fault!=='sync-error')count++;
 if((fault==='after-file-sync'&&count===1)||(fault==='after-dir-sync'&&count===2)||(fault==='after-parent-sync'&&count===3))kill();
 return result;
};
fs.linkSync=function(...args){const result=link(...args);if(fault==='after-link')kill();return result;};
syncBuiltinESMExports();
