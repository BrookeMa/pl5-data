import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname,resolve} from "node:path";
import {checkAppendOnly,isValidISODate,parseCsv,parseUpstream,selectRows,toCsv,validateDataset} from "../lib/pl5.mjs";
const rows=[
 {period:"2026001",date:"2026-01-01",winningNumber:"01234"},
 {period:"2026002",date:"2026-01-02",winningNumber:"56789"},
 {period:"2026003",date:"2026-01-03",winningNumber:"00007"}
];
test("Gregorian date and leap-year validation",()=>{
 assert.equal(isValidISODate("2024-02-29"),true);assert.equal(isValidISODate("2000-02-29"),true);
 for(const d of ["1900-02-29","2026-02-29","2026-02-30","2026-13-01","2026-04-31"])assert.equal(isValidISODate(d),false);
});
test("upstream parser rejects invalid dates and duplicate periods",()=>{
 const p=parseUpstream(["2026001 2026-02-28 1 2 3 4 5","2026002 2026-02-31 1 2 3 4 5"].join("\n"));
 assert.equal(p.rows.length,1);assert.equal(p.bad,1);
 const d=parseUpstream(["2026001 2026-01-01 1 2 3 4 5","2026001 2026-01-02 1 2 3 4 5"].join("\n"));
 assert.equal(d.dupes,1);
});
test("dataset audit detects sequence/date/year/date-duplicate defects",()=>{
 assert.ok(validateDataset([rows[0],rows[2]]).errors.some(e=>e.code==="period-gap"));
 assert.ok(validateDataset([rows[0],{...rows[1],date:"2025-12-31"}]).errors.some(e=>e.code==="period-date-year-mismatch"));
 assert.ok(validateDataset([rows[0],{...rows[1],date:"2026-01-01"}]).errors.some(e=>e.code==="duplicate-draw-date"));
});
test("strict CSV parser preserves leading zeroes and rejects malformed structure",()=>{
 assert.deepEqual(parseCsv(toCsv(rows)),rows);
 assert.throws(()=>parseCsv("period,date,wrong\n2026001,2026-01-01,12345\n"));
 assert.throws(()=>parseCsv("period,date,winningNumber\n\n"));
 assert.throws(()=>parseCsv("period,date,winningNumber\n2026001,2026-01-01,12345,extra\n"));
});
test("append-only guard blocks historical edits and truncation",()=>{
 assert.equal(checkAppendOnly(rows.slice(0,2),rows).ok,true);
 assert.equal(checkAppendOnly(rows,rows.slice(0,2)).ok,false);
 const changed=rows.map(r=>({...r}));changed[1].winningNumber="11111";
 assert.equal(checkAppendOnly(rows,changed).ok,false);
});
test("serialization and row selection are deterministic",()=>{
 assert.equal(toCsv(rows.slice(0,2)),"period,date,winningNumber\r\n2026001,2026-01-01,01234\r\n2026002,2026-01-02,56789\r\n");
 assert.deepEqual(selectRows(rows,{limit:1,order:"desc"}),[rows[2]]);
});
test("entire archived dataset passes integrity invariants",()=>{
 const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
 const data=parseCsv(readFileSync(resolve(root,"pl5_5digit.csv"),"utf8"));
 const report=validateDataset(data);assert.equal(report.ok,true,JSON.stringify(report.errors.slice(0,5)));
 assert.ok(data.length>=7000);
});
