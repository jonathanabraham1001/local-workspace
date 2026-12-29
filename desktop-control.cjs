"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const executable = path.join(__dirname, "..", "tools", "node_modules", "agent-desktop", "bin", "agent-desktop-win32-x64.exe");
const target = JSON.parse(process.env.LOCAL_WORKSPACE_DESKTOP_TARGET || "{}");
const session = process.env.LOCAL_WORKSPACE_DESKTOP_SESSION;
if (!target.app || !target.title || !session || !/^[a-z0-9-]+$/.test(session)) throw Error("No desktop target approved in this workspace run.");
const operation = target.operation === "type" ? "type" : "click";
function invoke(args, input) {
  const result = spawnSync(executable, [...args, "--session", session], { encoding: "utf8", windowsHide: true, timeout:12000,maxBuffer:24000000,input });
  if (result.error) throw result.error;
  const parsed = JSON.parse(result.stdout);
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
function controlFrom(state) {
  const matched = flatten(state.tree).filter(node=>!node.is_password).filter(node => operation === "click" ?
    node.role === "button" && node.name === target.button && node.bounds :
    node.name === target.field && node.ref_id && node.available_actions?.some(action => action === "TypeText" || action === "SetValue"));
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
  const before = snapshot();
  controlFrom(before);
  invoke(["--headed", "focus-window", "--window-id", before.window.id]);
  const focused = snapshot();
  if (focused.window.id !== before.window.id) throw Error("Window changed before input.");
  const control = controlFrom(focused);
  if(operation==="type"&&target.valueHash&&target.valueHash!==require("node:crypto").createHash("sha256").update(String(control.value??"")).digest("hex"))throw Error("Field changed since review.");
  claimAction();
  if (operation === "click" && target.windowId != null) {
    if(!control.ref_id)throw Error("No stable accessibility reference.");
    const result=invoke(["--headed","click",control.ref_id]);
    console.log(JSON.stringify({delivery:result,after:observe()}));
  } else if (operation === "click") {
    const { x, y, width, height } = control.bounds;
    const point = Math.round(x + width / 2) + "," + Math.round(y + height / 2);
    const result = invoke(["--headed", "mouse-click", "--xy", point]);
    console.log(JSON.stringify({ delivery: result, after: observe() }, null, 2));
  } else {
    const result = invoke([...(target.windowId==null?["--headed"]:[]), "type", control.ref_id, "--stdin"], target.text);
    console.log(JSON.stringify({ delivery: result.disposition || { action: "type" }, after: observe() }, null, 2));
  }
} else {
  throw Error("This operation was not approved for the current run.");
}
