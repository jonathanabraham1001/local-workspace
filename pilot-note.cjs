"use strict";
const path=require("path"),{execFile}=require("child_process"),wait=require("timers/promises").setTimeout;
async function run(job,signal){
 const exe=path.resolve(__dirname,"../tools/node_modules/agent-desktop/bin/agent-desktop-win32-x64.exe"),session="note-"+require("crypto").randomUUID();
 const call=(file,args,input)=>new Promise((ok,no)=>{
 const c=execFile(file,args,{windowsHide:true,signal,timeout:15000,maxBuffer:24000000},(e,v)=>e?no(Error("Notepad control changed. Check the visible tab.")):ok(v));
 c.stdin.on("error",()=>{});c.stdin.end(input)
 });
 const t=async(a,input)=>JSON.parse(await call(exe,[...a,"--session",session],input)).data;
 const list=async()=> (await t(["list-windows","--app","Notepad.exe"])).filter(w=>w.visible&&!w.minimized);
 const options=await list();let w=options.find(n=>n.is_focused)||options[0];
 if(!w&&job.kind==="read")throw Error("No visible Notepad editor.");
 if(!w){
 await call("powershell.exe",["-NoProfile","-Command","Start-Process notepad.exe -WindowStyle Normal"]);await wait(1500);w=(await list())[0]
 }
 if(!w)throw Error("No Notepad window.");
 const ps=path.join(__dirname,"PilotRead.ps1");
 const read=async()=>JSON.parse(await call("powershell.exe",["-NoProfile","-STA","-File",ps,String(w.id.slice(2)),String(w.pid)]));
 const focus=async()=>{const v=(await list()).find(n=>n.id===w.id&&n.pid===w.pid&&n.process_instance===w.process_instance);if(!v?.is_focused)throw Error("Notepad lost focus.")};
 if(job.kind==="read"){
 const r=await read();if(/password|private key|secret|api key|token|credential|billing/i.test(r.text))throw Error("Private text detected. Review it yourself.");
 return {message:r.text?"Notepad reads “"+r.text.slice(0,350)+"”":"The selected Notepad tab is blank.",silent:true}
 }
 await t(["--headed","focus-window","--window-id",w.id]);await focus();
 if(job.fresh){await t(["--headed","press","ctrl+t","--window-id",w.id]);await wait(600)}
 const before=await read();
 if(before.text)throw Error("The tab contains text. Ask for a new Notepad tab.");
 if(!job.text)return {message:"Blank Notepad tab ready."};
 const flat=n=>[n,...(n.children||[]).flatMap(flat)];
 let expected="";
 const clean=s=>s.replace(/\r\n?/g,"\n");
 for(const part of job.text.match(/[^\r\n]{1,100}|\r?\n/gu)||[]){
 const state=await read();if(clean(state.text)!==expected)throw Error("Tab changed. Stopped before typing.");
 const editor=flat((await t(["snapshot","--window-id",w.id])).tree).find(n=>n.name==="Text editor"&&n.role==="textfield"&&!n.is_password);
 if(!editor?.ref_id)throw Error("No visible text editor.");
 await t(["--headed","focus",editor.ref_id]);await focus();
 if(part.includes("\n"))await t(["--headed","press","return","--window-id",w.id]);
 else await t(["--headed","type",editor.ref_id,"--stdin","--interval-ms","16"],part);
 expected+=clean(part);await wait(180);await focus();
 if(clean((await read()).text)!==expected)throw Error("Notepad text differs. Stopped to avoid duplicate typing.")
 }
 return {message:"Typed and verified "+expected.length+" characters in Notepad."}
}
module.exports=run;
