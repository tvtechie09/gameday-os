#!/usr/bin/env node
import { pilotPreflight } from "../../src/lib/controlled-pilot.ts";
const result=pilotPreflight(process.env);
console.log(JSON.stringify(result,null,2));
if(result.status==="blocked")process.exitCode=2;
