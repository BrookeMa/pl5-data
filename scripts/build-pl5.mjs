#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync, appendFileSync, renameSync, unlinkSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { UPSTREAM_URL, parseUpstream, checkHealth, parseCsv, checkAppendOnly, toCsv } from "../lib/pl5.mjs";
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const TIMEOUT_MS=20000, RETRIES=3;
function arg(name){const i=process.argv.indexOf(name);return i===-1?null:process.argv[i+1]??"";}
const fromFile=arg("--from"),outPath=resolve(ROOT,arg("--out")||"pl5_5digit.csv"),checkOnly=process.argv.includes("--check");
function fail(message){console.error("✗ "+message);process.exit(1);}
async function fetchUpstream(){
 let lastError;
 for(let attempt=1;attempt<=RETRIES;attempt++){
  try{const response=await fetch(UPSTREAM_URL,{signal:AbortSignal.timeout(TIMEOUT_MS),headers:{"user-agent":"pl5-data-integrity-pipeline"}});
   if(!response.ok)throw new Error("HTTP "+response.status);return await response.text();
  }catch(error){lastError=error;console.error("  Fetch attempt "+attempt+"/"+RETRIES+" failed: "+error.message);
   if(attempt<RETRIES)await new Promise(resolveDelay=>setTimeout(resolveDelay,attempt*2000));}
 }
 fail("upstream fetch failed: "+(lastError?.message||lastError));
}
const raw=fromFile?readFileSync(resolve(process.cwd(),fromFile),"utf8"):await fetchUpstream();
const parsed=parseUpstream(raw),health=checkHealth(parsed);
if(!health.ok)fail("upstream integrity check failed; archive untouched: "+health.reason);
const rows=parsed.rows,latest=rows.at(-1),csv=toCsv(rows);
const before=existsSync(outPath)?readFileSync(outPath,"utf8"):"";
let previousRows=[];
if(before){
 try{previousRows=parseCsv(before);}catch(error){fail("existing archive is invalid; refusing overwrite: "+error.message);}
 const guard=checkAppendOnly(previousRows,rows);
 if(!guard.ok)fail("append-only protection blocked update; manual review required: "+guard.reason);
}
const changed=before!==csv,added=rows.length-previousRows.length;
const sourceSha256=createHash("sha256").update(raw).digest("hex");
if(!checkOnly&&changed){
 const tempPath=outPath+"."+process.pid+".tmp";
 try{writeFileSync(tempPath,csv,{encoding:"utf8",flag:"wx"});renameSync(tempPath,outPath);}
 catch(error){try{if(existsSync(tempPath))unlinkSync(tempPath);}catch{}fail("atomic write failed: "+error.message);}
}
console.log("✓ "+rows.length+" rows; "+rows[0].date+" to "+latest.date+"; latest period "+latest.period);
console.log(changed?(checkOnly?"  Changes detected (--check: no write)":"  Atomically updated "+outPath+" (+"+added+" rows)"):"  No change");
console.log("  Upstream SHA-256: "+sourceSha256);
if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,[
 "changed="+changed,"rows="+rows.length,"added="+added,"latest_period="+latest.period,"latest_date="+latest.date,"source_sha256="+sourceSha256
].join("\n")+"\n");
if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,
 "### Historical data integrity\n\n- Rows: **"+rows.length+"** (added "+added+")\n"+
 "- Latest period/date: **"+latest.period+"** / "+latest.date+"\n"+
 "- Upstream SHA-256: "+sourceSha256+"\n- Historical archive: append-only check passed\n"+
 "- Write mode: "+(checkOnly?"check only":"atomic replacement")+"\n");
