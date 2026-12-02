#!/usr/bin/env node
import{readFileSync}from"node:fs";import{createHash}from"node:crypto";
import{fileURLToPath}from"node:url";import{dirname,resolve}from"node:path";
import{parseCsv,validateDataset}from"../lib/pl5.mjs";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const path=resolve(root,process.argv[2]||"pl5_5digit.csv");
const raw=readFileSync(path),rows=parseCsv(raw.toString("utf8")),r=validateDataset(rows);
if(!r.ok){console.error(JSON.stringify(r,null,2));process.exit(1);}
console.log(JSON.stringify({status:"PASS",file:path,rows:r.rows,firstPeriod:r.firstPeriod,lastPeriod:r.lastPeriod,lastDate:r.lastDate,
 sha256:createHash("sha256").update(raw).digest("hex"),
 checks:["strict CSV schema","valid Gregorian dates","five-digit values","continuous period sequence","period-year/date-year match","increasing periods and dates","unique periods and dates"]},null,2));
