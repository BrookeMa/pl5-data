#!/usr/bin/env node
/** Compare the archive with an independently obtained, normalized three-column CSV. */
import{readFileSync}from"node:fs";import{fileURLToPath}from"node:url";import{dirname,resolve}from"node:path";
import{parseCsv}from"../lib/pl5.mjs";
const root=resolve(dirname(fileURLToPath(import.meta.url)),".."),localPath=resolve(root,process.argv[2]||"pl5_5digit.csv");
if(!process.argv[3]){console.error("Usage: node scripts/verify-secondary.mjs [local.csv] <independent.csv>");process.exit(2);}
const local=parseCsv(readFileSync(localPath,"utf8")),external=parseCsv(readFileSync(resolve(process.cwd(),process.argv[3]),"utf8"));
const map=new Map(external.map(r=>[r.period,r]));let compared=0;const mismatches=[];
for(const r of local){const x=map.get(r.period);if(!x)continue;compared++;if(r.date!==x.date||r.winningNumber!==x.winningNumber)mismatches.push({period:r.period,localDate:r.date,externalDate:x.date,localValue:r.winningNumber,externalValue:x.winningNumber});}
const result={status:compared>0&&!mismatches.length?"PASS":"FAIL",compared,mismatches:mismatches.length,firstMismatches:mismatches.slice(0,10)};
console.log(JSON.stringify(result,null,2));if(!compared||mismatches.length)process.exit(1);
