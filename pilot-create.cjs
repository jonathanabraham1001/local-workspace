"use strict";
const fs=require("fs"),path=require("path"),{spawn,execFile}=require("child_process"),wait=require("timers/promises").setTimeout;
let recent=0;
function parse(s){
 if(/\b(?:don't|never|delete|not|overwrite|replace|install|publish|upload|send|password|secret|deploy|billing|pay|account)\b/i.test(s))return;
 if(/\bblender\b/i.test(s)&&/\b(?:box|cube)\b/i.test(s)&&/place|add|put|make|create|drop|insert/i.test(s))return {kind:"stack",single:true};
 if(/\bblender\b/i.test(s)&&/\b(?:two|2)\s+(?:boxes|cubes)\b/i.test(s)&&/stack|top of|on top|above/i.test(s))return {kind:"stack"};
 if(/\bchess(?:board)?\b/i.test(s)&&/\bword\b/i.test(s)&&/create|draw|paint|make/i.test(s))return {kind:"chess"};
 if(/^(?:create|make|open) (?:a )?(?:new |blank )*(?:(text|python|c) )?file$/i.test(s))return {kind:"blank",ext:/python/i.test(s)?"py":/\bc\b/i.test(s)?"c":"txt"};
 if((/\bpalindrome\b/i.test(s)&&/write|create|make|program|code/i.test(s))||(recent>Date.now()&&/^(?:and |then |now |do |it |in |a |new |also |the same |file |please )*python(?: file)?(?: and run it)?$/i.test(s))){
 const langs=[/\bc\b/i.test(s)?"c":null,/python/i.test(s)?"python":null].filter(Boolean);
 if(!langs.length)return {message:"Which language should I use, C or Python?"};
 return {kind:"palindrome",langs}
 }
}
const c='#include <stdio.h>\n#include <string.h>\nint main(int argc, char **argv) {\n    if (argc != 2) { puts("Pass one word."); return 2; }\n    const char *word = argv[1];\n    size_t n = strlen(word);\n    for (size_t i = 0; i < n / 2; ++i) {\n        if (word[i] != word[n-1-i]) { puts("not palindrome"); return 0; }\n    }\n    puts("palindrome");\n    return 0;\n}\n';
const py='import sys\n\n\ndef is_palindrome(word):\n    return word == word[::-1]\n\n\nif __name__ == "__main__":\n    if len(sys.argv) != 2:\n        raise SystemExit("Pass one word.")\n    print("palindrome" if is_palindrome(sys.argv[1]) else "not palindrome")\n';
const terminal=String.raw`$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
try{
 if(Test-Path palindrome.c){
   Write-Host "Compiling palindrome.c" -ForegroundColor Green
   & "$env:LOCALAPPDATA\AllyPilot\app\state\compiler\ziglang\zig.exe" cc palindrome.c -o palindrome.exe
   if($LASTEXITCODE){throw 'Compile failed'}
 }
 foreach($lang in 'C','Python'){
   if($lang -eq 'C' -and !(Test-Path palindrome.c)){continue}
   if($lang -eq 'Python' -and !(Test-Path palindrome.py)){continue}
   foreach($word in 'level','pilot','madam','ab'){
    $expected=if($word -in 'level','madam'){'palindrome'}else{'not palindrome'}
    $result=if($lang -eq 'C'){& .\palindrome.exe $word}else{python.exe -I .\palindrome.py $word}
    Write-Host "$lang   $word   $result"
    if($LASTEXITCODE -or $result -cne $expected){throw "Failed $word"}
   }
 }
 'PASS'|Set-Content verified.txt -Encoding ascii
 Write-Host 'All tests passed' -ForegroundColor Green
}catch{ 'FAIL'|Set-Content verified.txt -Encoding ascii;Write-Host $_ -ForegroundColor Red }
`;
async function run(job,signal){
 const root=path.join(process.env.LOCALAPPDATA,"AllyPilot","Projects");fs.mkdirSync(root,{recursive:true});
 const cwd=fs.mkdtempSync(path.join(root,job.kind+"-"));
 const write=(f,t)=>fs.writeFileSync(path.join(cwd,f),t,{flag:"wx"});
 const start=async(file,args)=>{signal.throwIfAborted();if(file==="powershell.exe"){const ps=path.join(process.env.SystemRoot,"System32/WindowsPowerShell/v1.0/powershell.exe");if(job.kind==="palindrome")args=["-NoProfile","-Command", "Start-Process powershell.exe -WindowStyle Normal -ArgumentList @('-NoProfile','-NoExit','-File','test.ps1') -WorkingDirectory (Get-Location).Path"];await require("util").promisify(execFile)(ps,args,{cwd,windowsHide:true,signal,timeout:190000});return}const child=spawn(file,args,{cwd,detached:true,windowsHide:job.kind==="chess",stdio:"ignore"});await new Promise((ok,no)=>child.once("spawn",ok).once("error",no));child.unref()};
 if(job.kind==="blank"){const f="untitled."+job.ext;write(f,"");await start("notepad.exe",[path.join(cwd,f)]);return {message:"Created "+path.join(cwd,f)}}
 if(job.kind==="palindrome"){
 if(job.langs.includes("c")){write("palindrome.c",c);if(!fs.existsSync(path.join(process.env.LOCALAPPDATA,"AllyPilot/app/state/compiler/ziglang/zig.exe")))throw Error("C source created in "+cwd+". Select the optional C compiler in setup before running C.")}
 if(job.langs.includes("python"))write("palindrome.py",py);
 write("test.ps1",terminal);recent=Date.now()+300000;
 await start("powershell.exe",["-NoProfile","-NoExit","-File",path.join(cwd,"test.ps1")]);
 }else if(job.kind==="stack"){
 const folder=path.join(process.env.ProgramFiles,"Blender Foundation");
 const version=fs.readdirSync(folder).filter(n=>/^Blender \d+\.\d+$/.test(n)).sort().pop();
 await start(path.join(folder,version,"blender.exe"),["--factory-startup","--python",path.join(__dirname,"pilot-stack.py"),"--",job.single?"single":"stack",cwd]);
 }else if(job.kind==="chess"){
 await require("util").promisify(execFile)("python.exe",["-I",path.join(__dirname,"pilot-chess.py"),cwd],{windowsHide:true,signal});
 const word=[process.env.ProgramFiles,process.env["ProgramFiles(x86)"]].filter(Boolean).map(d=>path.join(d,"Microsoft Office/root/Office16/WINWORD.EXE")).find(f=>fs.existsSync(f));if(word)await start(word,[path.join(cwd,"Chess.docx")]);
 }
 const report=path.join(cwd,"verified.txt");
 for(let i=0;i<240;i++){
 signal.throwIfAborted();await wait(500);
 if(fs.existsSync(report)){
 const result=fs.readFileSync(report,"utf8").trim();
 if(result!=="PASS")throw Error("Check the output in "+cwd);
 return {message:({stack:job.single?"Box placed in Blender.":"Two cubes stacked and saved in Blender.",chess:"Word drawing saved with 32 shadowed pieces.",palindrome:"Passed four palindrome tests per language in the terminal."})[job.kind]+" "+cwd}
 }}
 throw Error("No completion report. Check the app and "+cwd);
}
module.exports={parse,run};
