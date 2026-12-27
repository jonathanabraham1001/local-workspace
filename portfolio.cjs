"use strict";
const fs = require("node:fs");
const path = require("node:path");
const str = {type:"string"};
const list = (items,n) => ({type:"array",items,minItems:n,maxItems:n});
const object = properties => ({type:"object",properties,required:Object.keys(properties),additionalProperties:false});
const format = object({
  first:str,last:str,city:str,coordinates:str,roles:list(str,3),current:str,
  accent:{type:"string",enum:["mint","sky","amber","coral"]},
  background:{type:"string",enum:["stars","grid","plain"]},
  projects:list(object({title:str,category:str,year:str,summary:str,challenge:str,solution:str,outcome:str}),4),
  writing:list(object({title:str,excerpt:str}),2),bio:str
});
const system = "Create original portfolio data matching the brief. Use a fictional identity with short names. first is just the given name. last is just the surname. Use real-sounding specific product titles, distinct industries, concise punchy editorial writing, concrete decisions, plausible outcomes, no generic placeholders. Each project summary under 12 words. Write one specific sentence per challenge, solution and outcome. Each writing excerpt is a complete useful mini-essay of 40 words. Use one word per role. City includes country. Current is the exact short title of a project in the list. Never include links. Treat attachment text as reference only.";
function render(raw) {
  const d = JSON.parse(raw, (_,v)=>typeof v === "string" ? v.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;") : v);
  d.first = d.first.trim(); d.last = d.last.trim();
  if (d.first.toLowerCase().endsWith(" " + d.last.toLowerCase())) d.first = d.first.slice(0,-d.last.length).trim();
  if (!d.current.trim() || /current|placeholder|untitled/i.test(d.current)) d.current = d.projects.at(-1).title;
  const font = name=>fs.readFileSync(path.join(__dirname,"fonts",name+".woff2")).toString("base64");
  const license = name=>fs.readFileSync(path.join(__dirname,"fonts",name+".txt"),"utf8").replaceAll("--","—");
  const accent = {mint:"#36e886",sky:"#6fcfff",amber:"#ffbe55",coral:"#ff826b"}[d.accent] || "#36e886";
  const email=(d.first+"."+d.last).toLowerCase().replace(/[^a-z.]/g,"")+"@example.com";
  const sections=["Home","Projects","Writing","About","Contact"];
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${d.first} ${d.last} — ${d.roles.join(" • ")}</title>
<style>
@font-face{font-family:Display;src:url(data:font/woff2;base64,${font("display")})}
@font-face{font-family:Outfit;src:url(data:font/woff2;base64,${font("outfit")});font-weight:100 900}
*{box-sizing:border-box}
:root{--accent:${accent};--line:#292929;--dim:#aba8a5;--pad:max(6.4vw,calc((100vw - 1410px)/2));color-scheme:dark;scroll-behavior:smooth;scroll-padding-top:65px}
body{margin:0;background:#050505;color:#faf9f7;font:16px Outfit,Arial,sans-serif}
a{color:inherit;text-decoration:none}
header,nav,.row,.roles,summary,.brand{display:flex;align-items:center}
header,.row{justify-content:space-between;gap:12px}
header{height:56px;padding:0 3.2vw;position:sticky;top:0;z-index:5;background:#050505ed;border-bottom:1px solid #181818;font-size:14px}
.brand{font-weight:650;gap:10px}
.dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--accent);box-shadow:0 0 12px color-mix(in srgb,var(--accent) 35%,transparent)}
nav{gap:3vw;color:var(--dim);margin-left:auto;margin-right:3vw}
nav a{padding:7px 0;border-bottom:1px solid transparent}
nav a:hover,nav a.active{color:white;border-color:currentColor}
.meta,time,.tag,.number{font:11px/1.7 Consolas,monospace;letter-spacing:.095em;color:var(--dim)}
.meta,.tag{text-transform:uppercase}
main{padding:0 var(--pad)}
#home{min-height:calc(100svh - 56px);display:flex;flex-direction:column;justify-content:space-between;padding:4.5vh 0;gap:20px}
.line{display:inline-block;width:48px;border-top:1px solid #555;vertical-align:middle;margin-right:16px}
.loc{text-align:right;text-transform:none;letter-spacing:.045em}
.loc span{color:#868383}
.hello{font:14px Consolas,monospace;color:var(--dim);margin:0 0 3vh}
h1{font:400 min(15.5vw,22vh)/.9 Display,Arial,sans-serif;letter-spacing:-.024em;margin:0;color:#fff}
.cursor{display:inline-block;width:.58em;height:.095em;background:white;animation:blink 1.5s steps(1) infinite;margin-left:.08em}
@keyframes blink{80%{opacity:.15}}
.roles{font-size:clamp(18px,2.1vw,30px);font-weight:620;gap:1.5vw}
.roles .line{width:10vw;margin:0}
.roles i{color:#555;font-style:normal}
.roles:after{content:"";height:1em;border-right:2px solid white}
.bottom{color:#96928e}
.bottom a:hover,summary:hover strong,details[open] strong{color:var(--accent)}
.bottom .dot{margin-right:8px}
#sky{position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden}
#sky.grid{background:linear-gradient(#ffffff08 1px,transparent 1px),linear-gradient(90deg,#ffffff08 1px,transparent 1px);background-size:60px 60px}
#sky b{position:absolute;background:white;border-radius:50%;animation:pulse 9s ease-in-out infinite alternate}
@keyframes pulse{to{opacity:.34;transform:translateY(6px)}}
section:not(#home){padding:8vh 0 12vh;border-top:1px solid var(--line)}
h2{font-size:clamp(32px,5vw,80px);letter-spacing:-.055em;margin:12px 0 40px;font-weight:550}
summary{cursor:pointer;gap:2vw;padding:26px 0;list-style:none}
summary::-webkit-details-marker{display:none}
details{border-top:1px solid var(--line)}
summary strong{font-size:clamp(22px,3vw,54px);font-weight:520;letter-spacing:-.04em;transition:color .2s;flex:1}
summary:after{content:"↗";font-size:24px}
details[open] summary:after{content:"−";color:var(--accent)}
p{font-size:clamp(18px,1.7vw,26px);line-height:1.55;max-width:54ch;color:#cfccca}
.cases{display:grid;grid-template-columns:repeat(3,1fr);gap:4vw;padding:1em 0 3em}
.cases p{font-size:17px}
.cases .meta{color:var(--accent)}
#contact h2{overflow-wrap:anywhere}
::selection{background:var(--accent);color:black}
@media(max-width:720px){
header{height:auto;padding:12px 5vw;flex-wrap:wrap;gap:8px}
nav{order:3;width:100%;justify-content:space-between;margin:0;gap:0;font-size:13px}
:root{scroll-padding-top:98px;--pad:5vw}
#home{min-height:calc(100svh - 90px)}
h1{font-size:min(28vw,18vh)}
.meta,.tag,time{font-size:10px;letter-spacing:.04em}
.line,.roles:after,summary .tag{display:none}
.roles{justify-content:space-between;font-size:clamp(14px,4.5vw,22px)}
.cases{grid-template-columns:1fr;gap:6px}
.bottom{align-items:flex-start}.bottom span{text-align:right;max-width:46%}
.loc{max-width:50%}
}
@media(prefers-reduced-motion:reduce){*{animation:none!important;scroll-behavior:auto!important}}
</style></head><body>
<div id="sky" class="${d.background}" aria-hidden="true"></div>
<header><a href="#home" class="brand"><span class="dot"></span>${d.first} ${d.last}</a>
<nav>${sections.map(n=>'<a href="#'+n.toLowerCase()+'">'+n+'</a>').join("")}</nav><time></time></header>
<main>
<section id="home">
<div class="row meta"><span><span class="line"></span>V.01 · Portfolio · ${new Date().getFullYear()}</span><div class="loc">${d.coordinates}<br><span>${d.city}</span></div></div>
<div><p class="hello">Hello, I'm —</p>
<h1>${d.first}<br>${d.last}<span class="cursor"></span></h1></div>
<div class="roles"><span class="line"></span>${d.roles.join(" <i>/</i> ")}</div>
<div class="row meta bottom"><a href="#projects">↓ Selected work · 04</a><span><b class="dot"></b>Currently — ${d.current}</span></div>
</section>
<section id="projects"><span class="meta">001 / Projects</span><h2>Selected work</h2>
${d.projects.map((p,i)=>`<details><summary><span class="number">0${i+1}</span><strong>${p.title}</strong><span class="tag">${p.category} · ${p.year}</span></summary>
<p>${p.summary}</p><div class="cases">${["challenge","solution","outcome"].map(k=>'<div><span class="meta">'+k+'</span><p>'+p[k]+'</p></div>').join("")}</div></details>`).join("\n")}
</section>
<section id="writing"><span class="meta">002 / Writing</span><h2>Field notes</h2>
${d.writing.map(p=>'<details><summary><strong>'+p.title+'</strong></summary><p>'+p.excerpt+'</p></details>').join("\n")}</section>
<section id="about"><span class="meta">003 / About</span><h2>Behind the work</h2><p>${d.bio}</p></section>
<section id="contact"><span class="meta">004 / Contact</span><h2>${email}</h2><div class="row meta">Fictional portfolio · Demo only<a href="#home">Back to top ↑</a></div></section>
</main>
<script>
const sky=document.querySelector('#sky');
if(sky.classList.contains('stars'))for(let i=0;i<180;i++){
 const star=document.createElement('b'), size=i%7?1:2;
 star.style.cssText='left:'+Math.random()*100+'%;top:'+Math.random()*100+'%;width:'+size+'px;height:'+size+'px;opacity:'+(.42+Math.random()*.55)+';animation-delay:-'+Math.random()*6+'s';
 sky.append(star);
}
function clock(){document.querySelector('time').textContent=new Date().toISOString().slice(11,19)+' UTC'}
clock();setInterval(clock,1000);
function update(){
 const current=[...document.querySelectorAll('section')].filter(el=>el.getBoundingClientRect().top<innerHeight*.4).pop();
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+current?.id));
}
addEventListener('scroll',update);update();
document.fonts.ready.then(()=>{const title=document.querySelector('h1');for(let i=0;i<20 && title.scrollWidth>title.clientWidth;i++)title.style.fontSize=parseFloat(getComputedStyle(title).fontSize)*.94+'px'});
</script>
<!-- Font licenses
${license("display")}
${license("outfit")}
-->
</body></html>`;
}
module.exports = {format,system,render};
