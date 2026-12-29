"use strict";
const fs=require("fs"),path=require("path"),{spawn}=require("child_process"),{randomUUID}=require("crypto");
const apps={Chrome:"Google/Chrome/Application/chrome.exe",Brave:"BraveSoftware/Brave-Browser/Application/brave.exe",Edge:"Microsoft/Edge/Application/msedge.exe",Firefox:"Mozilla Firefox/firefox.exe"};
const packages={chrome:"Google.Chrome","google chrome":"Google.Chrome",brave:"Brave.Brave",vlc:"VideoLAN.VLC",blender:"BlenderFoundation.Blender",firefox:"Mozilla.Firefox","vs code":"Microsoft.VisualStudioCode","visual studio code":"Microsoft.VisualStudioCode","7-zip":"7zip.7zip",git:"Git.Git",obs:"OBSProject.OBSStudio"};
function parse(input){
 const s=input.trim().replace(/[.!?]+$/,"").replace(/^(?:hey )?(?:ally|ali|pilot)[, ]+/i,"").replace(/^(?:(?:can|could|would|will) you )?(?:please[, ]+)?/i,"").replace(/(?:[, ]+(?:for me|please))+$/i,"");
 const install=s.match(/^install (.+)$/i);
 if(install){
  const name=install[1],id=Object.hasOwn(packages,name.toLowerCase())?packages[name.toLowerCase()]:/^[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9][a-z0-9_-]*)+$/i.test(name)?name:null;
  return id?{id,review:"Install "+id+" from the online Windows Package Manager catalog? Review any Windows prompts."}:{message:"Give an exact WinGet ID, for example Install VideoLAN.VLC."}
 }
 const action=s.replace(/^(?:open(?: up)?|launch|start|bring up|pull up|go to) /i,"");
 if(action===s&&!/^(?:brave|google chrome|chrome|browser|firefox|edge)$/i.test(s))return;
 const browser=action.match(/^(?:(?:my|the|a|new|normal|regular|default) )*(google chrome|chrome|google|brave|microsoft edge|edge|firefox|web browser|browser)(?: browser)?$/i);
 if(browser)return {app:Object.keys(apps).find(k=>browser[1].toLowerCase().includes(k.toLowerCase()))||"Chrome"};
 if(/\b(?:gmail|email|account)\b|@/i.test(action)&&!/\b(?:private|isolated)\b/i.test(action)){
  const address=action.replace(/\s+at\s+/gi,"@").replace(/\s+dot\s+/gi,".").replace(/\s*@\s*/g,"@");
  const match=address.match(/^(?:(?:my|the|google|chrome|browser|email|gmail|account|for|with|in|on|using|and|open|as|to|go) )*([a-z0-9_+.-]+@[a-z0-9.-]+\.[a-z]{2,})(?: (?:in|on|google|chrome|browser|gmail|account|email))*$/i);
  return match?{app:"Chrome",url:"https://mail.google.com/mail/u/?authuser="+encodeURIComponent(match[1]),review:"Open Gmail for "+match[1]+" in regular Chrome? Check the account shown in Google."}:{message:"Say Open Gmail for your full email address in Chrome. I won't guess which account."}
 }
}
function executable(app){
 const rel=app==="WinGet"?"Microsoft/WindowsApps/winget.exe":apps[app];
 if(app==="WinGet")return path.join(process.env.LOCALAPPDATA,rel);
 const file=[process.env.ProgramFiles,process.env["ProgramFiles(x86)"],process.env.LOCALAPPDATA].filter(Boolean).map(root=>path.join(root,rel)).find(f=>fs.existsSync(f));
 if(!file)throw Error(app+" was not found on this PC.");
 return file
}
function run(plan){
 const file=executable(plan.id?"WinGet":plan.app);
 return new Promise((resolve,reject)=>{
 const child=spawn(file,plan.id?["install","--exact","--id",plan.id,"--source","winget","--interactive"]:plan.url?[plan.url]:[],{cwd:path.dirname(file),stdio:"ignore",detached:true,windowsHide:false});
 child.once("error",reject);
 if(plan.id)child.once("exit",code=>resolve({message:code===0?"WinGet installed "+plan.id:"WinGet did not confirm installation ("+code+"). Check Windows prompts or existing versions."}));
 else child.once("spawn",()=>{child.unref();resolve({message:"Requested "+plan.app+(plan.url?" with Gmail. Check the account in Chrome.":"." )})});
 })
}
let pending;
function route(body){
 if(body.token){
 const p=pending;
 if(!p||p.token!==body.token||p.until<Date.now())throw Error("Expired request. Ask again.");
 pending=null;return run(p.plan)
 }
 pending=null;
 const plan=parse(String(body.text||"").slice(0,1600));
 if(!plan)return {};
 if(plan.message)return plan;
 if(plan.review){pending={token:randomUUID(),until:Date.now()+120000,plan};return {token:pending.token,message:plan.review}}
 return run(plan)
}
module.exports={parse,route,executable};
