/**
 * 排列5 数据解析、完整性校验与序列化。仅服务于数据工程。
 */
export const UPSTREAM_URL="https://data.17500.cn/pl5_asc.txt";
export const CSV_COLUMNS=["period","date","winningNumber"];
export const MIN_ROWS=7000, MAX_BAD_LINE_RATIO=0.01;

export function isValidISODate(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const [y,m,d]=value.split("-").map(Number);
 if(m<1||m>12||d<1)return false;
 const leap=y%4===0&&(y%100!==0||y%400===0);
 return d<=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][m-1];
}
function isNextPeriod(a,b){
 const ay=+a.slice(0,4),an=+a.slice(4),by=+b.slice(0,4),bn=+b.slice(4);
 return ay===by?bn===an+1:by===ay+1&&bn===1;
}
export function validateDataset(rows){
 const errors=[],periods=new Set(),dates=new Set();let prev=null;
 if(!Array.isArray(rows)||!rows.length)return{ok:false,errors:["empty dataset"],rows:0};
 for(let i=0;i<rows.length;i++){
  const r=rows[i],line=i+2;
  if(!r||!/^\d{7}$/.test(r.period??"")){errors.push({line,code:"invalid-period"});continue;}
  if(!isValidISODate(r.date??"")){errors.push({line,code:"invalid-date",period:r.period});continue;}
  if(!/^\d{5}$/.test(r.winningNumber??"")){errors.push({line,code:"invalid-winning-number",period:r.period});continue;}
  if(r.period.slice(0,4)!==r.date.slice(0,4))errors.push({line,code:"period-date-year-mismatch",period:r.period});
  if(periods.has(r.period))errors.push({line,code:"duplicate-period",period:r.period});
  if(dates.has(r.date))errors.push({line,code:"duplicate-draw-date",date:r.date});
  periods.add(r.period);dates.add(r.date);
  if(prev){
   if(r.period<=prev.period)errors.push({line,code:"period-not-increasing",period:r.period});
   else if(!isNextPeriod(prev.period,r.period))errors.push({line,code:"period-gap",previous:prev.period,current:r.period});
   if(r.date<=prev.date)errors.push({line,code:"date-not-increasing",date:r.date});
  }
  prev=r;
 }
 return{ok:errors.length===0,errors,rows:rows.length,firstPeriod:rows[0]?.period??null,lastPeriod:rows.at(-1)?.period??null,lastDate:rows.at(-1)?.date??null};
}
export function parseCsv(text){
 if(typeof text!=="string"||!text.length)throw new Error("CSV is empty");
 const lines=text.replace(/^\uFEFF/,"").replace(/\r\n/g,"\n").split("\n");
 if(lines.at(-1)==="")lines.pop();
 if(lines.shift()!==CSV_COLUMNS.join(","))throw new Error("CSV header mismatch");
 if(!lines.length)throw new Error("CSV contains no rows");
 const rows=lines.map((line,i)=>{
  const p=line.split(",");
  if(!line||p.length!==3)throw new Error(\`CSV structure error at line ${i+2}\`);
  return{period:p[0],date:p[1],winningNumber:p[2]};
 });
 const v=validateDataset(rows);
 if(!v.ok){const e=v.errors[0];throw new Error(\`CSV integrity error: ${e.code} at line ${e.line}\`);}
 return rows;
}
export function checkAppendOnly(oldRows,newRows){
 if(newRows.length<oldRows.length)return{ok:false,reason:"incoming data shorter than archive"};
 for(let i=0;i<oldRows.length;i++){
  const a=oldRows[i],b=newRows[i];
  if(a.period!==b.period||a.date!==b.date||a.winningNumber!==b.winningNumber)
   return{ok:false,reason:\`historical record changed at index ${i} (period ${a.period})\`};
 }
 return{ok:true,reason:""};
}
export function parseUpstream(text){
 const rows=[],seen=new Set();let total=0,bad=0,dupes=0,outOfOrder=0;
 for(const raw of text.split("\n")){
  const line=raw.trim();if(!line)continue;total++;
  const p=line.split(/\s+/);
  if(p.length<7){bad++;continue;}
  const period=p[0],date=p[1],winningNumber=p.slice(2,7).join("");
  if(!/^\d{7}$/.test(period)||!isValidISODate(date)||!/^\d{5}$/.test(winningNumber)){bad++;continue;}
  if(seen.has(period)){dupes++;continue;}
  if(rows.length&&period<=rows.at(-1).period)outOfOrder++;
  seen.add(period);rows.push({period,date,winningNumber});
 }
 const integrity=rows.length?validateDataset(rows):{ok:false,errors:["no valid rows"]};
 return{rows,total,bad,dupes,outOfOrder,integrity};
}
export function checkHealth(p){
 const{rows,total,bad,dupes,outOfOrder,integrity}=p;
 if(rows.length<MIN_ROWS)return{ok:false,reason:\`only ${rows.length} valid rows (< ${MIN_ROWS})\`};
 if(total>0&&bad/total>MAX_BAD_LINE_RATIO)return{ok:false,reason:\`${bad}/${total} unparsable lines\`};
 if(dupes)return{ok:false,reason:\`${dupes} duplicate periods\`};
 if(outOfOrder)return{ok:false,reason:\`${outOfOrder} out-of-order periods\`};
 if(!integrity?.ok){const e=integrity?.errors?.[0];return{ok:false,reason:e?.code?\`${e.code} at line ${e.line}\`:"integrity check failed"};}
 return{ok:true,reason:""};
}
export function toCsv(rows){
 const out=[CSV_COLUMNS.join(",")];
 for(const r of rows)out.push(\`${r.period},${r.date},${r.winningNumber}\`);
 return out.join("\r\n")+"\r\n";
}
export function toJson(rows){return JSON.stringify(rows);}
export function selectRows(rows,{limit,order}){
 let out=rows;if(limit!=null&&limit<out.length)out=out.slice(out.length-limit);
 if(order==="desc")out=out.slice().reverse();return out;
}
