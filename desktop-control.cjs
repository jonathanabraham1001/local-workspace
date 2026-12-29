"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const executable = path.join(__dirname, "..", "tools", "node_modules", "agent-desktop", "bin", "agent-desktop-win32-x64.exe");
const target = JSON.parse(process.env.LOCAL_WORKSPACE_DESKTOP_TARGET || "{}");
const session = process.env.LOCAL_WORKSPACE_DESKTOP_SESSION;
if (!target.app || !target.title || !session || !/^[a-z0-9-]+$/.test(session)) throw Error("No desktop target approved in this workspace run.");
let namespace=session;
const operation = target.operation === "type" ? "type" : "click";
function invoke(args, input) {
  const result = spawnSync(executable, [...args, "--session", namespace], { encoding: "utf8", windowsHide: true, timeout:12000,maxBuffer:24000000,input });
  if (result.error) throw result.error;
  const parsed = JSON.parse(result.stdout);
  if(!parsed.ok&&target.repair&&args[0]==="type"&&parsed.error?.details?.kind==="post_action_verification"&&parsed.error.details.post_state?.role==="textfield")return {rejected:true};
  if (!parsed.ok || result.status !== 0) throw Error(operation === "type" ? "Agent Desktop keyboard operation failed." : JSON.stringify(parsed));
  return parsed.data;
}
function snapshot() {
  const windows = invoke(["list-windows", "--app", target.app]);
  const matches = windows.filter(window => window.title === target.title && (target.windowId==null||window.id===target.windowId) && window.visible && !window.minimized);
  if (matches.length !== 1 || (target.instance && target.instance!==matches[0].process_instance) || (target.windowId != null && matches[0].id !== target.windowId)) throw Error("Expected exactly one approved visible window.");
  const state = invoke(["snapshot", "--window-id", matches[0].id, "--include-bounds"]);
  if (state.window.id !== matches[0].id || state.window.title !== target.title) throw Error("Approved window changed.");
  return state;
}
function flatten(node) { return [node, ...(node.children || []).flatMap(flatten)]; }
function controlFrom(state,optional=false) {
  const matched = flatten(state.tree).filter(node=>!node.is_password).filter(node => operation === "click" ?
    node.role === "button" && node.name?.toLowerCase() === target.button?.toLowerCase() && node.bounds :
    node.name === target.field && node.ref_id && node.available_actions?.some(action => action === "TypeText" || action === "SetValue"));
  if(optional&&(!matched.length||matched.length===1&&matched[0].states?.includes("disabled")))return null;
  if (matched.length !== 1) throw Error("Expected exactly one approved control.");
  return matched[0];
}
function observe() {
  const state = snapshot();
  const control = target.windowId != null ? {name:target.button || target.field} : controlFrom(state);
  return { window: state.window.title, control: control.name, visibleText: flatten(state.tree).filter(node => node.role === "statictext" && node.name).map(node => node.name) };
}
function claimAction() {
  const directory = path.join(__dirname, "state", "desktop-actions");
  fs.mkdirSync(directory, { recursive: true });
  try { fs.writeFileSync(path.join(directory, session + ".json"), JSON.stringify({ operation, time: new Date().toISOString() }), { flag: "wx" }); }
  catch { throw Error("This one-time desktop approval has already been consumed."); }
}
const action = process.argv[2];
if(action==="frame"){
 const snap=snapshot();
 if(flatten(snap.tree).some(n=>n.is_password||/password|private key|api key|credit card|passcode|access token/i.test(n.name||"")))throw Error("Private window");
 const image=invoke(["screenshot","--window-id",snap.window.id]);
 snapshot();
 if(!image.data?.startsWith("iVBOR"))throw Error("Invalid PNG");
 console.log(JSON.stringify({image:image.data,labels:flatten(snap.tree).filter(n=>n.role==="statictext"&&n.name).map(n=>n.name.slice(0,180)).slice(0,6)}));
}else if(action==="controls"){
  const current=snapshot();
  const all=flatten(current.tree).filter(n=>n.name && n.name.length<=140 && !/password|secret|token|api key|credit card|passcode/i.test(n.name) && !n.is_password);
  const controls=all.filter(n=>n.role==="button"&&n.bounds || n.ref_id&&n.available_actions?.some(a=>a==="TypeText"||a==="SetValue")).map(n=>({operation:n.role==="button"?"click":"type",name:n.name,...(n.role!=="button"?{existing:!!n.value,valueHash:require("node:crypto").createHash("sha256").update(String(n.value??"")).digest("hex")}:{})}));
  console.log(JSON.stringify({windowId:current.window.id,controls:controls.filter(c=>controls.filter(x=>x.operation===c.operation&&x.name===c.name).length===1).slice(0,80)}));
} else if (action === "snapshot" || action === "verify") {
  console.log(JSON.stringify(observe(), null, 2));
} else if (action === operation) {
  if(target.adaptive){
    const start=spawnSync(executable,["session","start","--no-trace","--name","Ally Pilot"],{windowsHide:true,encoding:"utf8",timeout:3500});
    namespace=JSON.parse(start.stdout).data.session_id;
    process.on("exit",()=>{try{invoke(["session","end"])}catch{}});
  }
  const before = snapshot();
  if(target.adaptive&&!controlFrom(before,true)){console.log(JSON.stringify({waiting:true}));process.exit(0)}
  controlFrom(before);
  invoke(["--headed", "focus-window", "--window-id", before.window.id]);
  const focused = snapshot();
  if (focused.window.id !== before.window.id) throw Error("Window changed before input.");
  let control = controlFrom(focused);
  let overlay=false;
  if(target.adaptive){
    if(!control.ref_id)throw Error("No stable control.");
    try{
      try{invoke(["cursor-overlay","enable","--label","Ally Pilot","--accent","#44dda1"]);overlay=true}catch{}
      invoke(["--headed","hover",control.ref_id]);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,280);
      const fresh=snapshot();
      const latest=controlFrom(fresh,true);
      if(!latest||JSON.stringify(latest.bounds)!==JSON.stringify(control.bounds)){
        console.log(JSON.stringify({waiting:true}));return;
      }
      control=latest;
    }finally{if(overlay)try{invoke(["cursor-overlay","disable"])}catch{}}
  }
  if(operation==="type"&&target.valueHash&&target.valueHash!==require("node:crypto").createHash("sha256").update(String(control.value??"")).digest("hex"))throw Error("Field changed since review.");
  claimAction();
  if (operation === "click" && target.windowId != null) {
    if(!control.ref_id)throw Error("No stable accessibility reference.");
    const result=invoke(["--headed","click",control.ref_id]);
    const after=observe();
    const previous=flatten(focused.tree).filter(n=>n.role==="statictext"&&n.name).map(n=>n.name);
    console.log(JSON.stringify({after,evidence:JSON.stringify(previous)!==JSON.stringify(after.visibleText)?"Window text changed":"Click delivered · outcome unconfirmed",overlay}));
  } else if (operation === "click") {
    const { x, y, width, height } = control.bounds;
    const point = Math.round(x + width / 2) + "," + Math.round(y + height / 2);
    const result = invoke(["--headed", "mouse-click", "--xy", point]);
    console.log(JSON.stringify({ delivery: result, after: observe() }, null, 2));
  } else {
    if(target.fixId&&(invoke(["get",control.ref_id,"--property","value"]).value!==""||control.value||JSON.stringify(control.native_id)!==target.fixId||!control.available_actions.includes("SetValue")))throw Error("Changed field");
    const result = invoke([...(target.windowId==null?["--headed"]:[]),target.fixId?"set-value":"type",control.ref_id,"--stdin"], target.text);
    if(target.adaptive){
      const field=controlFrom(snapshot());
      if(field.value!==target.text&&field.value!==String(control.value||"")+target.text){
        if(target.repair&&result.rejected&&invoke(["get",field.ref_id,"--property","value"]).value===""&&!field.value&&!control.value&&!target.review&&field.native_id&&JSON.stringify(field.native_id)===JSON.stringify(control.native_id)&&field.role==="textfield"&&field.available_actions.includes("SetValue")){console.log(JSON.stringify({empty:true,fixId:JSON.stringify(field.native_id)}));return}
        console.log(JSON.stringify({mismatch:true}));return;
      }
    }
    console.log(JSON.stringify({after:observe(),evidence:"Text verified",overlay}));
  }
} else {
  throw Error("This operation was not approved for the current run.");
}
