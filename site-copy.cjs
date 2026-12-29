"use strict";
const {firefox}=require("../tools/node_modules/playwright");
const dns=require("node:dns").promises, https=require("node:https");
const fs=require("node:fs"), path=require("node:path");
function publicIP(ip) {
 const [a,b]=ip.split(".").map(Number);
 return a>0 && a<224 && ![10,127].includes(a) && !(a===100&&b>=64&&b<128) &&
 !(a===169&&b===254) && !(a===172&&b>=16&&b<=31) && !(a===192&&[0,168].includes(b)) && !(a===198&&[18,19].includes(b));
}
function siteURL(raw){
 const u=new URL(raw);
 if(u.protocol!=="https:"||u.username||u.password||u.port||u.search||!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname))throw Error("Use a public HTTPS page without credentials, ports or query parameters.");
 u.hash="";return u;
}
async function build(raw,signal,progress){
 const start=siteURL(raw), origin=start.origin;
 const ips=(await dns.resolve4(start.hostname)).filter(publicIP), ip=ips[0];
 if(!ip)throw Error("A public IPv4 address is required.");
 const browser=await firefox.launch({headless:true,timeout:18000});
 const cancel=()=>browser.close().catch(()=>{});
 signal.addEventListener("abort",cancel,{once:true});
 try{
 signal.throwIfAborted();
 const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block",acceptDownloads:false});
 const assets=new Map(),cache=new Map();
 let bytes=0;
 // One approved host, pinned public IP, GET only. Never forward cookies, auth, browser headers or redirects.
 function fetchPublic(url,attempt=0){
  return new Promise((resolve,reject)=>{
   const req=https.get(url,{signal,family:4,lookup:(_h,_opts,cb)=>cb(null,ips[attempt%ips.length],4),timeout:30000,headers:{"User-Agent":"Mozilla/5.0 CodeAllyPreview","Accept-Encoding":"identity"}},res=>{
    const chunks=[];let size=0;
    if(res.statusCode!==200){res.resume();return reject(Error("Unavailable resource "+res.statusCode));}
    res.on("data",chunk=>{size+=chunk.length;bytes+=chunk.length;if(size>8e6||bytes>90e6)req.destroy(Error("Site size limit reached"));else chunks.push(chunk)});
    res.on("error",reject);
    res.on("end",()=>resolve({body:Buffer.concat(chunks),contentType:res.headers["content-type"]||"application/octet-stream"}));
   });
   req.on("timeout",()=>req.destroy(Error("Resource timed out")));req.on("error",reject);
  }).catch(async err=>{if(attempt>=3||signal.aborted||bytes>90e6)throw err;await new Promise(resolve=>setTimeout(resolve,750*(attempt+1)));return fetchPublic(url,attempt+1)});
 }
 await ctx.routeWebSocket("**/*",ws=>ws.close());
 await ctx.route("**/*",async route=>{
   try{
    const r=route.request(),u=new URL(r.url()),type=r.resourceType();
    if(u.origin!==origin||u.username||u.password||r.method()!=="GET"||!["document","script","stylesheet","font","image"].includes(type)||/\/(?:login|logout|auth|api|account|checkout|admin|billing|signin|signout|delete)(?:\/|$)/i.test(u.pathname))return route.abort();
    if(!cache.has(u.href)){if(cache.size>=500)return route.abort();cache.set(u.href,fetchPublic(u.href))}
    const resource=await cache.get(u.href).catch(err=>{cache.delete(u.href);if(type==="document")progress("Unable to fetch "+u.pathname+" · "+err.message);throw err});
    if(["font","image"].includes(type))assets.set(u.href,"data:"+resource.contentType.split(";")[0]+";base64,"+resource.body.toString("base64"));
    await route.fulfill(resource);
   }catch{await route.abort().catch(()=>{})}
 });
 const routes=new Map([[start.pathname,"index.html"]]), pages=new Map();
 async function scan(route){
   signal.throwIfAborted();
   const p=await ctx.newPage();
   try{
    await p.goto(origin+route,{waitUntil:"domcontentloaded",timeout:125000});
    await p.waitForLoadState("load",{timeout:60000});
    if(route===start.pathname)await p.waitForFunction(()=>!document.querySelector(".hero-line") || Number(getComputedStyle(document.querySelector(".hero-line")).opacity)>.95,null,{timeout:30000});
    await p.waitForTimeout(1550);
    const more=p.locator("button").filter({hasText:/load more (blogs|posts|articles)/i}).first();
    for(let i=0;i<3&&await more.count();i++){await more.click({timeout:4500});await p.waitForTimeout(850)}
    await p.evaluate(async()=>{
      for(const img of document.images)img.loading="eager";
      for(let y=0;y<Math.min(25000,document.body.scrollHeight);y+=650){scrollTo({top:y,behavior:"instant"});await new Promise(r=>setTimeout(r,55))}
      scrollTo({top:0,behavior:"instant"});
    });
    await p.waitForTimeout(720);
    const paths=await p.evaluate(()=>[...document.links].filter(a=>a.origin===location.origin&&!a.search).map(a=>a.pathname));
    for(const u of paths)if(/^\/(?:projects|work|about|contact|writing|blogs?|articles|portfolio)(?:\/[\w-]+)?\/?$/.test(u)&&!routes.has(u)&&routes.size<50)routes.set(u,"page-"+routes.size+".html");
    const used=await p.evaluate(()=>[...document.images].map(i=>i.currentSrc||i.src));
    const resources=Object.fromEntries([...assets].filter(([url,v])=>used.includes(url)||v.startsWith("data:font")||url.includes(".woff")));
    const html=await p.evaluate(serialize,resources);
    if(route===start.pathname && html.includes('class="hero-line inline-block" style="transform:translateY(110%)'))throw Error("The homepage animation has not completed.");
    if(html.length>4000000)throw Error("Page exceeds offline size limit.");
    pages.set(route,html);
    progress("Rendered "+pages.size+" of "+routes.size+" · "+route);
   }finally{await p.close().catch(()=>{})}
 }
 await scan(start.pathname);
 let cursor=1;
 while(cursor<routes.size){
   const batch=Array.from(routes.keys()).slice(cursor,cursor+2);cursor+=batch.length;
   await Promise.all(batch.map(scan));
 }
 const output=new Map();
 for(const [route,html] of pages){
  output.set(routes.get(route),html.replace(/data-ally-route="([^"]*)"/g,(_,key)=>{
   const file=routes.get(decodeURIComponent(key));return file?'href="'+file+'"':'';
  }));
 }
 output.set("app.js",fs.readFileSync(path.join(__dirname,"offline.js"),"utf8"));
 return output;
 }finally{signal.removeEventListener("abort",cancel);await browser.close()}
}
function serialize(assets){
 const css=[...document.styleSheets].map(s=>[...s.cssRules].map(rule=>rule.cssText.replace(/url\(["']?([^"')]+)["']?\)/g,(_,u)=>'url("'+(assets[new URL(u,s.href||location.href).href]||'')+'")')).join('\n')).join('\n');
 for(const img of document.images){const src=assets[img.currentSrc]||assets[img.src];img.removeAttribute("srcset");if(src)img.src=src;else img.removeAttribute("src")}
 for(const el of document.querySelectorAll("script,iframe,object,embed,link,source,style,video,audio,noscript,base,meta,template,form"))el.remove();
 for(const el of document.querySelectorAll("*"))for(const at of [...el.attributes])if(/^on|^action$|^formaction$|^ping$|^target$|^srcdoc$|^data-ally-route$/i.test(at.name))el.removeAttribute(at.name);
 for(const el of document.querySelectorAll("input,textarea,select"))el.disabled=true;
 for(const a of [...document.querySelectorAll("[href],a")]){
   if(a.tagName==="A"&&a.origin===location.origin&&!a.search)a.dataset.allyRoute=encodeURIComponent(a.pathname);
   a.removeAttribute("href");
 }
 const title=document.title;document.head.replaceChildren();document.title=title;
 const meta=document.createElement("meta");meta.name="viewport";meta.content="width=device-width, initial-scale=1";document.head.append(meta);
 const style=document.createElement("style");style.textContent=css.replace(/<\/style/ig,"")+'\nhtml,body{overflow-y:auto!important}';document.head.append(style);
 for(const c of document.querySelectorAll("canvas")){try{c.style.backgroundImage="url("+c.toDataURL()+")";c.style.backgroundSize="100% 100%"}catch{}}
 const js=document.createElement("script");js.src="app.js";document.body.append(js);
 return "<!doctype html>\n"+document.documentElement.outerHTML;
}
module.exports={build,siteURL,publicIP};
