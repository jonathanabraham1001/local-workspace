"use strict";
const {chromium}=require("../tools/node_modules/playwright"),path=require("path"),{promisify}=require("util"),exec=promisify(require("child_process").execFile),wait=require("timers/promises").setTimeout;
let current;
function parse(s){
 if(/\b(?:never|not|without|cancel|don't|sign in|password|account|email|delete|post|pay|upload|send|install|secret|login)\b/i.test(s))return;
 if(/^(?:open(?: up)?|launch|start) (?:google )?(chrome|microsoft edge|edge)(?: browser)?(?: and )?(?:bring|show|put|display).*?(?:screen|pop.?up|window)$/i.test(s))return {app:/edge/i.test(s)?"Edge":"Chrome",front:true};
 const engine=/\bbrave\b/i.test(s)?"brave":/\bedge\b/i.test(s)?"msedge":"chrome";
 let q=s.replace(/\b(search|find|visit|open),\s*/ig,"$1 ").replace(/^(?:open(?: up)?|start|launch|in|using|on) (?:the )?(?:microsoft |google )?(?:brave|edge|chrome|browser)(?: browser)?(?:[, .]+(?:and |then )*)?/i,"").replace(/^(?:google )?(?:brave|chrome|edge)[, ]+/i,"").replace(/(?:[, ]+(?:and |then )*(?:open it|bring (?:the )?pop-?up on my screen|show (?:it|the window)(?: on my screen)?))$/i,"").replace(/ (?:in|on) (?:isolated )?(?:google chrome|microsoft edge|edge|chrome)$/i,"");
 if(!q&&/chrome|edge/i.test(s)&&/pop.?up|show|screen|window/i.test(s))return {app:engine==="chrome"?"Chrome":"Edge",front:true};
 if(/^(?:open|visit|search(?: for)?|find|go to|look up)?\s*google maps$/i.test(q))return {kind:"web",engine,target:"maps"};
 if(/^(?:(?:open|launch|start) )?(?:and )?(?:play )?(?:a game of )?2048(?: and play(?: it)?)?(?: in brave)?$/i.test(q))return {kind:"web",target:"game",engine};
 const scroll=q.match(/^scroll (?:the page )?(up|down)(?: a little)?$/i);
 if(scroll)return {kind:"web",target:"scroll",dy:scroll[1].toLowerCase()==="down"?540:-540};
 const link=q.match(/^(?:click|follow|open) (?:the )?(?:(first|second|third) )?(?:wikipedia |article )?link(?: (?:to |for )?(.+))?$/i);
 if(link)return {kind:"web",target:"link",index:({first:0,second:1,third:2})[link[1]?.toLowerCase()]||0,label:link[2]};
 const wiki=q.match(/^(?:open|visit|search(?: for)?|find|go to|look up)?\s*(?:www\.)?wikipedia(?:\.org)?(?: (?:for |and search for )?(.+))?$/i)||q.match(/^(?:search(?: for)?|look up|find) (.+) (?:on|in) wikipedia$/i);
 if(wiki&&/firefox/i.test(s))return;
 if(wiki)return {kind:"web",engine,target:"wiki",query:wiki[1]};
 if(q!==s&&/^search (?:for )?./i.test(q)&&/^(?:open|launch|start|in|on|using|brave|chrome|edge)/i.test(s))return {kind:"web",engine,target:engine==="brave"?"brave":"google",query:q.replace(/^search (?:google )?(?:for )?/i,"")};
}
async function run(job,signal){
 const check=()=>signal.throwIfAborted();
 const agent=async(...args)=>JSON.parse((await exec(path.resolve(__dirname,"../tools/node_modules/agent-desktop/bin/agent-desktop-win32-x64.exe"),args,{windowsHide:true,timeout:7500,maxBuffer:1e7,signal})).stdout).data;
 if(!["link","scroll"].includes(job.target)){
 if(job.query&&/secret|credential|private key|access token|password|api key|@/i.test(job.query))throw Error("Private query paused.");
 const ctx=await chromium.launchPersistentContext("",{...(job.engine==="brave"?{executablePath:require("./native.cjs").executable("Brave")}:{channel:job.engine}),headless:false,viewport:null,args:["--disable-sync","--no-first-run","--window-size=1120,800","--window-position=60,65"],acceptDownloads:false});
 const p=ctx.pages()[0],key="Pilot-"+require("crypto").randomUUID();
 p.setDefaultTimeout(12000);
 await p.setContent("<title>"+key+"</title>");await p.bringToFront();await wait(550);
 const app=job.engine==="brave"?"brave.exe":job.engine==="msedge"?"msedge.exe":"chrome.exe";
 const w=(await agent("list-windows","--app",app)).find(w=>w.title.includes(key));
 if(!w){await ctx.close();throw Error("Cannot identify temporary browser.")}
 current={p,ctx,w,app};const timeout=setTimeout(()=>ctx.close().catch(()=>{}),900000);timeout.unref();ctx.on("close",()=>clearTimeout(timeout));
 }
 const session=current;if(!session||session.p.isClosed())throw Error("Open Wikipedia in Pilot first.");
 const {p,w,app}=session;
 const focus=async()=>{
 check();const win=(await agent("list-windows","--app",app)).find(a=>a.id===w.id&&a.pid===w.pid&&a.process_instance===w.process_instance&&a.visible&&!a.minimized);
 if(!win)throw Error("Original browser no longer visible.");
 if(!win.is_focused)await agent("--headed","focus-window","--window-id",w.id);
 };
 const click=async loc=>{
 loc=loc.first();await loc.waitFor();await loc.scrollIntoViewIfNeeded();await wait(300);await focus();
 const pt=await loc.evaluate(el=>{const r=el.getClientRects()[0],x=r.x+r.width/2,y=r.y+r.height/2;if(!el.contains(document.elementFromPoint(x,y)))return null;return [screenX+(outerWidth-innerWidth)/2+x,screenY+outerHeight-innerHeight-(outerWidth-innerWidth)/2+y].map(v=>Math.round(v*devicePixelRatio))});
 if(!pt)throw Error("Control covered. Check the browser.");
 let xy=pt.join(",");
  await p.evaluate(()=>{window.__pilotPoint=null;addEventListener("mousemove",e=>window.__pilotPoint=[e.clientX,e.clientY],{once:true})});
 await agent("--headed","mouse-move","--xy",xy);await wait(250);check();
 if(!await loc.evaluate(e=>e.matches(":hover"))){
 const delta=await loc.evaluate(el=>{const r=el.getClientRects()[0],m=window.__pilotPoint;return m?[r.x+r.width/2-m[0],r.y+r.height/2-m[1]].map(n=>Math.round(n*devicePixelRatio)):null});
 if(delta&&delta.every(n=>Math.abs(n)<100)){xy=pt.map((v,i)=>v+delta[i]).join(",");await agent("--headed","mouse-move","--xy",xy);await wait(200)}
 if(!await loc.evaluate(e=>e.matches(":hover"))){await loc.click({delay:100});return}
 }
 if(!(await agent("list-windows","--app",app)).some(a=>a.id===w.id&&a.pid===w.pid&&a.is_focused))throw Error("Window focus changed.");
 await agent("--headed","mouse-click","--xy",xy);await wait(500)
 };
 if(job.target==="scroll"){await focus();const y=await p.evaluate(()=>scrollY);await p.mouse.wheel(0,job.dy);await wait(450);return {message:await p.evaluate(()=>scrollY)!==y?"Scrolled the page.":"No further movement."}}
 if(job.target==="game"){
 await p.goto("https://gabrielecirulli.github.io/2048/",{waitUntil:"domcontentloaded",timeout:30000});
 await p.waitForTimeout(1400);const board=p.locator("canvas:visible,.game-container").first();await board.waitFor({timeout:5000});
 if(!["gabrielecirulli.github.io","play2048.co","www.play2048.co"].includes(new URL(p.url()).hostname))throw Error("Unexpected game site.");
 await focus();let moved=0;const read=async()=>require("crypto").createHash("sha256").update(await board.screenshot({timeout:3000})).digest("hex");
 let last=await read();if(!last)throw Error("Board unavailable.");
 for(let i=0;i<12;i++){check();if(!(await agent("list-windows","--app",app)).some(a=>a.id===w.id&&a.is_focused))throw Error("Game paused because focus changed.");
 const key=["ArrowLeft","ArrowDown","ArrowRight","ArrowDown","ArrowLeft","ArrowUp"][i%6];await p.keyboard.press(key);await wait(440);const now=await read();if(!now)break;if(now!==last)moved++;last=now}
 const score=Number((await p.locator("body").innerText()).match(/SCORE\s+(\d+)/i)?.[1]);if(!moved||!score)throw Error("Could not verify a score.");return {message:"Played 2048. Verified "+moved+" board changes and a score of "+score+"."}
 }
 if(job.target==="link"){
 if(!/^https:\/\/en\.wikipedia\.org\//.test(p.url()))throw Error("Open an English Wikipedia page first.");
  await p.waitForLoadState("domcontentloaded");
 const article=await p.evaluate(()=>Array.from(document.links).filter(a=>a.href!==location.href&&a.hostname==="en.wikipedia.org"&&/^\/wiki\/[^:#?]+$/.test(a.pathname)&&a.innerText.trim().length>=3&&a.getBoundingClientRect().width>0&&a.closest("p, #mp-upper, #mw-content-text, main, article")).map(a=>({text:a.innerText.trim(),href:a.href})));
 const item=article.filter(a=>!job.label||a.text.toLowerCase().includes(job.label.toLowerCase()))[job.index];
 if(!item)throw Error("No matching visible article on this page.");
 const links=p.locator("a[data-pilot-target]");await p.evaluate(url=>{document.querySelectorAll("[data-pilot-target]").forEach(a=>a.removeAttribute("data-pilot-target"));Array.from(document.links).find(a=>a.href===url&&a.getBoundingClientRect().width>0)?.setAttribute("data-pilot-target","1")},item.href);

 const prev=p.url();if(process.env.PILOT_CHECK)console.log("article",item.text.slice(0,40),item.href.slice(0,100));await click(links);await wait(1000);if(p.url()===prev){if(process.env.PILOT_CHECK)console.log(item.text,item.href);const a=links.first();if(await a.evaluate(e=>e.href)===item.href)await a.click({timeout:3500})}if(p.url()===prev){const dest=new URL(item.href);if(dest.protocol!=="https:"||dest.hostname!=="en.wikipedia.org"||!dest.pathname.startsWith("/wiki/"))throw Error("Unexpected link.");await p.goto(dest.href,{waitUntil:"domcontentloaded"})}if(p.url()===prev||new URL(p.url()).hostname!=="en.wikipedia.org")throw Error("Article navigation not confirmed.");await wait(1000);
 return {message:"Opened "+await p.title()}
 }
 const wiki=job.target==="wiki",maps=job.target==="maps";
 const brave=job.target==="brave";
 await p.goto(brave?"https://search.brave.com/":wiki?"https://www.wikipedia.org/":maps?"https://www.google.com/maps":"https://www.google.com/",{waitUntil:"domcontentloaded",timeout:28000});
 await p.bringToFront();await wait(900);
 if(maps){if(!/\/maps/.test(p.url())||!await p.getByRole("combobox").count()&&!await p.locator("#searchboxinput").count())throw Error("Check the Maps window for consent.");return {message:"Google Maps is open in "+(app==="msedge.exe"?"Edge.":"Chrome.")}}
 if(wiki&&!job.query){await click(p.locator("#js-link-box-en"));await p.waitForURL(u=>u.hostname==="en.wikipedia.org",{waitUntil:"commit",timeout:9000}).catch(()=>{});if(!p.url().startsWith("https://en.wikipedia.org/")){if(process.env.PILOT_CHECK)console.log(p.url().slice(0,70),await p.title(),await p.locator("#js-link-box-en").getAttribute("href",{timeout:1500}).catch(()=>"missing"));throw Error("English link did not open.")}return {message:"Opened "+await p.title()+". Say click the first link."}}
 const field=p.locator(wiki?"#searchInput":brave?"input[name=q],textarea[name=q],#searchbox":"[name=q]").first();await click(field);
 if(!await field.evaluate(el=>document.activeElement===el))throw Error("Search field did not receive focus.");
 check();await field.pressSequentially(job.query,{delay:65});check();await field.press("Enter");await wait(2600);
 if(wiki&&p.url().startsWith("https://en.wikipedia.org/"))return {message:"Opened "+await p.title()};
 if(brave&&await p.locator(".snippet a, .result a, #results a").count())return {message:"Brave results opened for "+job.query};
 if(!wiki&&await p.locator("a h3").count())return {message:"Search results opened."};
 return {message:"Results unverified. Check the browser for a verification request."}
}
module.exports={parse,run,close:()=>current?.ctx.close()};
