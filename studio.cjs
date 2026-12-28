"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {spawn}=require("node:child_process");
const root=path.join(__dirname,"state","studio");
const plans=new Map();
const palette=["blue","red","gold","green","purple","silver"],shapes=["cube","ring","crystal"];
function program(name,args,cwd,signal){
 return new Promise((resolve,reject)=>{
  const child=spawn(name,args,{cwd,windowsHide:true,signal,timeout:600000});
  let log="";for(const stream of [child.stderr,child.stdout])stream.on("data",b=>log=(log+b).slice(-900));
  child.on("error",reject);child.on("close",n=>n===0?resolve():reject(Error("Render failed. "+log)));
 });
}
async function prepare({kind,task,model}){
 if(!["animation","video"].includes(kind)||!task?.trim()||task.length>1500)throw Error("Describe your scene or edit.");
 const scene=kind==="animation";
 const properties=scene?{shape:{type:"string",enum:shapes},color:{type:"string",enum:palette},float:{type:"boolean"},seconds:{type:"integer",minimum:1,maximum:10}}:{start:{type:"integer",minimum:0,maximum:3600},seconds:{type:"integer",minimum:1,maximum:120},grayscale:{type:"boolean"},mute:{type:"boolean"},mirror:{type:"boolean"}};
 const r=await fetch("http://127.0.0.1:11434/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},signal:AbortSignal.timeout(90000),body:JSON.stringify({model,think:false,stream:false,format:{type:"object",properties,required:Object.keys(properties)},messages:[{role:"system",content:scene?"Choose settings for a rotating 3D object. Default 3 seconds, no floating unless requested.":"Choose video edit settings in seconds. Default start 0, duration 10, all effects false unless requested."},{role:"user",content:task}],options:{temperature:0,num_ctx:8192,num_predict:160}})});
 const reply=await r.json(),cfg=JSON.parse(reply.message?.content||"{}");
 for(const [k,s] of Object.entries(properties)){
  const value=cfg[k];
  if(s.enum?!s.enum.includes(value):s.type==="boolean"?typeof value!=="boolean":!Number.isInteger(value)||value<s.minimum||value>s.maximum)throw Error("Unsupported media setting.");
 }
 const id=crypto.randomUUID();
 for(const [key,p] of plans)if(p.until<Date.now())plans.delete(key);
 plans.set(id,{kind,cfg,until:Date.now()+300000});
 return {id,cfg,usage:{model,tokens:{input:reply.prompt_eval_count||0,output:reply.eval_count||0}}};
}
function file(id,ext){
 if(!/^[a-f0-9-]{36}$/.test(id)||!["mp4","blend"].includes(ext))throw Error("Invalid media request.");
 return path.join(root,id,"studio."+ext);
}
async function run({id,approved,audioVideo},signal){
 const plan=plans.get(id);
 if(!plan||approved!==true||plan.until<Date.now())throw Error("Approve a current plan first.");
 plans.delete(id);
 const dir=path.dirname(file(id,"mp4")),c=plan.cfg;
 fs.mkdirSync(dir,{recursive:true});
 const args=["-nostdin","-v","error","-n"];
 if(plan.kind==="animation"){
  const base=path.join(process.env.ProgramFiles,"Blender Foundation");
  const blender=fs.existsSync(base)&&fs.readdirSync(base).filter(n=>/^Blender \d+\.\d+$/.test(n)).sort().reverse().map(n=>path.join(base,n,"blender.exe")).find(f=>fs.existsSync(f));
  fs.writeFileSync(path.join(dir,"scene.json"),JSON.stringify(c));
  await program(blender||"blender.exe",["--background","--factory-startup","--disable-autoexec","--python-exit-code","1","--python",path.join(__dirname,"scene.py")],dir,signal);
  args.push("-framerate","12","-start_number","1","-i","frame-%04d.png","-an");
 }else{
  if(!audioVideo||audioVideo.length>45000000)throw Error("Select an MP4 up to 32 MB.");
  const bytes=Buffer.from(audioVideo,"base64");
  if(bytes.toString("ascii",4,8)!=="ftyp")throw Error("Select a local MP4.");
  const src=path.join(dir,"source.mp4");
  fs.writeFileSync(src,bytes,{flag:"wx"});
  args.push("-protocol_whitelist","file","-ss",String(c.start),"-f","mov","-i",src,"-t",String(c.seconds),"-vf",["scale=trunc(iw/2)*2:trunc(ih/2)*2",c.grayscale?"hue=s=0":"",c.mirror?"hflip":""].filter(Boolean).join(","));
  if(c.mute)args.push("-an");else args.push("-c:a","aac");
 }
 try{
  await program("ffmpeg.exe",[...args,"-map_metadata","-1","-c:v","libx264","-pix_fmt","yuv420p","-movflags","+faststart","studio.mp4"],dir,signal);
  await program("ffmpeg.exe",["-nostdin","-v","error","-xerror","-i","studio.mp4","-map","0:v:0","-frames:v","1","-f","null","-"],dir,signal);
  if(fs.statSync(file(id,"mp4")).size<1024)throw Error("No frames. Check the start time.");
  return {id,scene:plan.kind==="animation"};
 }finally{if(plan.kind==="video")fs.rmSync(path.join(dir,"source.mp4"),{force:true});}
}
module.exports={prepare,run,file};
