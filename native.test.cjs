const {test}=require("node:test"),assert=require("node:assert/strict");
const cp=require("node:child_process"),fs=require("node:fs"),events=require("node:events");
const calls=[];
const old=cp.spawn;
cp.spawn=(file,args,options)=>{
 calls.push({file,args,options});
 const child=new events.EventEmitter();
 child.unref=()=>{};
 process.nextTick(()=>{child.emit("spawn");child.emit("exit",0)});
 return child;
};
const {parse,route}=require("./native.cjs");
cp.spawn=old;
test("regular launches, isolated tasks and prompt boundaries",async t=>{
 t.mock.method(fs,"existsSync",()=>true);
 for(const text of ["Open Google Chrome for me, please.","Open Google Chrome for me please.","Please, open Google Chrome.","Open the browser","Could you please open my Google browser for me?","Open a web browser"])assert.deepEqual(parse(text),{app:"Chrome"});
 for(const text of ["Open isolated Chrome","Do not open Chrome","Open browser then type hello","Open Brave and delete files"])assert.equal(parse(text),undefined);
 for(const text of ["Open Brave","Open browser"]){await route({text});assert.deepEqual(calls.at(-1).args,[])}
 assert.match(calls[0].file,/brave.exe$/);assert.match(calls[1].file,/chrome.exe$/);
});
test("Gmail and WinGet require single-use exact approvals",async t=>{
 t.mock.method(fs,"existsSync",()=>true);
 const first=route({text:"Open Gmail for alice at gmail dot com in Chrome"});
 assert.ok(first.token);assert.equal(calls.length,2);
 assert.throws(()=>route({token:"wrong"}));
 await route({token:first.token});
 assert.match(calls.at(-1).args[0],/authuser=alice%40gmail.com$/);
 assert.throws(()=>route({token:first.token}));
 assert.ok(parse("Open my work account").message);
 assert.ok(parse("install abc.exe & echo").message);
 const second=route({text:"Install VLC"});
 assert.equal(calls.length,3);
 await route({token:second.token});
 assert.deepEqual(calls.at(-1).args,["install","--exact","--id","VideoLAN.VLC","--source","winget","--interactive"]);
 const third=route({text:"Install Git"});
 route({text:"cancel"});assert.throws(()=>route({token:third.token}));
});
