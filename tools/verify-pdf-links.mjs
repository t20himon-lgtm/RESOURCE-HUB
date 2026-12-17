// Validate PDF URLs discovered by scan-all-cambridge.mjs.
// Uses HEAD and, if needed, a 5-byte Range GET; does not save PDF files.
// Run: node tools/verify-pdf-links.mjs
// Optional: MAX_PDFS=100 node tools/verify-pdf-links.mjs
import { readFileSync, writeFileSync } from "node:fs";
const input = new URL("../all-pdf-links.csv", import.meta.url);
const raw = readFileSync(input, "utf8").trim().split(/\r?\n/);
if (raw.length < 2) throw new Error("all-pdf-links.csv is empty. Run scan-all-cambridge.mjs first.");
function parseCsvLine(line) {
  const out=[]; let s="", quoted=false;
  for(let i=0;i<line.length;i++){const c=line[i]; if(c==='"'&&line[i+1]==='"'&&quoted){s+='"';i++;} else if(c==='"') quoted=!quoted; else if(c===','&&!quoted){out.push(s);s="";} else s+=c;}
  out.push(s); return out;
}
const header=parseCsvLine(raw[0]), rows=raw.slice(1).map(parseCsvLine);
const ix=Object.fromEntries(header.map((h,i)=>[h,i]));
const unique=new Map();
for(const row of rows){const url=row[ix.pdf_url]; if(url&&!unique.has(url)) unique.set(url,row);}
const max=Number(process.env.MAX_PDFS||0), entries=[...unique.entries()].slice(0,max||undefined);
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const q=v=>`"${String(v??"").replace(/"/g,'""')}"`;
const out=[["pdf_url","host","http_status","content_type","pdf_signature","validation","subject_codes","sessions","title"]];
for(let n=0;n<entries.length;n++){
  const [url,row]=entries[n]; let status="", type="", signature="", validation="failed";
  try{
    let res=await fetch(url,{method:"HEAD",redirect:"follow",signal:AbortSignal.timeout(20000)});
    status=String(res.status); type=res.headers.get("content-type")||"";
    if(!res.ok||!/pdf|octet-stream/i.test(type)){
      res=await fetch(url,{headers:{Range:"bytes=0-4"},redirect:"follow",signal:AbortSignal.timeout(20000)});
      status=String(res.status); type=res.headers.get("content-type")||"";
      if(res.ok){const b=new Uint8Array(await res.arrayBuffer()); signature=Array.from(b.slice(0,5)).map(x=>String.fromCharCode(x)).join("");}
    }
    validation=(res.ok && (type.toLowerCase().includes("pdf")||signature.startsWith("%PDF-")))?"reachable PDF":res.ok?"reachable; PDF type not confirmed":"HTTP error";
  }catch(e){validation=`request failed: ${e.message}`;}
  let host=""; try{host=new URL(url).hostname;}catch{}
  out.push([url,host,status,type,signature,validation,row[ix.syllabus_code],row[ix.session],row[ix.paper_title]]);
  console.log(`[${n+1}/${entries.length}] ${validation}`);
  if(n<entries.length-1) await delay(1300);
  if(status==="429"||status==="503"){console.warn("Rate limit/service protection response. Stopping early.");break;}
}
writeFileSync(new URL("../all-pdf-validation.csv",import.meta.url),out.map(r=>r.map(q).join(",")).join("\n")+"\n");
console.log(`Validated ${out.length-1} unique PDF URLs. No PDF files were downloaded.`);
