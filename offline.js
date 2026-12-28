const clocks=[...document.querySelectorAll("span")].filter(x=>/^\d\d:\d\d:\d\d IST/.test(x.textContent));
function tick(){for(const el of clocks)el.textContent=el.textContent.replace(/^.{8}/,new Date().toLocaleTimeString("en-GB",{timeZone:"Asia/Kolkata"}))}
tick();setInterval(tick,1000);
document.querySelector("button.cta")?.addEventListener("click",()=>document.getElementById("featured")?.scrollIntoView({behavior:"smooth"}));
const pills=[...document.querySelectorAll(".pill-btn")];
if(pills.length===5){
 const on=pills[0].className,off=pills[1].className;
 pills.forEach((b,i)=>b.onclick=()=>{
  pills.forEach(a=>a.className=a===b?on:off);
  for(const card of document.querySelectorAll("[data-tags]")){
    card.style.display=!i||card.dataset.tags.split(" ").includes(["","mobile","web","ai","oss"][i])?"":"none";
  }
 });
}
const rows=[...document.querySelectorAll("a.blog-row")];
if(rows.length>8){
 const more=document.createElement("button");
 more.style.cssText="display:block;margin:32px auto;padding:16px 24px;border:1px solid #444;border-radius:30px;color:white;font:12px monospace";
 rows.at(-1).after(more);
 let count=0;
 function next(){
 count+=8;rows.forEach((row,i)=>row.style.display=i<count?"":"none");
 more.textContent="LOAD MORE BLOGS  +8 OF "+(rows.length-count)+"  ↓";
 if(count>=rows.length)more.remove();
 }
 more.onclick=next;next();
}
if(!matchMedia("(prefers-reduced-motion: reduce)").matches){
 for(const c of document.querySelectorAll("canvas")){
  c.style.width="100%";c.style.height="100%";
  c.animate([{opacity:1},{opacity:.62},{opacity:1}],{duration:5300,iterations:Infinity});
 }
}
