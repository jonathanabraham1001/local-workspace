"use strict";
// Dedicated runtime. No workspace server, user browser profile or coding queue.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),{spawn}=require("node:child_process");
const {chromium}=require("../tools/node_modules/playwright");
const {setTimeout:wait}=require("node:timers/promises");
const lock=path.join(__dirname,"state","pilot.lock");
fs.mkdirSync(path.dirname(lock),{recursive:true});
try{
 const pid=Number(fs.readFileSync(lock,"utf8"));
 if(pid>0){process.kill(pid,0);fs.writeFileSync(lock+".show","1");process.exit(0)}
}catch{}
fs.writeFileSync(lock,String(process.pid));
process.on("exit",()=>{try{if(fs.readFileSync(lock,"utf8")===String(process.pid))fs.unlinkSync(lock)}catch{}});
const test=process.argv.includes("--test");
const key=crypto.randomUUID();
process.env.PILOT_LOCAL_KEY=key;
const {app}=require("./server.cjs");
async function main(){
 await new Promise((resolve,reject)=>{app.once("error",reject);app.listen(43126,"127.0.0.1",resolve)});
 const url="http://127.0.0.1:43126";
 const runtime=await chromium.launch({channel:"msedge",headless:true,args:["--disable-background-timer-throttling"]});
 try{
 const context=await runtime.newContext();
 await context.route("**/*",route=>new URL(route.request().url()).origin===url?route.continue({headers:{...route.request().headers(),"x-pilot-key":key}}):route.abort());
 if(!test)await context.grantPermissions(["microphone"],{origin:url});
 const p=await context.newPage();
 if(test)p.on("pageerror",e=>console.error(e.message));
 let speaking;
 const quiet=()=>{if(speaking){speaking.kill();speaking=null}};
 p.on("close",quiet);
 await p.exposeFunction("stopVoice",quiet);
 await p.exposeFunction("localVoice",text=>new Promise(resolve=>{
  quiet();const cwd=path.join(__dirname,"state","speech"),exe=path.join(cwd,"runtime","Scripts","python.exe");
  if(test||!fs.existsSync(exe))return resolve(false);
  const c=speaking=spawn(exe,[path.join(__dirname,"pilot-speech.py")],{cwd,windowsHide:true,timeout:65000,stdio:["pipe","ignore","ignore"]});
  c.once("error",()=>resolve(false));c.once("exit",code=>{if(c===speaking)speaking=null;resolve(code===0)});c.stdin.on("error",()=>{});c.stdin.end(String(text).slice(0,600));
 }));
 let choosing=false;
 await p.exposeFunction("chooseVideo",async()=>{
  if(choosing)return;choosing=true;
  try{const path=await new Promise((ok,fail)=>require("child_process").execFile("powershell.exe",["-NoProfile","-STA","-Command",
"Add-Type -AssemblyName System.Windows.Forms; $d=New-Object System.Windows.Forms.OpenFileDialog; $d.Filter='Video|*.mp4';if($d.ShowDialog() -eq 'OK'){[Console]::OutputEncoding=[Text.Encoding]::UTF8;$d.FileName}"
  ],{windowsHide:true},(e,out)=>e?fail(e):ok(out.trim())));
  if(!/^[A-Za-z]:\\.+\.mp4$/i.test(path)||p.isClosed())return;
  if(!await p.evaluate(()=>{if(working)return false;switchPilot("video");return true}))return;
  await p.locator("#clip").setInputFiles(path)
  }finally{choosing=false}
 });
 await p.goto(url+"/?pilot=standalone");
 await p.waitForFunction(()=>typeof startWidget==="function");
 if(test)await p.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{const c=new AudioContext();await c.resume();return c.createMediaStreamDestination().stream}});
 await p.evaluate(async()=>{await refreshData();$("computer-btn").click()});
 await p.waitForFunction(()=>widgetSession?.ready,null,{timeout:14000});
 if(test)console.log("Pilot ready");
 while(!p.isClosed()&&await p.evaluate(()=>pilotPanel.open&&!!widgetSession)){
   if(fs.existsSync(lock+".show")){fs.unlinkSync(lock+".show");await p.evaluate(()=>{if(widgetSession)widgetSession.expand=true})}
   await wait(350)
 }
 await wait(400)
 }finally{require("./native.cjs").cancel();await runtime.close()}
}
main().catch(e=>{
 fs.writeFileSync(path.join(__dirname,"state","startup-error.log"),String(e.message).slice(0,500));
 console.error(e.message);
}).finally(()=>{app.close();process.exit()});

