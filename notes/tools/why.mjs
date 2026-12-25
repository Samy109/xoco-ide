import fs from "fs"; import os from "os"; import path from "path"; import {execFile} from "child_process";
const src=fs.readFileSync("web/js/why.js","utf8"), exe=process.argv[2]||"xoco", dir=fs.mkdtempSync(path.join(os.tmpdir(),"why-"));
const m=src.match(/(?:export\s+)?const (\w+) = \{[\s\S]*?\n\};/); const all=new Function("return "+m[0].replace(/^(export\s+)?const \w+ = /,"").replace(/;$/,""))();
const check=c=>new Promise(r=>{const f=path.join(dir,Math.random().toString(36).slice(2)+".xoco");fs.writeFileSync(f,c);execFile(exe,["check",f],(e,o,x)=>r(o+x))});
let bad=0,n=0; const jobs=Object.entries(all).map(([k,v])=>async()=>{ if(!Array.isArray(v))return; const [,,w,ok]=v;
 if(typeof w==="string"){n++;const o=await check(w); if(!o.includes(`[${k}]`)){bad++;console.log("WRONG example of",k,"->",o.slice(0,160))}}
 if(typeof ok==="string"){n++;const o=await check(ok); if(o.includes("error[")){bad++;console.log("RIGHT example of",k,"->",o.slice(0,160))}}});
let i=0; await Promise.all([...Array(8)].map(async()=>{while(i<jobs.length)await jobs[i++]()})); fs.rmSync(dir,{recursive:true}); console.log(n,"examples,",bad,"wrong");
