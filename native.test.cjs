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
test("desktop workflows and web confirmations",()=>{
 for(const s of ["Open Calculator and calculate 37 × 24","37 x 24","calculate 37 times 24","In Calculator, click Three, click Seven, click Multiply by, click Two, click Four, click Equals"])assert.equal(parse(s).expected,888);
 assert.deepEqual(parse("Click Seven").keys,["Seven"]);
 assert.equal(parse("Open Notepad and type Hello, world!").text,"Hello, world!");
 assert.equal(parse("Type hello into Notepad").text,"hello");
 assert.equal(parse("Open Paint and draw a circle").kind,"circle");
 assert.equal(parse("Click Oval").kind,"oval");
 assert.ok(parse("Open Wikipedia in isolated Firefox").review);
 assert.ok(parse("Search Google for sunny days").review);
 const normal=parse("Search Google for sunny days in regular Chrome");assert.ok(normal.review);assert.equal(normal.url,"https://www.google.com/search?q=sunny%20days");
 assert.equal(parse("Do not open Calculator and calculate 1 + 1"),undefined);
 assert.ok(parse("Search Google for my password").message);
});

test("spoken workflow variants",()=>{
 const cases=[["Open Paint and draw a circle","circle"],["Please draw a house in Paint","house"],["Create a new file","blank"],["Open Blender and stack two boxes","stack"],["Place a box in Blender","stack"],["Open a new Notepad tab and type Hello","note"],["What is written in Notepad?","read"],["Draw chess in Word","chess"],["Write a palindrome program in C and Python","palindrome"]];
 for(const [input,kind] of cases)assert.equal(parse(input)?.kind,kind,input);
 assert.equal(parse("Is Ally Pilot open?").message,"Yes, Ally Pilot is running.");
 assert.equal(parse("Is Ally open?").message,"Yes, Ally Pilot is running.");
 assert.equal(parse("Open Brave and search for online games and show me the results").query,"online games");
 assert.equal(parse("Chrome, Search, Wikipedia").target,"wiki");
 assert.equal(parse("In Edge, search Google Maps and open it").target,"maps");
 assert.equal(parse("Open Brave and play 2048").target,"game");
 assert.equal(parse("Open up Chrome and bring the pop-up on my screen").front,true);
});
