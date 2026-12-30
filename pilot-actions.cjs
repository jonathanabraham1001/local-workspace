"use strict";
const path=require("path"),{execFile,spawn}=require("child_process"),wait=require("timers/promises").setTimeout;
const names="Zero One Two Three Four Five Six Seven Eight Nine".split(" ");
function parse(s){
 if(/\b(?:don't|never|not|cancel|without)\b/i.test(s))return;
 const web=require("./pilot-web.cjs").parse(s);if(web)return web;
 const single=s.match(/^(?:in calculator[, ]+)?(?:press|click) (zero|one|two|three|four|five|six|seven|eight|nine|[0-9])(?: in calculator)?$/i);
 if(single)return {kind:"calc",single:true,keys:[names[+single[1]]||names.find(n=>n.toLowerCase()===single[1].toLowerCase())]};
 if(/^(?:(?:open |launch |in )?(?:microsoft |ms )?paint[, ]+(?:and |then )*)?(?:draw|sketch|make|create|paint) (?:me )?(?:a |an )?(?:simple |small )?house(?: (?:in|using|on) (?:ms |microsoft )?paint)?$/i.test(s))return {kind:"house"};
 const chain=s.toLowerCase().replace(/^in (?:the )?calculator[, ]+/,"").split(/[, ]+(?:(?:and )?then |and )?(?=click |press )/);
 if(chain.length>=4&&chain.length<=12&&chain.every(x=>/^(click|press) /.test(x))){
 const digits=chain.map(x=>{const k=x.replace(/^(click|press) /,""),n=names.findIndex(t=>t.toLowerCase()===k);return n>=0?String(n):({"multiply by":"*","multiply":"*",times:"*",plus:"+",minus:"-",equals:"="})[k]||k}).join("");
 if(/^\d{1,5}[+*-]\d{1,5}=$/.test(digits))return parse(digits.slice(0,-1))
 }
 let m=s.match(/^(?:(?:open|launch|start) (?:the )?calculator[, ]+(?:and |then )*|(?:in )?calculator[, ]+)?(?:calculate |compute |what is |work out |enter )?(\d{1,5})\s*(plus|minus|times|multiplied by|[×x+*-])\s*(\d{1,5})(?: in calculator)?$/i);
 if(m){const a=+m[1],b=+m[3],op=/plus|\+/.test(m[2].toLowerCase())?"Plus":/minus|-/.test(m[2].toLowerCase())?"Minus":"Multiply by";
 return {kind:"calc",keys:[...Array.from(m[1],x=>names[x]),op,...Array.from(m[3],x=>names[x]),"Equals"],expected:op==="Plus"?a+b:op==="Minus"?a-b:a*b}}
 m=s.match(/^(?:(?:open|launch|start) (?:the )?notepad[, ]+(?:and |then )*|in notepad[, ]+)(?:type|write|enter) (.+)$|^(?:type|write|enter) (.+?) (?:in|into) (?:a new )?notepad$/i);
 if(m)return {kind:"note",text:(m[1]||m[2]).replace(/^["“](.*)["”]$/,"$1")};
 if(/^(?:(?:open |launch |in )?(?:microsoft )?paint[, ]+(?:and |then )*)?(?:draw|make|create) (?:a |an )?(circle|oval)(?: (?:in|using|on) (?:microsoft )?paint)?$/i.test(s))return {kind:"circle"};
 if(/^(?:(?:in )?(?:untitled - )?paint[, ]+)?(?:click|select|choose) (?:the )?oval(?: tool)?(?: in paint)?$/i.test(s))return {kind:"oval"};
 m=s.match(/^(?:(?:open (?:google )?chrome|open (?:the )?browser)[, ]+(?:and |then )*)?(?:google (?:search )?|search (?:on )?(?:google |the web )?|look up |find )(?:for )?(.+?)(?: on google)?$/i);
 if(m&&!/^(?:chrome|search|browser)$/i.test(m[1]))return {kind:"search",query:m[1],review:"Search Google in an isolated Chrome window for “"+m[1]+"”?"};
 if(/^(?:open|visit|go to) (?:www\.)?wikipedia(?:\.org)?(?: in (?:isolated )?firefox)?$/i.test(s))return {kind:"wiki",review:"Open www.wikipedia.org in isolated Firefox?"};
}
async function run(job,signal){
 if(job.kind==="read"||job.kind==="note")return require("./pilot-note.cjs")(job,signal);
 if(job.kind==="web")return require("./pilot-web.cjs").run(job,signal);
 const check=()=>signal.throwIfAborted();
 const exe=path.resolve(__dirname,"../tools/node_modules/agent-desktop/bin/agent-desktop-win32-x64.exe");
 const call=(file,args,input)=>new Promise((resolve,reject)=>{
 const c=execFile(file,args,{signal:args.includes("drag")?undefined:signal,windowsHide:true,timeout:15000,maxBuffer:24e6},(e,out)=>e?reject(Error(signal.aborted?"Stopped.":file===exe?"Could not deliver "+args.slice(0,2).join(" ")+". Check the visible window.":e.message.slice(0,210))):resolve(out));
 c.stdin.on("error",()=>{});c.stdin.end(input)
 });
 const doc=data=>call("powershell.exe",["-NoProfile","-STA","-File",path.join(__dirname,"PilotDocument.ps1")],Buffer.from(JSON.stringify(data)).toString("base64")+"\n");

 if(job.kind==="search"||job.kind==="wiki"){
 const browser=require("./pilot-browser.cjs");
 const r=await browser({op:"open",approved:true,engine:job.kind==="search"?"chrome":"firefox",query:job.query,url:job.query?undefined:"https://www.wikipedia.org/"});
 return {message:r.status}
 }
 const session="pilot-"+require("crypto").randomUUID();
 const tool=async(...args)=>JSON.parse(await call(exe,[...args,"--session",session])).data;
 const calc=job.kind==="calc",app=calc?"CalculatorApp.exe":"mspaint.exe",title=calc?"Calculator":"Untitled - Paint";
 const list=async()=> (await tool("list-windows","--app",app)).filter(w=>w.visible&&!w.minimized&&w.title===title);
 const old=await list();let w=job.kind==="oval"||job.single?(old.find(a=>a.is_focused)||old[0]):null;
 if(!w){
 const child=spawn(calc?path.join(process.env.SystemRoot,"System32/calc.exe"):path.join(process.env.LOCALAPPDATA,"Microsoft/WindowsApps/mspaint.exe"),[],{stdio:"ignore",detached:true});
 await new Promise((ok,no)=>child.on("error",no).on("spawn",ok));child.unref();
 for(let i=0;i<18&&!w;i++){await wait(350);const fresh=(await list()).filter(w=>!old.some(x=>w.id===x.id));if(fresh.length===1)w=fresh[0]}
 }
 if(!w)throw Error("No unique new "+title+" window.");
 const flat=n=>[n,...(n.children||[]).flatMap(flat)];
 async function snap(){
 const v=await tool("snapshot","--window-id",w.id,"--include-bounds");
 if(v.window.title!==title||v.window.id!==w.id||!(await list()).some(n=>n.id===w.id&&n.pid===w.pid&&n.process_instance===w.process_instance))throw Error("Window changed.");
 return flat(v.tree)
 }
 await wait(550);
 const click=async key=>{
 const a=(await snap()).find(n=>n.name===key&&n.role===(calc?"button":"switch"));
 if(!a?.ref_id)throw Error("Cannot see "+key+".");
 await tool("--headed","click",a.ref_id);await wait(250)
 };
 if(calc){
 if(!job.single&&!(await snap()).some(n=>n.name==="Display is 0"))throw Error("Expected a new calculator.");
 for(const k of job.keys){check();await click(k)}
 if(job.single){const result=(await snap()).find(n=>n.name?.startsWith("Display is "));if(!result?.name.endsWith(String(names.indexOf(job.keys[0]))))throw Error("Digit unverified.");return {message:result.name}}
 if(!(await snap()).some(n=>n.name?.replaceAll(",","").replace("−","-")==="Display is "+job.expected))throw Error("Calculator display did not match.");
 return {message:"Calculator verified "+job.expected+"."}
 }
 await tool("--headed","focus-window","--window-id",w.id);
 if(job.kind==="house"){
 const view=await snap(),line=view.find(n=>n.name==="Line"&&n.role==="switch")?.bounds;
 if(!line||!(await list()).some(a=>a.id===w.id&&a.is_focused))throw Error("Expand Paint’s shapes toolbar.");
 await tool("--headed","mouse-click","--xy",Math.round(line.x+line.width/2)+","+Math.round(line.y+line.height/2));await wait(400);
 const area=(await snap()).find(n=>/Using Line tool on Canvas/i.test(n.name))?.bounds;
 if(!area||area.width<530||area.height<460)throw Error("Enlarge Paint and show Line.");
 const x=Math.round(area.x+area.width/2),y=Math.round(area.y+area.height/2);
 const paths=[[[-193,-32],[0,-187],[193,-32],[-193,-32]],[[-156,-32],[-156,150],[156,150],[156,-32]],[[-31,150],[-31,42],[31,42],[31,150]],[[84,-120],[84,-168],[119,-168],[119,-92]],[[-210,151],[210,151]]];
 for(const a of [-100,100])paths.push([[a-28,16],[a+28,16],[a+28,76],[a-28,76],[a-28,16]],[[a,16],[a,76]],[[a-28,46],[a+28,46]]);
 const points=[];
 for(const path of paths)for(let i=1;i<path.length;i++){
  const [a,b]=path[i-1],[c,d]=path[i];check();
  const current=(await list()).find(v=>v.id===w.id&&v.pid===w.pid&&v.is_focused);
  if(!current||JSON.stringify(current.bounds)!==JSON.stringify(w.bounds))throw Error("Paint moved or lost focus. Stopped.");
  await tool("--headed","drag","--from-xy",(x+a)+","+(y+b),"--to-xy",(x+c)+","+(y+d),"--duration","360","--drop-delay","90");
  await tool("--headed","mouse-click","--xy",(x+227)+","+(y+180));
  points.push([x-Math.max(0,w.bounds.x)+(a+c)/2,y-Math.max(0,w.bounds.y)+(b+d)/2]);
 }
 await snap();const count=Number(await doc({kind:"house",points,png:(await tool("screenshot","--window-id",w.id)).data}));
 if(count<points.length-2)throw Error("Inspect the drawing. Verified "+count+"/"+points.length+" lines.");
 return {message:"Drew the house in Paint. Verified "+count+"/"+points.length+" strokes."};
 }
 const oval=(await snap()).find(n=>n.name==="Oval"&&n.role==="switch")?.bounds;
 if(!oval||!(await list()).find(a=>a.id===w.id&&a.is_focused))throw Error("Focus Paint first.");
 await tool("--headed","mouse-click","--xy",Math.round(oval.x+oval.width/2)+","+Math.round(oval.y+oval.height/2));await wait(400);
 const canvas=(await snap()).find(n=>/Using Oval tool on Canvas/i.test(n.name));
 if(!canvas)throw Error("Oval selection not confirmed.");
 if(job.kind==="oval")return {message:"Selected Oval in Paint."};
 const b=canvas.bounds,x=Math.round(b.x+b.width/2),y=Math.round(b.y+b.height/2);
 if(b.width<420||b.height<320)throw Error("Enlarge Paint.");
 const outline=async()=>Number(await doc({kind:"outline",x:x-w.bounds.x,y:y-w.bounds.y,png:(await tool("screenshot","--window-id",w.id)).data}));
 if(await outline()>2)throw Error("Expected an empty Paint canvas.");
 await tool("--headed","focus-window","--window-id",w.id);
 const live=(await snap()).find(n=>/Using Oval tool on Canvas/i.test(n.name));if(!live||JSON.stringify(live.bounds)!==JSON.stringify(b)||!(await list()).some(a=>a.id===w.id&&a.is_focused))throw Error("Paint moved before drawing.");
 check();await tool("--headed","drag","--from-xy",(x-110)+","+(y-110),"--to-xy",(x+110)+","+(y+110),"--duration","850");
 await wait(500);const hits=await outline();
 if(hits<6)throw Error("Check Paint. Outline uncertain ("+hits+"/8).");
 return {message:"Drew a circle in Paint. Verified "+hits+" of 8 outline points."}
}
module.exports={parse,run};
