"use strict";
const {chromium,firefox}=require("../tools/node_modules/playwright");
const {siteURL,publicIP}=require("./site-copy.cjs");
const dns=require("node:dns").promises,https=require("node:https"),crypto=require("node:crypto");
const sessions=new Map();
async function start(url,engine){
 const target=url?siteURL(url):null;
 const ip=target&&(await dns.resolve4(target.hostname)).find(publicIP);
 if(target&&!ip)throw Error("Public HTTPS address required.");
 const channel=engine==="chrome"?"chrome":engine==="edge"?"msedge":null;
 const browser=channel?await chromium.launch({channel,headless:false,args:["--disable-sync","--disable-background-networking"],timeout:20000}):await firefox.launch({headless:false,timeout:20000});
 try{
 const ctx=await browser.newContext({serviceWorkers:"block",acceptDownloads:false,viewport:{width:980,height:670}});
 await ctx.routeWebSocket("**/*",ws=>ws.close());
 let budget=24e6;
 await ctx.route("**/*",async route=>{
  try{
   const req=route.request(),u=new URL(req.url());
   if(!target||u.origin!==target.origin||req.method()!=="GET"||u.username||u.password||u.search||budget<=0||!["document","stylesheet","image","font"].includes(req.resourceType()))return await route.abort();
   const {body,type}=await new Promise((resolve,reject)=>{
    const r=https.get(u,{family:4,lookup:(_,opts,cb)=>cb(null,ip,4),timeout:10000},res=>{
     if(res.statusCode!==200){res.resume();return reject(Error("Response blocked"))}
     const chunks=[];res.on("data",c=>{budget-=c.length;if(budget<0)r.destroy(Error("Limit"));else chunks.push(c)});
     res.on("error",reject);res.on("end",()=>resolve({body:Buffer.concat(chunks),type:res.headers["content-type"]||"text/plain"}));
    });r.on("timeout",()=>r.destroy(Error("Timeout")));r.on("error",reject)
   });
   await route.fulfill({body,contentType:type,headers:{"content-security-policy":"default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; form-action 'none'; base-uri 'none'; frame-src 'none'"}})
  }catch{await route.abort().catch(()=>{})}
 });
 const p=await ctx.newPage();p.setDefaultTimeout(5500);
 ctx.on("page",other=>{if(other!==p)other.close().catch(()=>{})});
 if(target)await p.goto(target.href,{waitUntil:"domcontentloaded",timeout:20000});
 else await p.setContent('<title>Pilot • Local notes</title><style>body{background:#0b1311;color:#e5faf1;font:18px system-ui;margin:9%}small{color:#76e2af}textarea,button{display:block;font:inherit;border-radius:12px;padding:16px;border:1px solid #35483f}textarea{width:90%;height:160px;color:white;background:#15231e}button{background:#6fe5ac;margin:20px 0}article{white-space:pre-wrap}</style><small>CODE ALLY / PRIVATE SESSION</small><h1>Local notes</h1><textarea aria-label="Note"></textarea><button>Preview</button><article></article><script>document.querySelector("button").onclick=()=>document.querySelector("article").textContent=document.querySelector("textarea").value</script>');
 const id=crypto.randomUUID(),timer=setTimeout(()=>browser.close().catch(()=>{}),900000);
 browser.on("disconnected",()=>{clearTimeout(timer);sessions.delete(id)});
 sessions.set(id,{p,browser,target});return {id,status:(channel==="chrome"?"Google Chrome":channel?"Microsoft Edge":"Firefox")+" · "+(await p.title()||"Opened")};
 }catch(e){await browser.close();throw e}
}
module.exports=async function(body){
 if(body.approved!==true)throw Error("Review this browser task first.");
 if(body.op==="open")return start(body.url,body.engine);
 const session=sessions.get(body.id);if(!session)throw Error("Session closed. Open a new one.");
 const {p,target,browser}=session;
 if(body.op==="close"){await browser.close();return {status:"Closed"}}
 const value=String(body.value||"").slice(0,500);
 if(body.op==="scroll"){
  const before=await p.evaluate(()=>scrollY);await p.mouse.wheel(0,value==="up"?-550:550);await p.waitForTimeout(600);
  const y=await p.evaluate(()=>scrollY);return {status:y===before?"Page boundary reached":"Scrolled to "+Math.round(y)+" px"}
 }
 if(body.op==="find"&&value){
  const hit=p.getByText(value,{exact:false}).first();await hit.scrollIntoViewIfNeeded();await hit.evaluate(el=>el.style.outline="3px solid #24df91");return {status:"Found "+value}
 }
 if(target&&body.op==="click"&&value){
  const link=p.getByRole("link",{name:value,exact:true});const to=siteURL(new URL(await link.getAttribute("href"),p.url()).href);
  if(to.origin!==target.origin||await link.getAttribute("target")||await link.getAttribute("download")!==null)throw Error("Only same-site links in this window are supported.");
  await clickVisible(p,link);await p.waitForURL(to.href);return {status:await p.title()||p.url()}
 }
 if(!target&&body.op==="type"&&value){
  const field=p.getByRole("textbox");await clickVisible(p,field);await field.pressSequentially(value,{delay:28});
  if(await field.inputValue()===value)return {status:"Text verified"}
 }
 if(!target&&body.op==="click"&&/^preview$/i.test(value)){
  const button=p.getByRole("button");await clickVisible(p,button);
  const text=await p.locator("article").innerText();if(text&&text===await p.getByRole("textbox").inputValue())return {status:"Preview verified · "+text}
 }
 throw Error("Unsupported action or result could not be verified.");
};
async function clickVisible(p,locator){
 await p.bringToFront();
 await locator.scrollIntoViewIfNeeded();
 const box=await locator.boundingBox();
 if(!box)throw Error("Target is no longer visible.");
 await p.evaluate(()=>{
   let dot=document.getElementById("ally-action-pointer");
   if(dot)return;
   dot=document.createElement("div");dot.id="ally-action-pointer";dot.setAttribute("aria-hidden","true");
   dot.style.cssText="position:fixed;z-index:2147483647;top:0;left:0;pointer-events:none;width:20px;height:20px;margin:-11px;border:2px solid #01472e;background:#4bffc2a8;box-shadow:0 0 0 5px #67fcc352;border-radius:100%";
   document.body.append(dot);
   addEventListener("mousemove",e=>{dot.style.transform="translate("+e.clientX+"px,"+e.clientY+"px)"},true);
   addEventListener("mousedown",()=>dot.animate([{scale:"1.8"},{scale:".7"},{scale:"1"}],400),true);
 });
 await p.mouse.move(box.x+box.width/2,box.y+box.height/2,{steps:25});
 await p.waitForTimeout(400);await locator.click({delay:110});await p.waitForTimeout(350);
}
