"use strict";
const pilotPanel=document.getElementById("computer");
const $ = id => document.getElementById(id)|| (id==="computer"?pilotPanel:pilotPanel.querySelector("#"+CSS.escape(id)));
const demoPrompt = "In index.html, use the edit tool to replace exact text Make time for what matters. with Plan your day with clarity. and exact text Get started with Plan today. In styles.css replace exact text --accent:#477a67; with --accent:#376da3;. Do not invent old strings. Make these three exact edits, then run node --test page.test.cjs and git diff -- index.html styles.css. Report actual results. Do not edit tests.";
let data = null;
let selectedProject = localStorage.getItem("workspace-project");
let selectedChat = localStorage.getItem("workspace-chat");
let selectedTab = "conversation";
let selectedMode = "code";
let desktopTarget = null;
let browserTarget = null;
let selectedModel = localStorage.getItem("workspace-model") || "qwen3:8b";
let installedModels = [];
let pendingAttachments = [];
let previewKey = "";
let renderKey = "";
let busy = false;
let health = false;
let notice = "";
function html(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" })[char]);
}
function messageHTML(value) {
  const escaped = html(value);
  return escaped.split(/(\x60{3}[\s\S]*?\x60{3})/g).map(part => {
    if (part.startsWith("\x60\x60\x60")) {
      const code = part.replace(/^\x60{3}[^\n]*\n?/, "").replace(/\x60{3}$/, "");
      return '<pre class="message-code">' + code.trimEnd() + '</pre>';
    }
    return part.replace(/\x60([^\x60\n]+)\x60/g, '<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  }).join("");
}
function project() { return data?.projects.find(item => item.id === selectedProject); }
function chat() { return data?.chats.find(item => item.id === selectedChat); }
function latest() { return chat()?.runs.at(-1); }
function latestCode() { return chat()?.runs.filter(run => !run.mode || run.mode === "code").at(-1); }
function generalChat() { return project()?.kind === "chat"; }
async function request(url, body) {
  const response = await fetch(url, body === undefined ? {} : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "Request failed");
  return result;
}
function select(projectId, chatId) {
  recording?.finish(true);
  selectedProject = projectId;
  selectedChat = chatId || null;
  selectedMode = "code";
  desktopTarget = null;
  browserTarget = null;
  pendingAttachments = []; renderAttachments();
  selectedTab = "conversation";
  localStorage.setItem("workspace-project", selectedProject || "");
  localStorage.setItem("workspace-chat", selectedChat || "");
  renderKey = "";
  render();
}
function normalizeSelection() {
  if (!project()) selectedProject = data.projects[0]?.id || null;
  if (!chat() || chat().projectId !== selectedProject) {
    selectedChat = data.chats.find(item => item.projectId === selectedProject)?.id || null;
  }
  localStorage.setItem("workspace-project", selectedProject || "");
  localStorage.setItem("workspace-chat", selectedChat || "");
}
function timeLabel(value) {
  const date = new Date(value);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
const expanded = new Set(JSON.parse(localStorage.getItem("ally-folders") || "[]"));
const locationArgs = new URLSearchParams(location.search);
if (locationArgs.has("project")) {
  selectedProject = locationArgs.get("project");
  selectedChat = locationArgs.get("chat");
  expanded.add(selectedProject);
  history.replaceState(null,"","/");
}

function row(item,nested=false) {
  const folder = !item.projectId;
  const key = folder ? "project" : "chat";
  const active = item.id === (folder ? selectedProject : selectedChat);
  const label = html(folder ? item.name : item.title);
  return '<div draggable="true" class="entry '+(active?'current ':'')+(nested?'nested':'')+'"><button title="'+label+'" data-'+key+'="'+html(item.id)+'" '+(folder?'aria-expanded="'+expanded.has(item.id)+'"':'')+'>'+(folder?icon(expanded.has(item.id)?"open":"folder"):"")+'<span>'+label+'</span></button><button class="more" aria-label="Options for '+label+'" data-kind="'+key+'" data-id="'+html(item.id)+'">•••</button></div>';
}
function renderSidebar() {
  $("pin-chat").textContent = chat()?.pinned ? "Unpin" : "Pin";
  $("pin-chat").disabled = !chat();
  $("share-chat").disabled = !chat()?.runs.length;
  const name = localStorage.getItem("ally-name") || "My profile";
  $("profile-btn").innerHTML = '<span class="initial">'+html(name[0].toUpperCase())+'</span>'+html(name)+'<small>Usage</small>';
  const q = $("search").value.trim().toLowerCase();
  const matches = text => text.toLowerCase().includes(q);
  const chats = data.chats.slice().sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||Date.parse(b.runs.at(-1)?.startedAt || b.createdAt)-Date.parse(a.runs.at(-1)?.startedAt || a.createdAt));
  const projects = data.projects.filter(p=>p.kind!=="chat");
  for(const [kind,rows] of [["project",projects],["chat",chats]]){
    const order=JSON.parse(localStorage.getItem("order-"+kind)||"[]");
    const ranks=new Map(order.map((key,i)=>[key,i]));
    rows.sort((x,y)=>(ranks.get(x.id)??-1)-(ranks.get(y.id)??-1));
  }
  function group(p) {
    const children = chats.filter(c=>c.projectId===p.id && matches(c.title));
    if (!matches(p.name) && !children.length) return "";
    return row(p)+((expanded.has(p.id)||q)?children.map(c=>row(c,true)).join("")+'<button class="inside-new" data-new="'+html(p.id)+'">＋ New chat</button>':"");
  }
  const pinned = projects.filter(p=>p.pinned).map(group).join("")+chats.filter(c=>c.pinned && matches(c.title)).map(c=>row(c)).join("");
  $("pins").innerHTML = pinned ? '<div class="group-title">Pinned</div>'+pinned : "";
  $("projects").innerHTML = projects.filter(p=>!p.pinned).map(group).join("");
  $("chats").innerHTML = chats.filter(c=>!c.pinned && matches(c.title)).map(c=>row(c)).join("");
  if (sourceProject && sourceProject!==selectedProject) {
    showFiles(false); $("editor").append($("edit-form")); $("choose").hidden=false; sourceProject=null;
  }
  $("new-chat").disabled=!selectedProject;
  $("general-chat").classList.toggle("selected",generalChat());
}
function statusName(run) {
  if (run.status === "running") return "Running locally";
  if (run.status === "complete") return "Completed";
  if (run.status === "interrupted") return "Interrupted";
  return "Needs attention";
}
function activityView(run) {
  const entries = run.activity.map(entry => '<div class="activity-line"><strong>' + html(entry.label) + '</strong>' + (entry.detail ? '<br>' + html(entry.detail) : "") + '</div>').join("");
  return '<details class="activity-card"><summary class="activity-header"><span>› Activity</span><span class="run-state ' + (run.status === "running" ? "running" : run.status === "complete" ? "" : "error") + '">' + statusName(run) + '</span></summary><div class="activity-log">' + (entries || "Preparing local run…") + '</div></details>';
}
function resultView(run) {
  if (run.status === "running") return "";
  if (run.mode === "chat") return "";
  if (run.mode && run.mode !== "code") return '<div class="result-strip"><button class="result-chip ' + (run.status === "complete" ? "pass" : "fail") + '" data-open-tab="tools">' + (run.mode === "browser" ? "Browser MCP" : "Agent Desktop") + ' results →</button></div>';
  const fileCount = run.changedFiles.length;
  const tests = run.testExit === null ? "No test configured" : run.testExit === 0 ? "Tests passed" : "Tests failed";
  return '<div class="result-strip"><button class="result-chip" data-open-tab="changes">' + fileCount + ' ' + (fileCount === 1 ? "file" : "files") + ' changed →</button><button class="result-chip ' + (run.testExit === 0 ? "pass" : "fail") + '" data-open-tab="tests">' + (run.testExit === 0 ? "✓ " : "") + tests + ' →</button></div>';
}
function questionView(run) {
  if (!run.question) return "";
  const options = run.question.options.map(option => '<button type="button" class="question-option" data-answer="' + html(option) + '">' + html(option) + '</button>').join("");
  return '<section class="question-card"><strong>' + (run.question.kind === "permission" ? "Permission requested · " : "") + html(run.question.question) + '</strong><div class="question-options">' + options + '</div><div class="custom-answer"><input type="text" placeholder="Your own answer" aria-label="Your own answer"><button type="button" class="question-option" data-custom-answer="true">Use answer</button></div></section>';
}
function attachmentView(run) {
  if (!run.attachments?.length) return "";
  return '<div class="message-attachments">' + run.attachments.map(item => '<span>▤ ' + html(item.name) + '</span>').join("") + '</div>';
}
function tokenView(run) {
  if (!run.tokens) return "";
  return '<span class="message-tokens">' + run.tokens.input.toLocaleString() + ' in · ' + run.tokens.output.toLocaleString() + ' out · ' + run.tokens.total.toLocaleString() + ' tokens</span>';
}
function conversationView(current) {
  if (generalChat() && !current?.runs.length) return '<div class="empty-state"><span class="agent-icon">✳</span><h2>What’s on your mind?</h2><p>Talk directly to your local model, work through ideas, or attach a document to discuss.</p></div>';
  if (!current?.runs.length) return '<div class="empty-state"><span class="agent-icon">✳</span><h2>What should we build?</h2><p>Ask Ally to update the page, inspect its code or run the local tests.</p><button class="starter" id="use-demo-prompt"><span class="starter-icon">⌘</span><span><strong>Try a page update</strong><small>Change the headline, button and accent, then run the tests.</small></span><span class="starter-arrow">↗</span></button></div>';
  return current.runs.map(run => {
    const assistant = run.builder && run.status === "running" ? '<p class="assistant-text">Writing index.html · ' + run.assistant.length.toLocaleString() + ' characters…</p>' : run.assistant ? '<div class="assistant-text">' + messageHTML(run.question ? run.assistant.replace(/\x60{3}(?:workspace-question|json)[\s\S]*?\x60{3}/gi, "") : run.assistant) + '</div>' :
      run.status === "running" ? '<p class="assistant-text subtle">Working through the request…</p>' : '<p class="assistant-text">The local run has ended. See agent activity below.</p>';
    return '<article class="turn"><div class="user-message">' + html(run.prompt) + attachmentView(run) +
      '</div><div class="assistant-message"><span class="avatar" aria-hidden="true">✳</span><div class="assistant-body"><div class="assistant-head">' +
      (run.mode === "chat" ? "Local assistant" : run.copy ? "Site builder" : run.portfolio ? "Portfolio studio" : run.builder ? "Page builder" : "OpenCode") + ' <span class="subtle">' + html(run.model || "qwen3:8b") + (run.effort != null ? " · " + ["Light","Balanced","Deep"][run.effort] : "") + '</span></div>' +
      activityView(run) + (run.error ? '<p class="assistant-text error">' + html(run.error) + '</p>' : "") +
      assistant + questionView(run) + tokenView(run) + resultView(run) + '</div></div></article>';
  }).join("");
}
function diffView(run) {
  if (!run) return '<p class="empty-tab">Run a coding task to see file changes here.</p>';
  if (!run.diff.trim()) return '<p class="empty-tab">' + (run.status === "running" ? "OpenCode is still working. The verified diff will appear when it finishes." : "No tracked page changes were found.") + '</p>';
  const blocks = run.diff.split(/(?=^diff --git )/m).filter(block => block.startsWith("diff --git "));
  return '<h2 class="section-heading">Changes in ' + run.changedFiles.length + ' ' + (run.changedFiles.length === 1 ? "file" : "files") + '</h2>' + blocks.map(block => {
    const filename = block.match(/^diff --git a\/(.+?) b\//)?.[1] || "Git diff";
    const lines = block.split("\n");
    const added = lines.filter(line => line.startsWith("+") && !line.startsWith("+++")).length;
    const removed = lines.filter(line => line.startsWith("-") && !line.startsWith("---")).length;
    const code = lines.map(line => {
      let kind = "";
      if (line.startsWith("+") && !line.startsWith("+++")) kind = "add";
      else if (line.startsWith("-") && !line.startsWith("---")) kind = "remove";
      else if (line.startsWith("@@")) kind = "hunk";
      else if (/^(diff --git|index|---|\+\+\+)/.test(line)) kind = "meta";
      return '<span class="diff-line ' + kind + '">' + html(line || " ") + '</span>';
    }).join("");
    return '<div class="diff-card"><header class="diff-header"><strong>' + html(filename) + '</strong><span class="diff-count">+' + added + ' −' + removed + '</span></header><pre class="diff-code">' + code + '</pre></div>';
  }).join("");
}
function testsView(run) {
  if (!run) return '<p class="empty-tab">The local test output will appear after a coding task.</p>';
  if (run.testExit === null) return '<p class="empty-tab">' + (run.status === "running" ? "Waiting for the independent test run." : "No local test was configured for this repository.") + '</p>';
  return '<section class="test-card"><header class="test-header"><strong>' + html(run.testCommand || "node --test page.test.cjs") + '</strong><span class="test-state ' + (run.testExit === 0 ? "" : "fail") + '">' + (run.testExit === 0 ? "● Passed" : "● Failed") + '</span></header><pre class="test-output">' + html(run.testOutput) + '</pre></section>';
}
function previewAddress(current) {
  if (!current || current.kind === "chat") return "";
  if (current.previewUrl) return current.previewUrl;
  if (current.kind === "repository" && !current.preview) return "";
  const entry = current.kind === "repository" ? current.preview : "";
  return data.previewOrigin + "/preview/" + current.id + "/" + (entry ? entry.split("/").map(encodeURIComponent).join("/") : "");
}
function toolView(current) {
  const verified = chat()?.runs.filter(run => run.mode === "browser" || run.mode === "desktop") || [];
  const defaultUrl = previewAddress(current);
  return '<h2 class="section-heading">Local tools</h2>' +
    '<section class="tool-card"><div class="tool-title"><span class="tool-symbol">◎</span><div><strong>Playwright MCP</strong><small>Independent, isolated browser</small></div><span class="tool-badge">ISOLATED</span></div><p>Navigate, click, type, and inspect the page. Use the local project preview, or explicitly approve an external origin.</p><label for="browser-url">Browser URL</label><input id="browser-url" value="' + html(browserTarget?.url || defaultUrl) + '" placeholder="https://example.test"><label class="check-label"><input id="browser-approved" type="checkbox" ' + (browserTarget?.approved ? "checked" : "") + '> Approve this external origin if it is outside the local preview.</label><details class="login-options"><summary>One-time approved sign-in (optional)</summary><label for="browser-username">Username</label><input id="browser-username" autocomplete="off"><label for="browser-password">Password</label><input id="browser-password" type="password" autocomplete="new-password"><label class="check-label"><input id="browser-login-approved" type="checkbox"> I approve using these credentials only in this isolated browser run.</label><p>Credential values are supplied through Playwright placeholders and cleared after the run.</p></details><button class="tool-action" id="prepare-browser">Prepare browser task</button></section>' +
    '<section class="tool-card"><div class="tool-title"><span class="tool-symbol">⌖</span><div><strong>Agent Desktop</strong><small>One explicitly approved Windows action</small></div><span class="tool-badge">SCOPED</span></div><label for="desktop-app">Application executable name</label><input id="desktop-app" placeholder="powershell.exe" value="' + html(desktopTarget?.app || "") + '"><label for="desktop-title">Exact window title</label><input id="desktop-title" placeholder="Local test app" value="' + html(desktopTarget?.title || "") + '"><label for="desktop-operation">Operation</label><select id="desktop-operation" class="tool-select"><option value="click">Physical click</option><option value="type">Type into a field</option></select><label for="desktop-button">Exact button name (click)</label><input id="desktop-button" placeholder="Confirm local action" value="' + html(desktopTarget?.button || "") + '"><label for="desktop-field">Exact accessible field name (type)</label><input id="desktop-field" placeholder="Message"><label for="desktop-text">Approved non-secret text (type)</label><input id="desktop-text" placeholder="Sample text"><label class="check-label"><input id="desktop-approved" type="checkbox"> I approve one action in this exact window.</label><button class="tool-action" id="prepare-desktop">Prepare desktop task</button></section>' +
    '<h2 class="section-heading">Tool activity</h2>' + (verified.length ? verified.slice().reverse().map(run => '<section class="tool-card"><div class="tool-title"><strong>' + (run.mode === "browser" ? "Playwright MCP" : "Agent Desktop") + '</strong><span class="tool-badge">' + html(statusName(run)) + '</span></div>' + (run.toolEvents || []).map(event => '<div class="tool-event"><strong>' + html(event.name) + ' · ' + html(event.status) + '</strong><pre>' + html(event.output) + '</pre></div>').join("") + '</section>').join("") : '<p class="empty-tab">Run a browser or desktop task to see actual tool output here.</p>');
}
function renderPreview(force = false) {
  const current = project();
  const nextKey = current ? current.id + ":" + current.revision + ":" + (current.previewUrl || current.preview || "") : "";
  if (nextKey === previewKey && !force) return;
  previewKey = nextKey;
  const frame = $("preview-frame");
  if (!previewAddress(current)) {
    frame.removeAttribute("src");
    $("no-preview").hidden = false;
    $("no-preview").textContent = generalChat() ? "Private general chat. Attach files to discuss their contents." : "No static preview is configured.";
    $("preview-status").textContent = "Idle";
    $("preview-address").textContent = "Local workspace";
    return;
  }
  $("no-preview").hidden = true;
  const address = previewAddress(current);
  $("preview-address").textContent = address.replace("http://", "");
  $("preview-status").textContent = "Loading";
  const target = new URL(address);
  target.searchParams.set("revision", current.revision);
  target.searchParams.set("reload", Date.now());
  frame.src = target.href;
}
function renderContext() {
  const panel = $("context-panel");
  if (!generalChat()) { panel.hidden = true; return; }
  panel.hidden = false;
  const model = installedModels.find(item => item.name === selectedModel);
  const turns = chat()?.runs || [];
  const tokens = turns.reduce((sum, run) => sum + (run.tokens?.total || 0), 0);
  const documents = [...new Map([...turns.flatMap(run => run.attachments || []), ...pendingAttachments].map(item => [item.id, item])).values()];
  panel.innerHTML = '<h2>Local context</h2><div class="context-card"><span>Model</span><strong>' + html(selectedModel) + '</strong><small>' + html(model ? model.parameterSize + " · " + model.quantization + " · " + (model.size / 1e9).toFixed(1) + " GB" : "") + '</small></div><div class="context-card"><span>Chat usage</span><strong>' + tokens.toLocaleString() + ' tokens</strong><small>Actual model-reported input and output</small></div><h3>Documents</h3>' + (documents.length ? documents.map(item => '<div class="context-document"><span>▤</span><div><strong>' + html(item.name) + '</strong><small>' + item.characters.toLocaleString() + ' extracted characters' + (item.truncated ? " · excerpt" : "") + '</small></div></div>').join("") : '<p>Add files to a message to provide local reference context.</p>');
}
function render() {
  if (!data) return;
  normalizeSelection();
  const current = chat();
  const currentProject = project();
  if (currentProject?.kind === "chat") selectedMode = "chat";
  const run = latest();
  const codeRun = latestCode();
  const key = JSON.stringify([selectedProject, selectedChat, selectedTab, selectedMode, data.projects, data.chats, data.activeRun]);
  if (key !== renderKey) {
    renderKey = key;
    const content = $("content");
    const wasNearBottom = content.scrollHeight - content.scrollTop - content.clientHeight < 90;
    renderSidebar();
    $("chat-title").textContent = current?.title || "New chat";
    $("project-name").textContent = currentProject?.name || "Select a project";
    $("change-count").textContent = codeRun?.changedFiles.length || 0;
    $("test-indicator").textContent = codeRun?.testExit === 0 ? "✓" : codeRun?.testExit !== null && codeRun?.testExit !== undefined ? "!" : "";
    $("tool-indicator").textContent = run?.mode && run.mode !== "code" && run.status === "complete" ? "✓" : "";
    for (const tab of document.querySelectorAll(".tab")) {
      const active = tab.dataset.tab === selectedTab;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", active);
    }
    content.innerHTML = selectedTab === "changes" ? diffView(codeRun) : selectedTab === "tests" ? testsView(codeRun) : selectedTab === "tools" ? toolView(currentProject) : conversationView(current);
    if (selectedTab === "conversation" && (wasNearBottom || !content.scrollTop)) content.scrollTop = content.scrollHeight;
    else if (selectedTab !== "conversation") content.scrollTop = 0;
    renderPreview();
  }
  updatePicker();
  const running = Boolean(data.activeRun);
  $("run-mode").querySelector("[value=site]").hidden = currentProject?.kind !== "generated" || !!currentProject.revision;
  $("run-mode").querySelector("[value=portfolio]").hidden = currentProject?.kind !== "generated" || !!currentProject.revision;
  if (["site","portfolio"].includes(selectedMode) && currentProject?.revision) selectedMode = "code";
  $("run-mode").value = selectedMode;
  $("run-mode").disabled = running || generalChat();
  $("improve").disabled=running||busy||!!recording||!$("prompt").value.trim();
  $("effort").disabled = running;
  $("model-select").disabled = running;
  $("attach-file").disabled = running || busy;
  $("token-summary").textContent = run?.tokens ? run.tokens.total.toLocaleString() + " tokens" : "Tokens —";
  $("send").disabled = !!recording || busy || running || !health || !current || !$("prompt").value.trim();
  $("stop").hidden = !running;
  $("stop").disabled = !running || busy;
  $("composer-status").textContent = notice || (running ? "Working locally…" : !health ? "Ollama unavailable" : "");
  $("status-dot").classList.toggle("offline", !health);
  $("model-status").textContent = health ? "Local model connected" : "Local model unavailable";
  renderContext();
}
async function refreshData() {
  try { data = await request("/api/state");
    data.projects = data.projects.filter(p=>!p.trashed);
    data.chats = data.chats.filter(c=>!c.trashed && data.projects.some(p=>p.id===c.projectId));
    render();
    if(locationArgs.has("file") && !sourceProject && project()?.id===locationArgs.get("project")){ await $("edit-source").onclick();locationArgs.delete("file"); } }
  catch (error) { notice = error.message; render(); }
}
async function refreshHealth() {
  try {
    const response = await request("/api/models");
    installedModels = response.models;
    if (!installedModels.some(model => model.name === selectedModel)) selectedModel = response.defaultModel;
    health = installedModels.some(model => model.name === selectedModel);
    const select = $("model-select");
    const currentNames = Array.from(select.options).map(option => option.value);
    if (JSON.stringify(currentNames) !== JSON.stringify(installedModels.map(model => model.name))) {
      select.innerHTML = installedModels.map(model => '<option value="' + html(model.name) + '">' + html(model.name) + (model.name==='qwen3:8b'?' · Coding':model.name==='qwen3.5:4b'?' · Fast':'') + '</option>').join("");
    }
    select.value = selectedModel;
  } catch { health = false; }
  render();
}
async function sendMessage(event) {
  event.preventDefault();
  const prompt = $("prompt").value.trim();
  if (recording || !prompt || !chat() || busy || data.activeRun) return;
  const link=prompt.match(/https:\/\/[^\s<>"']+/i)?.[0].replace(/[.,!?)]*$/,"");
  if(link && !pendingAttachments.length && /\b(clone|copy|recreate|replicate)\b/i.test(prompt) && ["chat","code","site","portfolio"].includes(selectedMode)){
    $("copy-address").textContent=link;$("copy-dialog").showModal();return;
  }
  busy = true;
  notice = "";
  render();
  try {
    await request("/api/run", { chatId: selectedChat, effort: Number($("effort").value), prompt, mode:routeFor(prompt), target: selectedMode === "desktop" ? desktopTarget : selectedMode === "browser" ? browserTarget : null, model:$("composer-model").value==="auto"?automatic(routeFor(prompt)):selectedModel, attachments: pendingAttachments.map(item => item.id) });
    pendingAttachments = []; renderAttachments();
    $("prompt").value = "";fitPrompt();
    selectedTab = "conversation";
    await refreshData();
  } catch (error) { notice = error.message; }
  finally { busy = false; render(); }
}
const paths = {
  pilot:"M12 2a10 10 0 1 0 .1 0 M8 16l2-6 6-2-2 6z",
  folder:"M3 6h6l2 2h10v11H3z M3 6V4h6l2 2",
  open:"M3 18V5h6l2 2h9v3 M3 19l3-8h16l-3 8z",
  panel:"M3 4h18v16H3z M9 4v16",
  pen:"M13 5H5v14h14v-8 M10 14l1-4 8-8 3 3-8 8z",
  chat:"M5 17a9 8 0 1 1 4 2l-6 2z",
  mic:"M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0z M5 11a7 7 0 0 0 14 0 M12 18v4",
  wand:"M3 19l12-12 3 3L6 22z M12 10l3 3 M6 2v6 M3 5h6 M19 14v6 M16 17h6",
  trash:"M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7",
  attach:"M12 5v14 M5 12h14",send:"M12 20V4 M5 11l7-7 7 7"
};
function icon(key){return '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[key]+'"/></svg>';}
for(const [id,key] of Object.entries({"computer-btn":"pilot","start-chat":"pen","general-chat":"chat","open-repo":"open"})) $(id).insertAdjacentHTML("afterbegin",icon(key));
for(const [id,key,title] of [["sidebar-toggle","panel","Toggle sidebar"],["improve","wand","Improve prompt"],["voice","mic","Dictate"],["attach-file","attach","Attach files"],["send","send","Send"]]){
  $(id).innerHTML=icon(key);$(id).title=title;$(id).setAttribute("aria-label",title);
}
function collapse(value) {
  document.body.classList.toggle("compact",value);
  $("sidebar-toggle").setAttribute("aria-expanded",String(!value));
  localStorage.setItem("ally-compact",String(value));
}
collapse(localStorage.getItem("ally-compact")==="true");
$("sidebar-toggle").onclick=()=>collapse(!document.body.classList.contains("compact"));
function remember(){localStorage.setItem("ally-folders",JSON.stringify([...expanded]));}
const menu=$("row-menu");
function dismissMenu(){if(menu.matches(":popover-open"))menu.hidePopover()}
document.addEventListener("pointerdown",e=>{if(!menu.contains(e.target))dismissMenu()},true);
document.addEventListener("keydown",e=>{if(e.key==="Escape")dismissMenu()});
window.addEventListener("blur",dismissMenu);
window.addEventListener("resize",dismissMenu);
$("library").addEventListener("scroll",dismissMenu,true);
let target,kind,action;
$("library").onclick=e=>{
  const btn=e.target.closest("button"); if(!btn)return;
  const d=btn.dataset;
  if(d.kind){
    kind=d.kind;
    target=(kind==="project"?data.projects:data.chats).find(i=>i.id===d.id);
    menu.innerHTML=[["pin",target.pinned?"Unpin":"Pin"],["rename","Rename"],["share","Share"],["window","Open in new window"],["delete","Delete"]].map(([key,label])=>'<button data-command="'+key+'">'+label+'</button>').join("");
    const pos=btn.getBoundingClientRect();
    menu.showPopover();
    menu.style.left=Math.max(8,Math.min(pos.right-20,innerWidth-menu.offsetWidth-8))+"px";
    menu.style.top=Math.max(8,Math.min(pos.bottom,innerHeight-menu.offsetHeight-8))+"px";
    return;
  }
  if(d.new){expanded.add(d.new);remember();select(d.new);$("new-chat").click();return;}
  const key=d.project||d.chat;
  if(d.project){
    if(expanded.has(d.project)) expanded.delete(d.project); else expanded.add(d.project);
    remember();select(d.project);
  } else if(d.chat){ const item=data.chats.find(c=>c.id===d.chat);$("search").value="";select(item.projectId,item.id); }
};
function shareItems(items,title) {
  $("share").querySelector("h2").textContent="Share "+title;
  $("export-text").value=items.map(c=>"# "+c.title+"\n\n"+c.runs.map(r=>"You:\n"+r.prompt+"\n\nCode Ally:\n"+r.assistant).join("\n\n---\n\n")).join("\n\n");
  $("system-share").hidden=!navigator.share;$("copy-chat").textContent="Copy";$("share").showModal();
}
menu.onclick=async e=>{
  action=e.target.dataset.command;if(!action)return;
  menu.hidePopover();
  const folder=kind==="project", label=folder?target.name:target.title;
  if(action==="pin")return pinItem(kind,target);
  if(action==="window"){
    const query=new URLSearchParams({project:folder?target.id:target.projectId});
    if(!folder)query.set("chat",target.id);
    window.open("/?"+query,"_blank","popup,noopener,width=1360,height=860");return;
  }
  if(action==="share")return shareItems(folder?data.chats.filter(c=>c.projectId===target.id):[target],folder?"project chats":"conversation");
  const remove=action==="delete";
  $("manage-title").textContent=remove?"Delete from Code Ally?":"Rename "+kind;
  $("manage-hint").textContent=remove?label+" will disappear from the library. Files stay on disk.":"Changes the display name in Code Ally.";
  $("rename-input").hidden=remove;$("rename-input").value=label;
  $("manage-save").textContent=remove?"Delete":"Save";
  $("manage").showModal();if(!remove)$("rename-input").select();
};
$("manage-cancel").onclick=()=>$("manage").close();
$("rename-input").onkeydown=e=>{if(e.key==="Enter")$("manage-save").click();};
$("manage-save").onclick=async()=>{
  try {
    await request("/api/library",{kind,id:target.id,action,name:$("rename-input").value});
    $("manage").close();await refreshData();
  } catch(e){$("manage-hint").textContent=e.message;}
};
$("improve").onclick=()=>rewriteDraft(true);
$("compact-draft").onclick=()=>{$("draft").close();rewriteDraft(false)};
async function rewriteDraft(structured){
  const prompt=$("prompt").value.trim(); if(!prompt || busy || recording || data.activeRun)return;
  busy=true;notice="Improving locally…";render();
  const current=selectedChat;
  try {
    const {draft}=await request("/api/improve",{prompt,structured,model:$("composer-model").value==="auto"?automatic(routeFor(prompt)):selectedModel});
    notice="";if(current!==selectedChat)return;
    $("draft-length").textContent=draft===prompt?"Kept the original. No reliable rewrite found.":prompt.length+" → "+draft.length+" characters · Review before using";$("suggestion").value=draft;$("draft").showModal();
  } catch(e){notice=e.message;}
  finally{busy=false;await refreshData();}
};
$("discard").onclick=()=>$("draft").close();
$("accept").onclick=()=>{$("prompt").value=$("suggestion").value.slice(0,6000);$("draft").close();fitPrompt();$("prompt").focus();render();};
$("new-chat").addEventListener("click", async () => {
  try {
    const created = await request("/api/chats", { projectId: selectedProject });
    selectedChat = created.id;
    selectedTab = "conversation";
    await refreshData();
    $("prompt").focus();
  } catch (error) { notice = error.message; render(); }
});
$("new-project").addEventListener("click", () => {
  $("project-input").value = "";
  $("project-dialog").showModal();
  $("project-input").focus();
});
$("project-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (event.submitter?.value === "cancel") { $("project-dialog").close(); return; }
  const name = $("project-input").value.trim();
  if (!name) return;
  try {
    const created = await request("/api/projects", { name });
    selectedProject = created.project.id;
    selectedChat = created.chat.id;
    selectedTab = "conversation";
    $("project-dialog").close();
    await refreshData();
  } catch (error) { notice = error.message; $("project-dialog").close(); render(); }
});
document.querySelector(".tabs").addEventListener("click", event => {
  const tab = event.target.closest("[data-tab]");
  if (tab) { selectedTab = tab.dataset.tab; render(); }
});
$("content").addEventListener("click", event => {
  const answer = event.target.closest("[data-answer]");
  const customAnswer = event.target.closest("[data-custom-answer]");
  if (answer || customAnswer) {
    const value = answer ? answer.dataset.answer : customAnswer.parentElement.querySelector("input").value.trim();
    if (value === "Review repository scope" && project()?.kind === "repository") {
      const current = project();
      $("repo-form").reset(); $("repo-error").hidden = true;
      $("repo-path").value = current.root; $("repo-editable").value = current.editable.join(", ");
      $("repo-read-only").value = (current.readOnly || []).join(", "); $("repo-test").value = current.testFile || "";
      $("repo-test-type").value = current.testType || "node"; $("repo-preview").value = current.preview || "";
      $("repo-preview-url").value = current.previewUrl || ""; $("repo-dialog").showModal();
    } else if (value) { $("prompt").value = value; $("prompt").focus(); render(); }
  }
  if (event.target.closest("#prepare-browser")) {
    const url = $("browser-url").value.trim();
    const approved = $("browser-approved").checked;
    try {
      const parsed = new URL(url);
      if (!["http:", "https:"].includes(parsed.protocol) || (parsed.origin !== data.previewOrigin && !approved)) throw Error("Approve the external origin first.");
      browserTarget = { url, approved };
      const username = $("browser-username").value;
      const password = $("browser-password").value;
      if (username || password) {
        if (!$("browser-login-approved").checked || !username || !password) throw Error("Approve the one-time sign-in and enter both fields.");
        browserTarget.login = { username, password, approved: true };
      }
    } catch (error) { notice = error.message; render(); return; }
    selectedMode = "browser";
    selectedTab = "conversation";
    $("prompt").value = browserTarget.login ? "Using Playwright MCP in the approved isolated browser, navigate to " + url + ". Inspect the sign-in form. Use WORKSPACE_USERNAME and WORKSPACE_PASSWORD as the exact credential placeholders in browser_type calls. Do not ask for or reveal their values. Submit only after the approved form is identified, then verify the result. Use one tool at a time." : "Use Playwright MCP one tool at a time. First navigate to " + url + ". Wait for the result. Then use browser_snapshot and report what is visible. Do not use other origins or tools.";
    $("prompt").focus();
    render();
  }
  if (event.target.closest("#prepare-desktop")) {
    const operation = $("desktop-operation").value;
    desktopTarget = { app: $("desktop-app").value.trim(), title: $("desktop-title").value.trim(), operation, button: $("desktop-button").value.trim(), field: $("desktop-field").value.trim(), text: $("desktop-text").value, approved: $("desktop-approved").checked };
    const controlApproved = operation === "click" ? desktopTarget.button : desktopTarget.field && desktopTarget.text;
    if (!desktopTarget.approved || !desktopTarget.app || !desktopTarget.title || !controlApproved) { notice = "Approve the exact app, window, and action before using desktop control."; render(); return; }
    selectedMode = "desktop";
    selectedTab = "conversation";
    $("prompt").value = "Use Vercel Agent Desktop through the approved wrapper. First call the shell tool exactly once with node " + data.desktopScript + " snapshot. Wait. Next call only node " + data.desktopScript + " " + operation + ". Wait. Finally call only node " + data.desktopScript + " verify and report the actual visible text. Do not interact with any other app or run commands in parallel.";
    $("prompt").focus();
    render();
  }
  if (event.target.closest("#use-demo-prompt")) {
    $("prompt").value = demoPrompt;
    $("prompt").focus();
    render();
  }
  const tab = event.target.closest("[data-open-tab]");
  if (tab) { selectedTab = tab.dataset.openTab; render(); }
});
function renderAttachments() {
  $("pending-attachments").innerHTML = pendingAttachments.map(item => '<span class="attachment-chip">▤ ' + html(item.name) + (item.truncated ? " · excerpt" : "") + '<button type="button" data-remove-attachment="' + html(item.id) + '" aria-label="Remove attachment">×</button></span>').join("");
}
function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
$("attach-file").addEventListener("click", () => $("attachment-input").click());
$("attachment-input").addEventListener("change", async event => {
  busy = true;
  notice = "Reading selected files locally…";
  render();
  try {
    for (const file of [...event.target.files].slice(0, 5 - pendingAttachments.length)) {
      if (file.size > 5 * 1024 * 1024) throw Error("Attachments must be 5 MB or smaller.");
      const uploaded = await request("/api/attachments", { name: file.name, data: await readFile(file) });
      pendingAttachments.push(uploaded);
      renderAttachments();
    }
    notice = "";
  } catch (error) { notice = error.message; }
  finally { busy = false; event.target.value = ""; render(); }
});
$("pending-attachments").addEventListener("click", event => {
  const button = event.target.closest("[data-remove-attachment]");
  if (button) { pendingAttachments = pendingAttachments.filter(item => item.id !== button.dataset.removeAttachment); renderAttachments(); }
});
$("general-chat").addEventListener("click", () => {
  select("general-chat");
  selectedMode = "chat";
  render();
});
$("model-select").addEventListener("change", () => {
  localStorage.setItem("ally-auto","off");
  selectedModel = $("model-select").value;
  localStorage.setItem("workspace-model", selectedModel);
  warmSelected();
  health = installedModels.some(model => model.name === selectedModel);
  render();
});
$("open-repo").addEventListener("click", () => {
  $("repo-form").reset();
  $("repo-error").hidden = true;
  $("repo-dialog").showModal();
  $("repo-path").focus();
});
$("repo-cancel").addEventListener("click", () => $("repo-dialog").close());
$("repo-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (event.submitter?.value === "cancel") { $("repo-dialog").close(); return; }
  try {
    const opened = await request("/api/repositories", {
      path: $("repo-path").value, editable: $("repo-editable").value, readOnly: $("repo-read-only").value,
      testFile: $("repo-test").value, testType: $("repo-test-type").value, preview: $("repo-preview").value, previewUrl: $("repo-preview-url").value,
      approved: $("repo-approved").checked
    });
    selectedProject = opened.project.id;
    selectedChat = opened.chat.id;
    selectedMode = "code";
    selectedTab = "conversation";
    desktopTarget = null;
    $("repo-dialog").close();
    await refreshData();
  } catch (error) { $("repo-error").textContent = error.message; $("repo-error").hidden = false; }
});
$("run-mode").addEventListener("change", () => {
  selectedMode = $("run-mode").value;
  if (selectedMode === "desktop" && !desktopTarget?.approved) selectedTab = "tools";
  render();
});
$("refresh").addEventListener("click", () => renderPreview(true));
$("preview-frame").addEventListener("load", () => { $("preview-status").textContent = "Live"; });
$("composer").addEventListener("submit", sendMessage);
$("stop").addEventListener("click", async () => {
  try {
    await request("/api/stop", {});
    notice = "Stopping local run…";
  } catch (error) { notice = error.message; }
  render();
});
function fitPrompt(){const el=$("prompt");el.style.height="auto";el.style.height=Math.min(210,Math.max(54,el.scrollHeight))+"px";}
$("prompt").addEventListener("input",()=>{fitPrompt();render()});
$("prompt").addEventListener("keydown", event => {
  if (event.key !== "Enter" || event.isComposing || event.shiftKey) return;
  event.preventDefault();
  if (!event.repeat && !$("send").disabled) $("composer").requestSubmit();
});
refreshData();
refreshHealth();
setInterval(() => { if (data?.activeRun) refreshData(); }, 300);
setInterval(() => { if (!data?.activeRun) refreshData(); }, 1500);
setInterval(refreshHealth, 10000);









let sourceProject, originalText;
async function loadSource() { $("source-text").value=""; originalText=undefined;
  try {
    const result = await request("/api/editor", {projectId:sourceProject,file:$("source-file").value});
    originalText = result.text;
    $("source-text").value = originalText ?? "";
    $("edit-status").textContent = originalText === null ? "New file" : "";
  } catch (error) { $("edit-status").textContent = error.message; }
}
$("edit-source").onclick = async () => {
  try {
    if (sourceProject === selectedProject && $("edit-form").parentNode === $("dock")) return showFiles(true);
    sourceProject = selectedProject;
    const {files} = await request("/api/editor", {projectId:sourceProject});
    if (!files.length) throw Error("Approve editable files in Open Repository first.");
    showSources(files,locationArgs.get("file"));
    $("dock").append($("edit-form")); $("choose").hidden=true; showFiles(true);
    if ($("source-file").value) await loadSource();
  } catch (error) { notice = error.message; render(); }
};
$("source-file").onchange = loadSource;
$("close-editor").onclick = () => showFiles(false);
$("edit-form").onsubmit = async event => {
  event.preventDefault();
  try {
    const result = await request("/api/editor",{projectId:sourceProject,file:$("source-file").value,write:true,original:originalText,text:$("source-text").value});
    originalText = result.text;
    $("edit-status").textContent = "Saved locally";
    await refreshData();
  } catch (error) { $("edit-status").textContent = error.message; }
};

$("start-chat").onclick = () => $("new-chat").click();
async function pinItem(kind, item) {
  try {
    await request("/api/pin", { kind, id:item.id, pinned:!item.pinned });
    await refreshData();
  } catch(error) { notice=error.message; render(); }
}
$("pin-chat").onclick = () => pinItem("chat", chat());
$("profile-btn").onclick = () => {
  $("mic-devices").click();
  $("nickname").value = localStorage.getItem("ally-name") || "";
  const runs = [...data.chats.flatMap(c => c.runs), ...data.chats.flatMap(c=>c.runs.filter(r=>r.consults).map(r=>({model:r.model,tokens:r.consults}))), ...(data.rewrites||[])];
  const rows = new Map();
  for (const run of runs) {
    if (!run.tokens) continue;
    const name = run.model || "qwen3:8b";
    const row = rows.get(name) || {input:0,output:0};
    row.input += run.tokens.input;
    row.output += run.tokens.output;
    rows.set(name,row);
  }
  const total = [...rows.values()].reduce((n,row) => n + row.input + row.output,0);
  $("usage").innerHTML = '<h3>' + total.toLocaleString() + ' recorded tokens</h3>' +
    [...rows].map(([name,row]) => '<p><strong>'+html(name)+'</strong><br>'+row.input.toLocaleString()+' input · '+row.output.toLocaleString()+' output<i></i></p>').join("") +
    '<p>'+runs.filter(r=>!r.tokens).length+' turns without usage data excluded. Totals cover saved chats on this PC.</p>';
  const bars=[...$("usage").querySelectorAll("i")];
  [...rows.values()].forEach((row,i)=>{bars[i].style.width=Math.round(100*(row.input+row.output)/Math.max(1,total))+"%";});
  $("profile").showModal();
};
$("profile-done").onclick = () => {
  localStorage.setItem("ally-name",$("nickname").value.trim());
  $("profile").close();
  renderSidebar();
};
$("share-chat").onclick = () => {
  $("share").querySelector("h2").textContent="Share conversation";
  $("export-text").value = chat().runs.map(run => "You:\n"+run.prompt+"\n\nCode Ally:\n"+run.assistant).join("\n\n---\n\n");
  $("system-share").hidden = !navigator.share;
  $("copy-chat").textContent = "Copy";
  $("share").showModal();
};
$("share-close").onclick = () => $("share").close();
$("copy-chat").onclick = async () => {
  try { await navigator.clipboard.writeText($("export-text").value); $("copy-chat").textContent="Copied"; }
  catch { $("export-text").select(); $("copy-chat").textContent="Press Ctrl+C"; }
};
$("save-chat").onclick = () => {
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([$ ("export-text").value],{type:"text/markdown"}));
  link.download="Code-Ally-chat.md";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
};
$("system-share").onclick = async () => {
  try { await navigator.share({title:"Code Ally",text:$("export-text").value}); }
  catch(e) { if(e.name !== "AbortError") $("system-share").textContent="Use Copy instead"; }
};
function wav(samples) {
  const bytes=new ArrayBuffer(44+samples.length*2);
  const view=new DataView(bytes);
  function label(offset,text){for(let i=0;i<text.length;i++)view.setUint8(offset+i,text.charCodeAt(i));}
  label(0,"RIFF"); view.setUint32(4,bytes.byteLength-8,true); label(8,"WAVEfmt ");
  view.setUint32(16,16,true); view.setUint16(20,1,true); view.setUint16(22,1,true);
  view.setUint32(24,16000,true); view.setUint32(28,32000,true);
  view.setUint16(32,2,true); view.setUint16(34,16,true); label(36,"data");
  view.setUint32(40,samples.length*2,true);
  samples.forEach((sample,i)=>view.setInt16(44+2*i,Math.max(-1,Math.min(1,sample))*32767,true));
  let binary="";
  const array=new Uint8Array(bytes);
  for(let i=0;i<array.length;i+=8192) binary+=String.fromCharCode(...array.subarray(i,i+8192));
  return btoa(binary);
}
let recording = null, handsFree=false, nextTurn=0, playing=false, stopListening=false;
$("cancel-voice").onclick = () => recording?.finish(true);
$("voice").onclick = () => dictate(false);
async function dictate(pilot){
  if (recording) return recording.finish(false);
  if ((!pilot&&!chat()) || data?.activeRun) {notice="Choose an idle chat before dictating.";render();return;}
  const field = pilot?$("app-task"):$("prompt"), before = field.value, chatId = selectedChat;
  const session = {finish:()=>{session.stopped=true;release();notice="Stopped";reset()}, stopped:false};
  recording = session;
  if(pilot){clearTimeout(nextTurn);nextTurn=0;$("pilot-meter").hidden=false;session.pilot=true;if(!resuming)resetPlan();resuming=false;lockPilot(true);field.disabled=false;$("talk-pilot").disabled=false;$("talk-pilot").textContent="Stop mic";$("action-info").textContent="Listening…";session.pilot=true;}
  $("voice").disabled = true;
  field.readOnly = !pilot;
  notice = "Requesting microphone…";
  render();
  let noiseFloor=.0015,speechSamples=0,lastSpeech=0,stream, context, capture, source, timer, live, pending, energy = 0, last = 0;
  const audio = [], levels = Array(94).fill(0);
  const canvas = $("wave"), pen = canvas.getContext("2d");
  function release() {
    clearTimeout(timer); clearInterval(live);
    stream?.getTracks().forEach(t => t.stop());
    capture?.disconnect(); source?.disconnect();
    if (context && context.state !== "closed") context.close().catch(()=>{});
  }
  function reset() {
    if (recording !== session) return;
    recording = null;
    if(pilot){$("pilot-meter").hidden=true;lockPilot(false);$("talk-pilot").innerHTML=icon("mic");$("action-info").textContent=notice;}
    $("voice-strip").hidden = true;
    field.readOnly = false;
    $("voice").disabled = false;
    $("voice").innerHTML = icon("mic");
    render();
  }
  async function transcribe(partial) {
    if (pilot&&speechSamples<4000&&$("speech-plan").checked)return false;
    if (energy < .002 || audio.length < 6400) return false;
    const gain=Math.min(9,Math.max(1,.12/energy));
    const result = await request("/api/voice",{audio:wav(audio.map(x=>x*gain)),partial,pilot:!!pilot});
    if (recording !== session || selectedChat !== chatId || (partial && session.stopped) || !result.text) return false;
    session.review=result.review===true||!!session.limit;session.gotText=true;
    field.value = [before.trimEnd(),result.text].filter(Boolean).join(" ").slice(0,field.maxLength);
    field.style.height=Math.min(210,field.scrollHeight)+"px";field.scrollTop = field.scrollHeight;
    return true;
  }
  session.finish = async cancel => {
    if (recording !== session) return;
    if (cancel) {
      session.stopped = true; release(); field.value = before;
      notice = "Dictation cancelled."; reset(); return;
    }
    if (session.stopped) return;
    session.stopped = true;
    release();
    $("voice").disabled = true;
    $("voice").textContent = "Finishing…";
    if(pilot)$("pilot-status").textContent="Transcribing locally…";
    $("mic-state").textContent = "Whisper · final pass";
    try {
      await pending;
      if (recording !== session) return;
      const ok = await transcribe(false);
      if (recording !== session) return;
      if(ok&&pilot&&!session.review&&$("speech-plan").checked&&pilotPanel.open){const epoch=pilotEpoch;setTimeout(()=>{if(epoch===pilotEpoch&&pilotPanel.open&&!working&&!recording)voiceRun(true)},0)}
      if(session.review&&widgetSession){widgetSession.expand=true;handsFree=false;widgetSession.draft=field.value;}
      notice = session.review?"Second voice pass · check the transcript and confirm before running.":ok ? "Review before sending." : "No clear speech. Check your input device.";
      if(!pilot)field.focus();
    } catch(e){ if(recording === session) notice = e.message; }
    finally { reset(); }
  };
  try {
    const deviceId=localStorage.getItem("ally-device");
    stream = await navigator.mediaDevices.getUserMedia({audio:{...(deviceId?{deviceId:{ideal:deviceId}}:{}),channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
    if (recording !== session || selectedChat !== chatId) {release(); reset(); return;}
    context = new AudioContext({sampleRate:16000});
    await context.resume();
    if (recording !== session) {release(); return;}
    session.open=true;source = context.createMediaStreamSource(stream);
    capture = context.createScriptProcessor(1024,1,1);
    capture.onaudioprocess = event => {
      if (session.stopped) return;
      const chunk = event.inputBuffer.getChannelData(0);
      audio.push(...chunk);if(pilot&&audio.length>=480000){session.limit=true;session.finish(false);return}
      const rms = Math.sqrt(chunk.reduce((n,x)=>n+x*x,0)/chunk.length);
      energy = Math.max(energy,rms);if(pilot&&$("speech-plan").checked){const gate=Math.max(.003,Math.min(.024,noiseFloor*2.8));
noiseFloor=rms<noiseFloor?.88*noiseFloor+.12*rms:.988*noiseFloor+.012*Math.min(.04,rms);
if(rms>gate){lastSpeech=audio.length;speechSamples+=chunk.length;session.lastSound=Date.now()}
if(speechSamples<4096&&audio.length>20000&&audio.length-lastSpeech>12000){audio.splice(0,audio.length-16000);speechSamples=0;lastSpeech=0;last=0;}
if(speechSamples>=4096&&audio.length>21000&&audio.length-lastSpeech>(speechSamples<48000?20500:28500)){session.finish(false);return}}
      levels.push(Math.min(1,rms*9)); levels.shift();
      pen.clearRect(0,0,564,44);
      pen.fillStyle = "#b4cfff";
      levels.forEach((v,i)=>pen.fillRect(i*6,21-v*20,3,2+40*v));
      const seconds = Math.floor(audio.length/16000);
      if(pilot)$("pilot-status").textContent=energy<.002&&seconds>2?"Listening · input very quiet":"● Listening · "+seconds+"s";
      if(pilot)$("pilot-meter").value=Math.min(1,rms*11);
      $("mic-state").textContent = energy<.002 && seconds>2 ? "Mic too quiet" : "Listening · "+seconds+"s";
    };
    source.connect(capture); capture.connect(context.destination);
    $("voice-strip").hidden = false;
    $("voice").textContent = "■ Stop mic";
    $("voice").disabled = false;
    notice = "";
    live = setInterval(()=>{
      if (selectedChat !== chatId) return session.finish(true);
      if (pilot&&(!lastSpeech||audio.length-lastSpeech>14500))return;
      if (pending || session.stopped || audio.length === last) return;
      last = audio.length;
      pending = transcribe(true).catch(e=>{ if(recording===session) {notice=e.message;render();} }).finally(()=>pending=null);
    },1500);
    if(!pilot)timer = setTimeout(()=>session.finish(false),30000);
    render();
  } catch(e) {
    release();
    if(pilot)handsFree=false;if (recording === session) {notice = "Microphone unavailable · "+e.message;reset();}
  }
};
function showFiles(open) {
  $("dock").hidden=!open;
  document.querySelector(".preview").classList.toggle("editing",open);
  $("files-tab").classList.toggle("chosen",open);
  $("preview-tab").classList.toggle("chosen",!open);
}
$("files-tab").onclick=()=>showFiles(true);
$("preview-tab").onclick=()=>showFiles(false);
$("choose").onclick=()=>$("edit-source").click();
$("search").oninput=renderSidebar;
const navigation=document.querySelector(".sidebar");
navigation.prepend($("start-chat"),$("general-chat"),$("open-repo"));

const levels = ["Light", "Balanced", "Deep"];
const effort = $("effort");
effort.value = localStorage.getItem("ally-effort") ?? "1";
effort.oninput = () => {
  $("effort-label").textContent = levels[effort.value];
  effort.setAttribute("aria-valuetext", levels[effort.value]);
  effort.style.setProperty("--fill", (50 * effort.value) + "%");
  localStorage.setItem("ally-effort", effort.value);
  if(data) updatePicker();
};
effort.oninput();
const download = $("download-model");
let pulling = false;
function describeModel() {
  const installed = installedModels.some(m => m.name === download.value);
  $("recommendations").replaceChildren(...[
    ["qwen3:8b","1 · Recommended for coding","Verified locally"],
    ["qwen3.5:4b","Chat fallback","Lower memory use"],
    ["qwen2.5-coder:7b","Code specialist","Unbenchmarked"],
    ["nemotron-3-nano:4b","NVIDIA · Auto chat","Open weights"],
    ["deepseek-r1:7b","Reasoning","Unbenchmarked"],
    ["qwen3.5:9b","Larger model","May use CPU"]
  ].map(([id,label,hint])=>{
    const b=document.createElement("button"); b.type="button";
    const available=installedModels.some(m=>m.name===id);
    b.innerHTML="<strong>"+id+"</strong><span>"+label+"</span><small>"+hint+" · "+(available?"Installed":"Download")+"</small>";
    b.disabled=!!data?.activeRun || pulling;
    b.onclick=()=>{if(available){$("model-select").value=id;$("model-select").dispatchEvent(new Event("change"));$("models-dialog").close();}else{download.value=id;describeModel();$("download-approve").focus();}};
    return b;
  }));
  $("model-details").textContent = "Selected · " + ($("composer-model").value==="auto"?"Auto · "+automatic(routeFor($("prompt").value)):selectedModel) + " · " + levels[effort.value] + ". Choose any installed local Ollama model beside the microphone.";
  $("download-info").textContent = installed ? "Already installed. Select it beside the microphone." :
    ({ "qwen3.5:4b": "Compact · about 3.3 GB", "qwen3:8b": "Default · about 5.2 GB", "qwen3.5:9b": "Larger · may spill to CPU with 8 GB VRAM", "nemotron-3-nano:4b":"NVIDIA Open Model License · 4B", "deepseek-r1:7b":"Reasoning · about 4.7 GB · try Chat first", "qwen2.5-coder:7b":"Coding · about 4.7 GB" })[download.value] + ". Downloads public weights over the internet. No project data is sent.";
  $("download-approve").disabled = installed || pulling;
}
download.onchange = describeModel;
$("models-open").onclick = () => { describeModel(); $("models-dialog").showModal(); };
$("models-close").onclick = () => $("models-dialog").close();
$("download-approve").onclick = async () => {
  pulling = true;
  download.disabled = true;
  describeModel();
  $("download-state").textContent = "Downloading " + download.value + "… You can close this panel.";
  try {
    await request("/api/pull", { model:download.value, approved:true });
    await refreshHealth();
    $("download-state").textContent = download.value + " installed. Select it beside the microphone.";
  } catch (e) { $("download-state").textContent = e.message; }
  finally { pulling = false; download.disabled = false; describeModel(); }
};

const preload = $("preload");
preload.checked = localStorage.getItem("ally-preload") === "yes";
async function warmSelected() {
  if (!preload.checked || data?.activeRun) return;
  const name = localStorage.getItem("ally-auto")==="off"?selectedModel:automatic(selectedMode);
  $("warm-status").textContent = "Loading " + name + "…";
  try {
    await request("/api/warm", {model:name});
    if (selectedModel === name) $("warm-status").textContent = name + " loaded.";
  } catch (e) { $("warm-status").textContent = e.message; }
}
preload.onchange = () => {
  localStorage.setItem("ally-preload",preload.checked ? "yes" : "no");
  warmSelected();
};
warmSelected();

function expandPanel(open) {
  document.querySelector(".preview").classList.toggle("expanded",open);
  $("expand-preview").setAttribute("aria-pressed",String(open));
  $("expand-preview").title = open ? "Restore panel" : "Expand panel";
  $("expand-preview").setAttribute("aria-label",$("expand-preview").title);
  $("expand-preview").textContent = open ? "Restore" : "⛶";
}
$("expand-preview").onclick = () => expandPanel($("expand-preview").getAttribute("aria-pressed") !== "true");
document.addEventListener("keydown", e => {if (e.key === "Escape") expandPanel(false);});
let sourceList=[];
function filePrefs(){
  return JSON.parse(localStorage.getItem("ally-files:"+sourceProject)||"{}");
}
function savePrefs(prefs){
  localStorage.setItem("ally-files:"+sourceProject,JSON.stringify(prefs));
}
function showSources(list,preferred){
  sourceList=list;
  const prefs=filePrefs();
  const choices=list.filter(f=>!prefs[f]?.removed).sort((a,b)=>Number(!!prefs[b]?.pin)-Number(!!prefs[a]?.pin));
  $("source-file").replaceChildren(...choices.map(f=>new Option((prefs[f]?.pin?"★ ":"")+(prefs[f]?.name||f),f)));
  if(choices.includes(preferred))$("source-file").value=preferred;
  $("source-file").disabled=!choices.length;
  $("source-text").disabled=!choices.length;
  $("edit-form").querySelector(".primary").disabled=!choices.length;
  if(!choices.length){$("source-text").value="";$("edit-status").textContent="Use ••• to restore hidden files.";}
}
$("file-menu-btn").onclick=()=>{
  const f=$("source-file").value, prefs=filePrefs(), meta=prefs[f]||{};
  const list=$("file-actions");list.replaceChildren();
  $("file-label").textContent=f || "No files shown";
  function option(label,fn){
    const b=document.createElement("button");b.textContent=label;b.type="button";
    b.onclick=()=>{$("file-dialog").close();fn();};list.append(b);
  }
  const update=()=>{prefs[f]=meta;savePrefs(prefs);showSources(sourceList,f);};
  if(f){
    option(meta.pin?"Unpin":"Pin",()=>{meta.pin=!meta.pin;update();});
    option("Rename display label",()=>{const label=prompt("Display name in Code Ally. The file path stays the same.",meta.name||f);if(label?.trim()){meta.name=label.trim().slice(0,80);update();}});
    option("Share text",()=>{
      $("share").querySelector("h2").textContent="Share a copy of "+f;
      $("export-text").value=$("source-text").value;
      $("system-share").hidden=!navigator.share;$("copy-chat").textContent="Copy";$("share").showModal();
    });
    option("Open in new window",()=>window.open("/?"+new URLSearchParams({project:sourceProject,file:f}),"_blank","popup,noopener,width=1360,height=860"));
    option("Remove from list",async()=>{
      if($("source-text").value!==(originalText??"")){$("edit-status").textContent="Save your edits first.";return;}
      meta.removed=true;update();if($("source-file").value)await loadSource();
    });
  }
  for(const file of sourceList.filter(x=>prefs[x]?.removed))option("Restore · "+file,async()=>{
    const prior=$("source-file").value;prefs[file].removed=false;savePrefs(prefs);showSources(sourceList,prior||file);if(!prior)await loadSource();
  });
  $("file-dialog").showModal();
};
$("file-done").onclick=()=>$("file-dialog").close();

function routeFor(prompt){
  if (selectedMode==="code" && !pendingAttachments.length &&
      /^(hi|hello|hey|thanks|thank you|how are you|what is|what are|who is|tell me about|explain|summarize|translate|write a poem)\b/i.test(prompt) &&
      !/\b(repo|code|error|bug|test|tests|files?|debug|build|project|implement|app|change|edit|fix|function|website|page)\b/i.test(prompt)) return "chat";
  return selectedMode;
}
function automatic(mode){
  const technical=/\b(coding|code|programming|debug|refactor|javascript|typescript|python|css|html|sql|react|powershell|repository|compiler|api|function|algorithm|git|unit tests?)\b/i.test($("prompt").value);
  const preferred = mode==="chat" && !technical && $("effort").value!=="2" ? (installedModels.some(m=>m.name==="nemotron-3-nano:4b")?"nemotron-3-nano:4b":"qwen3.5:4b") : "qwen3:8b";
  return installedModels.some(m=>m.name===preferred)?preferred:selectedModel;
}
function updatePicker(){
  const selector=$("composer-model");
  const current=localStorage.getItem("ally-auto")!=="off"?"auto":selectedModel;
  const options=["auto",...installedModels.map(m=>m.name)];
  if(selector.dataset.values!==JSON.stringify(options)){
    selector.replaceChildren(...options.map(v=>new Option(v,v)));
    selector.dataset.values=JSON.stringify(options);
  }
  selector.options[0].textContent="Auto · "+automatic(routeFor($("prompt").value.trim()));
  selector.value=current;
  selector.disabled=!!data?.activeRun;drawModel();
}
$("composer-model").onchange=()=>{
  const v=$("composer-model").value;
  localStorage.setItem("ally-auto",v==="auto"?"on":"off");
  if(v!=="auto"){$("model-select").value=v;$("model-select").dispatchEvent(new Event("change"));}
  updatePicker();
};
$("library").addEventListener("contextmenu",e=>{
  const entry=e.target.closest(".entry");if(!entry)return;
  e.preventDefault();entry.querySelector(".more").click();
});
$("approve-copy").onclick=async()=>{
 const url=$("copy-address").textContent,prompt=$("prompt").value;
 $("copy-dialog").close();busy=true;
 try{
   const r=await request("/api/site-copy",{url,prompt,approved:true});
   $("prompt").value="";selectedProject=r.projectId;selectedChat=r.chatId;selectedMode="code";selectedTab="conversation";
   pendingAttachments=[];renderAttachments();await refreshData();showFiles(false);
 }catch(e){notice=e.message;}finally{busy=false;render()}
};
$("cancel-copy").onclick=()=>$("copy-dialog").close();

let studioTimer,pilotEpoch=0;
let windows=[],plan=null,kindPilot="desktop",working=false,cancelled=false,renderController;
const help={
 desktop:["Speak or type “Open a browser, type Hello, then click Preview”. Or launch Calculator, Paint, Notepad or Blender. For existing apps, select a window.","Type “hello” into Message, then click Preview and Next."],
 animation:["Blender + FFmpeg · Make a rotating cube, ring or crystal. Choose blue, gold, red, green, purple or silver and 1–10 seconds.","A gold ring spinning and floating for 3 seconds"],
 video:["FFmpeg · Select a local MP4 up to 32 MB. Trim up to 120 seconds, mirror, mute or convert to grayscale. Your original stays unchanged.","Keep the first 10 seconds, mirror and mute."]
};
function lockPilot(value){
 $("cut-in").hidden=!value||!!recording;
 $("pilot-status").textContent=value?(recording?"Connecting microphone…":"Working…"):"Ready";
 working=value;
 for(const el of pilotPanel.querySelectorAll("#pilot-modes button,#windows,#clip,#app-task,#talk-pilot,#observe select,#observe button:not(#share-pixels),#observe input,#inspect,#execute"))el.disabled=value;
 $("halt").hidden=!value;
}
let followUp=null;
$("second-app").onchange=()=>{resetPlan();$("switch-tip").hidden=!$("second-app").value};
function resetPlan(){
 $("studio-shot").hidden=true;
 followUp=null;$("halt").hidden=true;
 if(plan?.actions)request("/api/computer",{step:"cancel",id:plan.id}).catch(()=>{});plan=null;$("execute").hidden=true;$("inspect").hidden=false;
 $("steps").replaceChildren();$("action-info").textContent="";$("results").replaceChildren();
}
function switchPilot(mode){
 resetPlan();kindPilot=mode;$("observe").hidden=mode!=="desktop";clearFrame();
 for(const b of pilotPanel.querySelectorAll("#pilot-modes button"))b.classList.toggle("chosen",b.dataset.kind===mode);
 $("windows").hidden=mode!=="desktop";$("clip").hidden=mode!=="video";
 $("pilot-help").textContent=help[mode][0];$("app-task").placeholder=$("pilot-tools").open?help[mode][1]:"Speak or type a request…";
}
$("pilot-modes").onclick=e=>{if(e.target.dataset.kind)switchPilot(e.target.dataset.kind)};
$("repair-field").onchange=resetPlan;
$("app-task").oninput=resetPlan;
$("clip").onchange=()=>{resetPlan();if($("clip").files.length&&kindPilot==="video")$("inspect").click()};
$("windows").onchange=()=>{resetPlan();clearFrame()};
function stopPilot(){
 if(location.port==="43126")request("/api/native",{stop:true}).catch(()=>{});
 hush();resuming=false;if(widgetSession){widgetSession.waitMotion=false;widgetSession.motion=null;widgetSession.cancelMotion=true}
 ++pilotEpoch;clearInterval(studioTimer);
 stopScreen();
 followUp=null;if(recording?.pilot){recording.finish(true);return}cancelled=true;renderController?.abort();
 if(plan?.actions && kindPilot==="desktop")request("/api/computer",{step:"cancel",id:plan.id}).catch(()=>{});
 $("action-info").textContent="Stopped. A step already in progress may finish.";
 $("execute").hidden=true;$("inspect").hidden=false;
}
$("halt").onclick=stopPilot;
$("computer").addEventListener("cancel",e=>{if(working){e.preventDefault();stopPilot()}});
$("computer-close").onclick=()=> $("computer").close();
$("computer").onclose=()=>{handsFree=false;clearTimeout(nextTurn);dropWidget();stopPilot();clearFrame();if(floating)floating.close();$("clip").value=""};
$("computer-btn").onclick=async()=>{
 if(location.port!=="43126"){const r=await request("/api/launch-independent",{});if(r.started)return}
 if(widgetSession){widgetSession.expand=true;return}if(floating){floating.focus();return}if(working||recording)return;
 conversation=[];sceneMemory=null;latestDiagram=null;$("last-answer").textContent="";$("app-task").value="";$("pilot-tools").open=false;switchPilot("desktop");$("windows").replaceChildren();$("second-app").replaceChildren();windows=[];pilotPanel.show();
 handsFree=true;startWidget();dictate(true);};
async function refreshApps(){windows=[];$("second-app").replaceChildren();$("switch-tip").hidden=true;$("windows").replaceChildren();
 try{
  windows=(await request("/api/computer",{step:"list"})).windows;
  $("second-app").replaceChildren(new Option("One app · add a second…",""),...windows.map((w,i)=>new Option(w.title+" · "+w.app,String(i))));
  $("windows").replaceChildren(new Option("Choose a window",""),...windows.map((w,i)=>new Option(w.title+" · "+w.app,String(i))));
 }catch(e){$("action-info").textContent=e.message}
};
$("inspect").onclick=async()=>{
 let w=windows[$("windows").value],task=$("app-task").value.trim(),file=$("clip").files[0];
 if(kindPilot==="desktop"&&task){
  if(/\b(video|clip|mp4)\b/i.test(task)&&/\b(trim|mute|mirror|edit|grayscale|cut|keep)\b/i.test(task)){switchPilot("video");if(!file){$("action-info").textContent="Click MP4 to select a local video. Your instruction is saved.";return}}
  else if(/\b(cube|ring|crystal)\b/i.test(task)&&/\b(3d|spin|spinning|rotate|rotating|animation|animate|blender)\b/i.test(task))switchPilot("animation");
  else if(!w||/^(?:please )?(?:open|launch|start|visit|browse|go to) /i.test(task)){
    resetPlan();cancelled=false;try{const ops=workflow(task);if(ops?.length){plan={ops};for(const step of ops){const li=document.createElement("li");li.textContent=step.label;$("steps").append(li)}$("action-info").textContent="Review all steps before starting. Browser sessions are separate from your profile.";$("execute").textContent="Approve and run";$("execute").hidden=false;$("inspect").hidden=true;return}}catch(e){$("action-info").textContent=e.message;return}
  }
 }
 if(kindPilot==="desktop"&&!$("second-app").value&&/then switch apps/i.test(task)){$("action-info").textContent="Choose a second app first.";return}
 if(!task||kindPilot==="desktop"&&!w){$("action-info").textContent=kindPilot==="desktop"?"Try “Open Blender and animate a spinning gold ring.” For a visible app, say “In Calculator, click Seven.”":"Describe your edit or animation first.";return;}
 if(kindPilot==="video"&&(!file||file.size>32*1024*1024)){$("action-info").textContent="Choose an MP4 up to 32 MB.";return;}
 resetPlan();cancelled=false;
 if(kindPilot==="desktop"&&$("second-app").value){
   const parts=task.split(/[,.; ]*then switch apps[,.:; ]*/i).map(t=>t.trim());
   if(parts.length!==2||parts.some(t=>!t)||$("second-app").value===$("windows").value){$("action-info").textContent="Choose two different apps and separate instructions with “then switch apps”.";return}
   followUp={index:$("second-app").value,task:parts[1]};task=parts[0];
 }
 lockPilot(true);
 $("action-info").textContent="Planning on this PC…";
 try{
  const model=$("composer-model").value==="auto"?automatic("desktop"):selectedModel;
  plan=kindPilot==="desktop"?await request("/api/computer",{...w,step:"plan",task,approved:true,model,repair:$("repair-field").checked}):await request("/api/studio",{step:"prepare",kind:kindPilot,task,model});
  if(cancelled||!$("computer").open)return;
  plan.next=0;
  const c=plan.cfg;
  const lines=plan.actions?.map(t=>t.description+(t.review?" · Ask first":""))||
    (kindPilot==="animation"?["Create a "+c.color+" "+c.shape+" in Blender","Rotate"+(c.float?" and float":"")+" for "+c.seconds+(c.seconds===1?" second":" seconds"),"Save the scene and encode an MP4"]:[
    "Start at "+c.start+"s · keep up to "+c.seconds+"s",[c.grayscale&&"Grayscale",c.mute&&"Mute",c.mirror&&"Mirror"].filter(Boolean).join(" · ")||"Keep original colors and sound","Export a new MP4"]);
  for(const line of lines){const li=document.createElement("li");li.textContent=line;$("steps").append(li)}
  $("action-info").textContent=plan.actions?"Approve this sequence in "+w.title+". Keep it visible.":"Review the settings. Rendering stays on this PC.";
  $("inspect").hidden=true;$("execute").hidden=false;$("execute").textContent="Run plan";
 }catch(e){$("action-info").textContent=e.message}finally{lockPilot(false)}
};
$("execute").onclick=async()=>{
 if(!plan||working||cancelled)return;
 lockPilot(true);$("execute").hidden=true;
 const info=$("action-info");
 try{
  if(plan.native){info.textContent="Starting…";info.textContent=(await request("/api/native",{token:plan.native})).message}else if(plan.editor){const app=plan.editor;await request("/api/pilot-editor",{app,approved:true});info.textContent=app+" launch requested."+(app==="CapCut"?" Click MP4 to edit with local FFmpeg.":"");}else if(plan.ops){await runWorkflow(plan.ops)}else if(plan.actions){
   if($("live-frame").checked&&!plan.next)await showFrame(false);
   while(!cancelled&&plan.next<plan.actions.length){
    const action=plan.actions[plan.next];
    if(action.review&&!plan.confirm){
      info.textContent="Permission needed · "+action.description+" in "+action.title;
      plan.confirm=true;$("execute").textContent="Approve this step";$("execute").hidden=false;$("halt").hidden=false;return;
    }
    info.textContent="Step "+(plan.next+1)+" of "+plan.actions.length+" · "+action.description;
    const result=await request("/api/computer",{step:"execute",id:plan.id,next:plan.next,approved:true,confirm:!!plan.confirm});
    if(result.retry){info.textContent=result.reason+" ("+result.attempt+"/4)";$("steps").children[plan.next].dataset.recovery=result.reason;await new Promise(r=>setTimeout(r,750));continue}
    if(result.pause)throw Error("Review this action again.");
    const completed=$("steps").children[plan.next];completed.className="done";if(completed.dataset.recovery)completed.append(" · Recovered");if(result.evidence)completed.append(" · "+result.evidence);if(result.after.length)completed.append(" → "+result.after.join(" · "));
    plan.next=result.next;plan.confirm=false;
    if(cancelled)return;
    info.textContent=result.done?"Sequence delivered. "+result.after.join(" · "):"Checking the next control…";
    if($("live-frame").checked)await showFrame(false);
    if(cancelled)return;
    if(!result.done)await new Promise(r=>setTimeout(r,800));
   }
  }else{
   info.textContent="Rendering locally…";renderController=new AbortController();
   const animation=kindPilot==="animation",job=plan.id;
   if(animation)studioTimer=setInterval(()=>studioProgress(job),1300);
   const audioVideo=kindPilot==="video"?await readFile($("clip").files[0]):undefined;
   const r=await fetch("/api/studio",{method:"POST",signal:renderController.signal,headers:{"Content-Type":"application/json"},body:JSON.stringify({step:"render",id:plan.id,approved:true,audioVideo,live:animation})});
   const result=await r.json();if(!r.ok)throw Error(result.error);
   clearInterval(studioTimer);if(animation)await studioProgress(job);if(cancelled)return;
   info.textContent="Ready · Save your files before starting another task.";
   if(animation){sceneMemory=plan.cfg;pilotReply("Your "+plan.cfg.color+" "+plan.cfg.shape+" is ready. You can change its color or speed.")}
   for(const ext of result.scene?["mp4","blend"]:["mp4"]){
    const a=document.createElement("a");a.href="/studio/"+result.id+"."+ext;a.download="Ally."+ext;a.textContent="Download ."+ext;$("results").append(a);
   }
  }
  if(followUp&&!cancelled){
    const next=followUp,history=$("steps").innerText;
    followUp=null;plan=null;
    $("windows").value=next.index;$("second-app").value="";$("switch-tip").hidden=true;
    $("app-task").value=next.task;clearFrame();
    await $("inspect").onclick();
    $("observed").textContent="Previous window · "+history;
    if(plan?.actions)$("execute").textContent="Approve second window";
    return;
  }
  $("inspect").hidden=false;plan=null;
 }catch(e){if(!cancelled)info.textContent=e.message;$("inspect").hidden=false;plan=null;}
 finally{clearInterval(studioTimer);lockPilot(false);if(plan?.confirm)$("halt").hidden=false;}
};
const friendly = {"qwen3:8b":["Qwen 3 · 8B","Coding, debugging and technical questions"],"qwen3.5:4b":["Qwen 3.5 · 4B","Everyday questions with low memory use"],"nemotron-3-nano:4b":["Nemotron Nano · 4B","Quick chat, summaries and writing"],"qwen2.5-coder:7b":["Qwen Coder · 7B","Specialized code generation"],"deepseek-r1:7b":["DeepSeek R1 · 7B","Reasoning through complex questions"],"qwen3.5:9b":["Qwen 3.5 · 9B","Larger answers, higher memory use"]};
function drawModel(){
 const selector=$("composer-model"),auto=selector.value==="auto",mode=routeFor($("prompt").value.trim());
 const model=auto?automatic(mode):selector.value;
 const [name,desc]=friendly[model]||[model||"Local model","Installed on this PC"];
 $("model-bar").textContent=(auto?"Auto · ":"")+name+"  ⌄";
 $("model-bar").title=desc;
 $("model-bar").disabled=selector.disabled;
 $("active-purpose").textContent=name+" · "+desc;
 $("level-info").textContent=["Light · Short replies","Balanced · Everyday work","Deep · Plan and review before coding"][Number(effort.value)];
}
$("model-bar").onclick=()=>{
 const selector=$("composer-model");
 $("model-choices").replaceChildren(...["auto",...installedModels.map(m=>m.name)].map(id=>{
 const b=document.createElement("button");const [title,use]=id==="auto"?["Automatic","Choose a local model for each task"]:friendly[id]||[id,"Installed local model"];
 b.innerHTML="<strong>"+html(title)+(selector.value===id?" ✓":"")+"</strong><small>"+html(use)+"</small>";
 b.onclick=()=>{selector.value=id;selector.onchange();$("choice-dialog").close();};
 return b;
 }));
 drawModel();$("choice-dialog").showModal();
};
$("close-choices").onclick=()=>$("choice-dialog").close();
$("more-models").onclick=()=>{$("choice-dialog").close();$("models-open").click()};
$("mic-devices").onclick=async()=>{
 try{
 const devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==="audioinput"&&d.deviceId);
 $("microphone").replaceChildren(new Option("Windows default",""),...devices.map((d,i)=>new Option(d.label||"Microphone "+(i+1),d.deviceId)));
 $("microphone").value=localStorage.getItem("ally-device")||"";
 }catch(e){$("mic-devices").textContent=e.message;}
};
$("microphone").onchange=()=>localStorage.setItem("ally-device",$("microphone").value);

let floating;
$("talk-pilot").innerHTML=icon("mic");
$("talk-pilot").onclick=()=>{hush();if(!recording)$("app-task").value="";dictate(true)};
$("float-pilot").onclick=async()=>{
 if(floating){floating.close();return}if(working)return;
 try{
 const win=window.documentPictureInPicture?await documentPictureInPicture.requestWindow({width:425,height:590}):window.open("","_blank","popup,width=425,height=590");
 if(!win)throw Error("Allow the local Pilot popup.");
 if(!pilotPanel.open){win.close();return}floating=win;
 win.document.title="Ally Pilot";win.addEventListener("keydown",e=>{if(e.key==="Escape"){if(working||plan)stopPilot();else win.close()}});
 win.document.head.append(document.querySelector('link[rel=stylesheet]').cloneNode());
 win.document.body.className="pilot-only";
 win.document.body.append(pilotPanel);
 pilotPanel.open=true;
 $("float-pilot").textContent="Dock";
 win.addEventListener("pagehide",()=>{
 floating=null;
 stopPilot();
 pilotPanel.open=false;document.body.append(pilotPanel);$("float-pilot").textContent="Float ↗";clearFrame();
 },{once:true});
 }catch(e){$("action-info").textContent=e.message}
};
function clearFrame(){stopScreen();$("observed").textContent="";$("frame").removeAttribute("src");$("frame").hidden=true;$("live-frame").checked=false}
async function showFrame(review){
 const target=windows[$("windows").value];
 if(!target)throw Error("Choose a window first.");
 const r=await request("/api/computer",{...target,step:"frame",approved:true,review,task:$("app-task").value||"Describe the current state."});
 if(cancelled||!pilotPanel.open)return;
 $("frame").src="data:image/png;base64,"+r.image;$("frame").hidden=false;
 $("observed").textContent="Window text · "+(r.labels?.join(" · ")||"None reported");if(review)$("action-info").textContent="Visual estimate · "+r.summary;
}
$("look").onclick=async()=>{
 cancelled=false;lockPilot(true);$("action-info").textContent="Checking this window locally with Qwen 3.5…";
 try{await showFrame(true)}catch(e){$("action-info").textContent=e.message}finally{lockPilot(false)}
};
$("reload-apps").onclick=()=>{switchPilot("desktop");refreshApps()};
$("launch-app").onclick=async()=>{
 if(!confirm("Launch Blender with factory settings and auto-execution disabled?"))return;
 try{await request("/api/computer",{step:"launch",program:"Blender",approved:true});$("action-info").textContent="Opening Blender. Refresh apps when ready."}catch(e){$("action-info").textContent=e.message}
};

{
 const library=$("library"), composer=document.querySelector(".composer-wrap");
 let drag,marked;
 const clear=()=>{marked?.classList.remove("above","below");marked=null};
 library.addEventListener("dragstart",e=>{
  const row=e.target.closest(".entry");
  if(!row)return;
  const {kind,id}=row.querySelector(".more").dataset;
  drag={kind,id,group:row.parentElement,nested:row.classList.contains("nested")};
  e.dataTransfer.setData("application/x-ally-row",kind);
  e.dataTransfer.effectAllowed="move";
 });
 function destination(e){
  const row=e.target.closest(".entry");
  if(!drag||!row||row.parentElement!==drag.group||row.classList.contains("nested")!==drag.nested)return;
  const {kind,id}=row.querySelector(".more").dataset;
  if(kind!==drag.kind||id===drag.id)return;
  if(drag.nested&&data.chats.find(c=>c.id===id)?.projectId!==data.chats.find(c=>c.id===drag.id)?.projectId)return;
  const box=row.getBoundingClientRect();
  return {row,id,below:e.clientY>box.top+box.height/2};
 }
 library.addEventListener("dragover",e=>{
  clear();const dest=destination(e);if(!dest)return;
  e.preventDefault();marked=dest.row;marked.classList.add(dest.below?"below":"above");
 });
 library.addEventListener("drop",e=>{
  const dest=destination(e);if(!dest)return;
  e.preventDefault();
  const ids=[...drag.group.querySelectorAll(".entry")].filter(r=>r.classList.contains("nested")===drag.nested).map(r=>r.querySelector(".more").dataset).filter(d=>d.kind===drag.kind&&d.id!==drag.id).map(d=>d.id);
  ids.splice(ids.indexOf(dest.id)+Number(dest.below),0,drag.id);
  const key="order-"+drag.kind,prior=JSON.parse(localStorage.getItem(key)||"[]");
  localStorage.setItem(key,JSON.stringify([...new Set([...prior.filter(id=>!ids.includes(id)),...ids])]));
  clear();drag=null;renderSidebar();
 });
 document.addEventListener("dragend",()=>{clear();drag=null});
 library.addEventListener("dragleave",e=>{if(!library.contains(e.relatedTarget))clear()});
 for(const type of ["dragover","drop"])window.addEventListener(type,e=>{
   if(!e.dataTransfer.types.includes("Files"))return;
   e.preventDefault();
   const allowed=composer.contains(e.target)&&!busy&&!recording&&!data?.activeRun&&!!chat()&&pendingAttachments.length<5;
   e.dataTransfer.dropEffect=allowed?"copy":"none";
   composer.classList.toggle("dropping",allowed&&type==="dragover");
   if(type==="drop"&&allowed){
    const input=$("attachment-input");input.files=e.dataTransfer.files;input.dispatchEvent(new Event("change"));
   }
 });
 composer.addEventListener("dragleave",e=>{if(!composer.contains(e.relatedTarget))composer.classList.remove("dropping")});
}

{
 const grid=document.querySelector(".workspace"),preview=document.querySelector(".preview");
 const prefs=JSON.parse(localStorage.getItem("ally-layout")||"{}");
 const persist=()=>localStorage.setItem("ally-layout",JSON.stringify(prefs));
 const bars={};
 function layout(){
  const width=grid.clientWidth,small=width<=790,side=!document.body.classList.contains("compact"),view=!prefs.hide;
  const reversed=!!prefs.reverse&&!small;
  const limit=Math.max(170,Math.min(480,width-(small?300:view?640:400)));
  const left=side?Math.min(limit,Math.max(170,prefs.side||Math.round(width*.2))):0;
  const max=Math.max(260,width-left-380);
  const right=view?Math.min(max,Math.max(260,prefs.preview||Math.round((width-left)*.44))):0;
  preview.hidden=!view;
  $("toggle-view").setAttribute("aria-pressed",String(view));
  $("flip").disabled=small;$("flip").setAttribute("aria-pressed",String(reversed));
  grid.classList.toggle("reverse",reversed);
  grid.style.gridTemplateColumns=small?(side?left+"px ":"")+"minmax(0,1fr)":(reversed?right:left)+"px minmax(0,1fr) "+(reversed?left:right)+"px";
  for(const k of ["side","preview"]){
   const handle=bars[k],size=k==="side"?left:right;
   handle.hidden=!size||small;
   handle.style.left=((k==="side")!==reversed?size:width-size)+"px";
   handle.setAttribute("aria-valuenow",size);
   handle.setAttribute("aria-valuemin",k==="side"?170:260);
   handle.setAttribute("aria-valuemax",k==="side"?limit:max);
  }
 }
 for(const k of ["side","preview"]){
  const el=bars[k]=document.createElement("div");el.className="splitter";el.tabIndex=0;
  el.setAttribute("role","separator");el.setAttribute("aria-orientation","vertical");el.setAttribute("aria-label",k==="side"?"Resize sidebar":"Resize preview");grid.append(el);
  const sign=()=>((k==="side")!==!!prefs.reverse?1:-1);
  let start,origin,frame;
  function adjust(val){prefs[k]=Math.max(+el.getAttribute("aria-valuemin"),Math.min(+el.getAttribute("aria-valuemax"),val));layout()}
  el.onpointerdown=e=>{
   if(e.button!==0)return;e.preventDefault();el.setPointerCapture(e.pointerId);origin=+el.getAttribute("aria-valuenow");start=e.clientX;grid.classList.add("sizing");
  };
  el.onpointermove=e=>{
   if(!el.hasPointerCapture(e.pointerId))return;
   cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>adjust(origin+(e.clientX-start)*sign()));
  };
  el.onlostpointercapture=()=>{grid.classList.remove("sizing");requestAnimationFrame(persist)};
  el.ondblclick=()=>{delete prefs[k];layout();persist()};
  el.onkeydown=e=>{if(["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();adjust(+el.getAttribute("aria-valuenow")+sign()*(e.key==="ArrowLeft"?-16:16));persist()}};
 }
 $("toggle-view").onclick=()=>{prefs.hide=!prefs.hide;expandPanel(false);layout();persist()};
 $("flip").onclick=()=>{prefs.reverse=!prefs.reverse;layout();persist()};
 $("sidebar-toggle").addEventListener("click",layout);
 $("edit-source").addEventListener("click",()=>{prefs.hide=false;layout();persist()});
 new ResizeObserver(layout).observe(grid);layout();
}

const pilotBrowser=body=>request("/api/pilot-browser",{...body,approved:true});
let lastBrowser;
$("close-session").onclick=async()=>{
 try{await pilotBrowser({id:lastBrowser,op:"close"})}catch{}finally{$("close-session").hidden=true}
};
function workflow(text){
 const parts=text.trim().replace(/[.!]+$/,"").split(/(?:[,.;]?\s+(?:and\s+)?then\s+|[;,]\s+|\s+and\s+(?=open |click |type |scroll |find |launch ))/i);
 const ops=[];
 for(let raw of parts){
  let t=raw.trim().replace(/^please\s+/i,"").replace(/[.!]+$/,""),m;
  if((m=t.match(/^(?:start|open|launch)\s+(?:the )?(calculator|blender|notepad|paint)$/i))){
   const program=m[1][0].toUpperCase()+m[1].slice(1).toLowerCase();
   ops.push({op:"launch",program,label:"Launch "+program});continue
  }
  if((m=t.match(/^(?:open|launch|start|browse|visit|go to)\s+(?:(?:a|the|an) )?(?:(?:private|isolated|new|web) )?(?:(?:browser|firefox|chrome|edge)(?:\s+(?:at|on|to))?\s*)?(?:(?:https:\/\/)?([a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s]*)?))?$/i))){
   const url=m[1]?"https://"+m[1]:"";
   if(!url&&!/browser|firefox|chrome|edge/i.test(t))return null;
   const engine=/^(?:open|launch|start) chrome\b/i.test(t)?"chrome":/^(?:open|launch|start) edge\b/i.test(t)?"edge":"firefox";ops.push({op:"open",url,engine,label:"Isolated "+(engine==="chrome"?"Google Chrome":engine==="edge"?"Edge":"Firefox")+" · "+(url||"Local notes")});continue
  }
  if(ops.at(-1)?.program==="Calculator"&&(m=t.match(/^(?:calculate|compute|add|work out|enter)\s+(\d{1,4})\s*(plus|minus|times|multiplied by|[+*-])\s*(\d{1,4})$/i))){
   const op=({plus:"+",minus:"-",times:"*","multiplied by":"*"})[m[2].toLowerCase()]||m[2];
   const x=Number(m[1]),y=Number(m[3]);
   ops.push({op:"math",expression:x+op+y,expected:op==="+"?x+y:op==="-"?x-y:x*y,label:"Calculate "+x+" "+op+" "+y});continue
  }
  if(!ops.some(x=>x.op==="open"))return null;
  if((m=t.match(/^(?:scroll)(?:\s+(up|down))?$/i)))ops.push({op:"scroll",value:(m[1]||"down").toLowerCase(),label:t});
  else if((m=t.match(/^(type|write|find|click|press)\s+(?:on\s+)?(.+)$/i))){
   const op=({write:"type",press:"click"})[m[1].toLowerCase()]||m[1].toLowerCase();
   const value=m[2].replace(/^["“']|["”']$/g,"");
   if(!value||value.length>500||/\b(password|token|billing|deploy|purchase|checkout|sign in|log in|delete|publish|pay|send|submit|logout|api key)\b/i.test(value))throw Error("Keep sensitive actions and private details out of browser tasks.");
   if(op==="type"&&ops.filter(x=>x.op==="open").at(-1).url)throw Error("Typing is available only in offline notes.");
   ops.push({op,value,label:op+" · "+value})
  }else return null
 }
 if(ops.length>12||ops.filter(x=>x.op==="open").length>1)throw Error("Use up to 12 steps and one browser window.");
 return ops
}
async function runWorkflow(ops){
 const info=$("action-info");let id,launched;
 for(const [i,item] of ops.entries()){
  if(cancelled)break;
  const li=$("steps").children[i];li.className="current-step";info.textContent="Step "+(i+1)+" / "+ops.length+" · "+item.label;
  await new Promise(r=>setTimeout(r,450));if(cancelled)break;
  let result;
  if(item.op==="math"){
   await new Promise(r=>setTimeout(r,1800));if(cancelled)break;
   const sequence=await request("/api/computer",{step:"arithmetic",windowId:launched.windowId,instance:launched.instance,approved:true,expression:item.expression});
   try{
    let report;
    for(const [next,description] of sequence.actions.entries()){
     if(cancelled)return;
     info.textContent="Calculator · "+description;
     report=await request("/api/computer",{step:"execute",id:sequence.id,next,approved:true});
     if(report.retry)throw Error("Calculator control moved. Please restart the calculation.");if(report.pause)throw Error("Calculator stopped for review.");
    }
    if(!report.after.some(t=>t.replaceAll(",","").replaceAll("−","-").trim()==="Display is "+item.expected))throw Error("Could not confirm the Calculator display. Check the window.");
    result={status:"Verified "+item.expected};
   }finally{await request("/api/computer",{step:"cancel",id:sequence.id})}
  }else if(item.op==="launch"){
   launched=await request("/api/computer",{step:"launch",program:item.program,approved:true});result={status:"Launch requested"};
  }else{
   result=await pilotBrowser({...item,id});
   if(item.op==="open"){id=lastBrowser=result.id;$("close-session").hidden=false}
  }
  li.className="done";li.append(" → "+result.status);
 }
 if(!cancelled)info.textContent=id?"Finished · Private browser closes automatically after 15 minutes.":ops.some(o=>o.op==="math")?"Calculator result verified.":"Launch requested. Refresh apps to select a window.";
}


let screenGeneration=0;
function stopScreen(){
 const view=$("screen-view");screenGeneration++;
 view.srcObject?.getTracks().forEach(t=>t.stop());view.srcObject=null;view.hidden=true;
 $("read-pixels").hidden=true;$("share-pixels").textContent="Show screen";
}
$("share-pixels").onclick=async()=>{
 const view=$("screen-view");
 if(view.srcObject)return stopScreen();
 const generation=++screenGeneration;
 try{
  const stream=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:8,max:12}},audio:false,selfBrowserSurface:"exclude"});
  if(!pilotPanel.open||generation!==screenGeneration){stream.getTracks().forEach(t=>t.stop());return}
  stream.getVideoTracks()[0].onended=stopScreen;
  view.srcObject=stream;view.hidden=false;view.muted=true;await view.play();
  $("share-pixels").textContent="Stop screen";$("read-pixels").hidden=false;
  $("observed").textContent="Live local preview · Only Ask local vision sends a frame to local Qwen. Actions stay in the approved app.";
 }catch(e){stopScreen();$("observed").textContent="Screen preview unavailable. Choose a window or use Review window."}
};
$("read-pixels").onclick=async()=>{
 const view=$("screen-view"),generation=screenGeneration;
 const canvas=document.createElement("canvas");
 if(!view.videoWidth)return;
 const scale=Math.min(1,1280/view.videoWidth,900/view.videoHeight);
 canvas.width=Math.round(view.videoWidth*scale);canvas.height=Math.round(view.videoHeight*scale);
 canvas.getContext("2d").drawImage(view,0,0,canvas.width,canvas.height);
 const image=canvas.toDataURL("image/jpeg",.76).split(",")[1];
 $("observed").textContent="Reading one frame locally…";$("read-pixels").disabled=true;
 try{
   const r=await request("/api/computer",{step:"shared-frame",image,review:true,approved:true,task:$("app-task").value||"Describe the visible workspace."});
   if(generation===screenGeneration)$("observed").textContent="Visual estimate · "+r.summary;
 }catch(e){if(generation===screenGeneration)$("observed").textContent=e.message}
 finally{$("read-pixels").disabled=working}
};

$("pilot-tools").ontoggle=()=>{if($("pilot-tools").open&&!windows.length)refreshApps()};
$("cut-in").onclick=async()=>{
 stopPilot();
 const epoch=pilotEpoch;
 while(working&&pilotPanel.open&&epoch===pilotEpoch)await new Promise(r=>setTimeout(r,100));
 if(epoch===pilotEpoch&&pilotPanel.open){$("app-task").value="";switchPilot("desktop");dictate(true)}
};
$("app-task").addEventListener("beforeinput",()=>{hush();if(recording?.pilot){const t=$("app-task").value;recording.finish(true);$("app-task").value=t;}});
const processTask=$("inspect").onclick;
$("inspect").onclick=()=>{if(!$("pilot-tools").open&&kindPilot!=="video")return voiceRun();return processTask()};
$("app-task").onkeydown=e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!working)voiceRun()}};
// During a spoken desktop job only, listen for interruption, never a second action.
function watchForStop(onStop){
 let stream,ctx,input,processor,done=false,busy=false,buf=[],last=0;
 const close=()=>{stopListening=false;done=true;processor?.disconnect();input?.disconnect();stream?.getTracks().forEach(t=>t.stop());if(ctx&&ctx.state!=="closed")ctx.close().catch(()=>{});};
 navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}}).then(async media=>{
 stream=media;if(done)return close();ctx=new AudioContext({sampleRate:16000});await ctx.resume();if(done)return close();
 input=ctx.createMediaStreamSource(stream);processor=ctx.createScriptProcessor(1024,1,1);
 processor.onaudioprocess=async e=>{
  if(done||busy)return;const chunk=e.inputBuffer.getChannelData(0);buf.push(...chunk);
  if(chunk.some(v=>Math.abs(v)>.022))last=buf.length;
  if(buf.length>40000){buf.splice(0,1024);last=Math.max(0,last-1024)}
  if(last<3200||buf.length-last<5100)return;
  busy=true;const audio=wav(buf);buf=[];last=0;
  try{const r=await request("/api/voice",{partial:true,pilot:true,audio});
   if(!done&&/\b(?:stop|cancel|pause)\b/i.test(r.text)){close();onStop()}
  }catch{}finally{busy=false}
 };input.connect(processor);processor.connect(ctx.destination);
 stopListening=true;$("action-info").textContent="Working · listening for stop";
 }).catch(close);return close
}
async function voiceRun(spoken=false){
 byVoice=spoken;
 hush();let text=$("app-task").value.trim();
 if(!text||working)return;
 const epoch=++pilotEpoch;
 if(handlePointer(text))return;
 if(location.search==="?pilot=standalone"){
  resetPlan();cancelled=false;
  lockPilot(true);$("action-info").textContent="Working on your request…";
  const endWatch=spoken&&/\b(?:calculator|calculate|times|notepad|paint|circle|oval|multiply|house|draw|brave|wikipedia|edge|chrome|play|blender|word|file)\b/i.test(text)?watchForStop(()=>{if(epoch===pilotEpoch)stopPilot()}):()=>{};
try{const r=await request("/api/native",{text});if(epoch!==pilotEpoch)return;
   if(r.message&&!r.token&&spoken&&!r.silent){endWatch();pilotReply(r.message);return}
   if(r.message){$("action-info").textContent=r.message;if(r.token){plan={native:r.token};$("execute").hidden=false;$("inspect").hidden=true;$("execute").textContent="Approve"}return}
  }catch(e){if(epoch===pilotEpoch)$("action-info").textContent=e.message;return}finally{endWatch();lockPilot(false)}
 }
 if(/^(stop|cancel|pause)[.!]?$/i.test(text)){stopPilot();return}
 if(/\b(delete|overwrite|replace|deploy|sign in|log in|publish|pay|purchase|upload|send|email|account|credentials?|password|secret|billing|api key)\b/i.test(text)){
  $("action-info").textContent="Sensitive instruction paused. Use manual controls and review the exact action.";return;
 }
  if(/^(open|make|create|draw|launch|start)[.!]?$/i.test(text)){pilotReply("Which app and task did you have in mind?");return}
 const targeted=text.match(/^in (.{1,80}?)[, ]+((?:click|press|type) .+)$/i);
 if(targeted){switchPilot("desktop");await refreshApps();if(epoch!==pilotEpoch)return;
 const key=targeted[1].toLowerCase(),matches=windows.filter(w=>[w.title,w.app.replace(/\.exe$/i,"")].some(name=>name.toLowerCase()===key));
 if(matches.length!==1){$("action-info").textContent="Name one visible window by its exact title.";return}
 $("windows").value=String(windows.indexOf(matches[0]));$("app-task").value=targeted[2];return processTask()}
 const launch=text.match(/^(?:(?:hey\s+)?(?:ally|ali)[, ]+)?(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?(?:open(?:\s+up)?|launch|start|bring up|pull up)\s+(?:(?:a|the|my|new|private|isolated)\s+)*(?:(?:google\s+)?(chrome)|(?:microsoft\s+)?(edge)|firefox|(?:web\s+)?browsers?)(?:\s+browser)?(?:\s+(?:for me|please))?[.!?]*(.*)$/i);
 if(launch){text="Open "+(launch[1]?"Chrome":launch[2]?"Edge":"browser")+launch[3];$("app-task").value=text}
 if(/^(?:please )?(?:open |start |launch )?(?:blender)[.!]?$/i.test(text)){$("app-task").value=text="Open Blender"}
 if(!/\b(no|not|never|without|except|don.t|cancel)\b/i.test(text)){
  const revision=sceneChange(text);if(revision){text=revision;$("app-task").value=revision}
 }
 if(!$("pilot-tools").open){switchPilot("desktop");$("windows").value="";$("second-app").value=""}
 if(!$("pilot-tools").open&&(!/^(?:please )?(?:open|start|launch|browse|visit|go to) /i.test(text)&&!(/\b(cube|crystal|ring)\b/i.test(text)&&/spin|rotat|animat|blender|3d/i.test(text))&&!/\b(video|clip|mp4)\b/i.test(text)||/\b(paint|cap\s*cut|diagram|flowchart)\b/i.test(text))){
   cancelled=false;return assist(text,epoch)
 }
 await processTask();
 if(cancelled||epoch!==pilotEpoch||!pilotPanel.open||!plan||$("execute").hidden)return;
 const safe=!/\b(not|never|without|except|no|don.t|cancel)\b/i.test(text)&&plan.ops?.every(o=>o.op==="math"||o.op==="open"&&!o.url||o.op==="launch"&&["Calculator","Blender"].includes(o.program))||
  (kindPilot==="animation"&&/\b(cube|crystal|ring)\b/i.test(text)&&!/\b(not|never|without|don't|except|instead|only|no)\b/i.test(text));
 if(safe){const browser=plan.ops?.some(o=>o.op==="open");await $("execute").onclick();if(browser&&!cancelled&&lastBrowser&&$("action-info").textContent.startsWith("Finished"))pilotReply("The isolated "+(text.match(/Chrome|Edge/i)?.[0]||"browser")+" window is ready.")}
 else{$("pilot-status").textContent="Waiting for approval";$("execute").textContent="Approve and run"}
}
async function studioProgress(job){
 try{
  const p=await request("/api/studio",{step:"progress",id:job});
  if(cancelled||plan?.id!==job||!p.lines.length)return;
  $("action-info").textContent=p.lines.at(-1)+(p.frames?" · "+p.frames+" frames":"");
  $("steps").replaceChildren(...p.lines.map(line=>{const li=document.createElement("li");li.textContent=line;return li}));
  if(p.shot){$("studio-shot").src="data:image/png;base64,"+p.shot;$("studio-shot").hidden=false}
 }catch{}
}


function flowImage({title,steps}){
 if(!Array.isArray(steps)||steps.length<2||steps.length>6)throw Error("Specify between two and six stages.");
 const c=document.createElement("canvas");c.width=1400;c.height=850;
 const g=c.getContext("2d");
 g.fillStyle="#f2f6f3";g.fillRect(0,0,c.width,c.height);
 g.fillStyle="#08785a";g.font="bold 21px Segoe UI";g.fillText("CODE ALLY     /     PROCESS MAP",78,78);
 g.font="bold 56px Segoe UI";g.fillStyle="#102d28";g.fillText(String(title),75,157,1240);
 const cols=Math.min(3,steps.length),width=1240/cols-58;
 const points=steps.map((_,i)=>({x:80+width/2+29+(i<3?i:5-i)*(width+58),y:steps.length<=3?450:i<3?331:650}));
 points.forEach(({x,y},i)=>{
  if(i){const prev=points[i-1],angle=Math.atan2(y-prev.y,x-prev.x),half=y===prev.y?width/2:98;
   g.save();g.translate(prev.x,prev.y);g.rotate(angle);const len=Math.hypot(x-prev.x,y-prev.y)-half-7;
   g.strokeStyle="#04835f";g.lineWidth=5;g.beginPath();g.moveTo(half+6,0);g.lineTo(len,0);g.moveTo(len-12,-10);g.lineTo(len,0);g.lineTo(len-12,10);g.stroke();g.restore()}
  g.beginPath();g.roundRect(x-width/2,y-98,width,196,23);g.fillStyle=i===0?"#103e35":i===steps.length-1?"#087857":"#fff";g.fill();
  g.fillStyle=i===0||i===steps.length-1?"#b2f5d4":"#127e5e";g.font="bold 20px Segoe UI";g.fillText("0"+(i+1),x-width/2+28,y-53);
  g.fillStyle=i===0||i===steps.length-1?"white":"#173a32";g.font="600 30px Segoe UI";
  const lines=[""];for(const word of String(steps[i]).split(/\s+/)){if(g.measureText(lines.at(-1)+" "+word).width>width-56&&lines.at(-1)&&lines.length<3)lines.push("");lines[lines.length-1]+=(lines.at(-1)?" ":"")+word}
  lines.forEach((line,j)=>g.fillText(line,x-width/2+28,y-14+36*j,width-56));
 });
 return c.toDataURL("image/png")
}
let resuming=false,byVoice=false,conversation=[],sceneMemory=null,latestDiagram=null,resumeTimer,replyAudio;
let speechGeneration=0;
function hush(){
 playing=false;++speechGeneration;window.stopVoice?.().catch(()=>{});
 clearTimeout(resumeTimer);if(replyAudio){replyAudio.onend=replyAudio.onerror=null;window.speechSynthesis?.cancel()}replyAudio=null;
}
function pilotReply(text,resume=true){
 $("action-info").textContent=text;
 const epoch=pilotEpoch;
 const next=()=>{if(handsFree&&resume&&byVoice&&$("continue-voice").checked&&pilotPanel.open&&epoch===pilotEpoch){
   clearTimeout(resumeTimer);resumeTimer=setTimeout(()=>{
    if(!handsFree||!pilotPanel.open||epoch!==pilotEpoch||working||recording||plan)return;
    $("app-task").value="";resuming=true;dictate(true);
   },650)
 }};
 $("last-answer").textContent=text;
 if(byVoice&&$("speak-back").checked&&window.localVoice){
 playing=true;const generation=++speechGeneration;
 window.localVoice(text).then(ok=>{if(generation===speechGeneration){playing=false;if(ok)next();else fallback()}}).catch(()=>{if(generation===speechGeneration){playing=false;fallback()}});return
 }
 fallback();function fallback(){
 if(byVoice&&$("speak-back").checked&&window.speechSynthesis){
  const voice=speechSynthesis.getVoices().find(v=>v.localService&&/^en/i.test(v.lang));
  if(voice){replyAudio=new SpeechSynthesisUtterance(text);replyAudio.voice=voice;replyAudio.onend=replyAudio.onerror=next;speechSynthesis.speak(replyAudio);return}
 }
 next()}
}
function sceneChange(text){
 if(!sceneMemory||!/\b(it|instead|change|slower|faster|longer|shorter|make that)\b/i.test(text))return "";
 const cfg={...sceneMemory};let changed=false;
 for(const [k,re] of [["color",/\b(blue|red|green|gold|purple|silver)\b/i],["shape",/\b(cube|ring|crystal)\b/i]]){
  if(re.test(text)){cfg[k]=text.match(re)[1].toLowerCase();changed=true}
 }
 if(/slower|longer/i.test(text)){cfg.seconds=Math.min(10,cfg.seconds*2);changed=true}
 if(/faster|shorter/i.test(text)){cfg.seconds=Math.max(1,Math.round(cfg.seconds/2));changed=true}
 if(!changed)return "";
 return "Animate a rotating "+cfg.color+" "+cfg.shape+(cfg.float?" floating":"")+" for "+cfg.seconds+" seconds in Blender.";
}
async function assist(text,epoch){
 const question=/^(what|why|how|when|where|who|tell me|explain|describe|do you|is |did )/i.test(text);
 const paint=!question&&(/\bpaint\b/i.test(text)||/\b(diagram|flowchart|flow chart)\b/i.test(text));
 const diagram=paint&&/process map|flow\s*chart|flow diagram/i.test(text);
 const cap=!question&&/\bcap\s*cut\b/i.test(text);
 if(cap&&/edit|video|trim|clip|cut the|mirror|mute/i.test(text)){
   switchPilot("video");$("clip").hidden=false;
   $("action-info").textContent="Select an MP4 to edit locally with FFmpeg. CapCut opens separately. No file is imported or uploaded automatically.";
   $("steps").replaceChildren();$("inspect").hidden=true;$("execute").hidden=false;$("execute").textContent="Open CapCut";
   plan={editor:"CapCut"};return
 }
 if(paint&&!diagram&&/draw|sketch|paint a/i.test(text)){pilotReply("I can draw a house or circle directly. Which would you like?");return}
 if(cap||paint&&!diagram){plan={editor:paint?"Paint":"CapCut"};$("inspect").hidden=true;$("execute").hidden=false;$("execute").textContent="Open "+plan.editor;$("action-info").textContent="Open the installed desktop app?";return}
 lockPilot(true);$("action-info").textContent=diagram?"Designing the diagram locally…":"Thinking on this PC…";
 try{
  const r=await request("/api/pilot-dialogue",{task:text,history:conversation,diagram});
  if(epoch!==pilotEpoch||!pilotPanel.open)return;
  if(diagram){
   const image=flowImage(r);
   $("studio-shot").src=image;$("studio-shot").hidden=false;
   const opened=await request("/api/pilot-editor",{app:"Paint",approved:true,image:image.split(",")[1]});
   if(epoch!==pilotEpoch)return;
   const link=document.createElement("a");link.href=image;link.download="Diagram.png";link.textContent="Download PNG";$("results").append(link);
   latestDiagram=r;conversation.push({role:"user",content:text},{role:"assistant",content:JSON.stringify(r)});
   pilotReply("Created "+r.title+" and sent the PNG to Paint.");
  }else{
   conversation.push({role:"user",content:text},{role:"assistant",content:r.reply});conversation=conversation.slice(-8);
   pilotReply(r.reply)
  }
 }catch(e){if(epoch===pilotEpoch)$("action-info").textContent=e.message}
 finally{lockPilot(false)}
}

let widgetSession;
function dropWidget(){
 const old=widgetSession;widgetSession=null;
 pilotPanel.classList.remove("native-badge");
 if(old?.key)request("/api/pilot-widget",{op:"close",key:old.key}).catch(()=>{});
}
async function startWidget(){
 dropWidget();
 const session=widgetSession={};
 pilotPanel.classList.add("native-badge");
 try{
  const {key}=await request("/api/pilot-widget",{op:"create"});
  if(session!==widgetSession){request("/api/pilot-widget",{op:"close",key});return}
  session.key=key;
  const start=Date.now();
  while(session===widgetSession&&pilotPanel.open){
   const approve=!$("execute").hidden&&!working&&plan;
   if(approve&&session.plan!==plan){session.plan=plan;session.token=crypto.randomUUID()}
   if(!approve){session.token="";session.plan=null}
   const listening=recording?.pilot&&recording.open&&!recording.stopped;
if(handsFree&&!playing&&!working&&!plan&&!recording&&!session.typing&&!session.motion&&!session.waitMotion&&!nextTurn){
 nextTurn=setTimeout(()=>{nextTurn=0;if(session===widgetSession&&handsFree&&!playing&&!working&&!recording&&!plan&&!session.typing&&!session.waitMotion){$("app-task").value="";resuming=true;dictate(true)}},1150)
}
   const status=recording?.pilot?(listening?(Date.now()-recording.lastSound<350?"Hearing you":"Listening"):recording.stopped?"Transcribing":"Starting mic"):playing?"Speaking":stopListening?"Listening for stop":working?"Working":approve?"Review":$("results").children.length?"Done":"Ready";
   const caption=$("app-task").value;
   const info=$("action-info").textContent;
   const detail=[caption,$("steps").textContent?Array.from($("steps").children).map(x=>x.textContent).join("\n"):"",info,$("last-answer").textContent].filter((v,i,all)=>v&&all.indexOf(v)===i).join("\n\n").slice(0,4800);
   session.result=$("results").querySelector("a")?.getAttribute("href")?.match(/^\/studio\/([a-f0-9-]{36})\.mp4$/)?.[1];
   const fresh=info!==session.lastInfo;session.lastInfo=info;
   const note=listening&&caption?caption.slice(-160):fresh&&!listening&&info&&info.length<800?info.slice(0,260):"";
   const state={mic:!!listening||stopListening,draft:session.draft,status,caption,detail,note,driving:working&&!recording&&/calculator|paint|circle|house|wikipedia|maps|chrome|edge|brave|game|oval|click|press|type|draw|mouse|cursor/i.test(caption),motion:session.motion,cancelMotion:session.cancelMotion,activity:working&&!recording?info.slice(0,45):"",files:!!session.result,token:session.token,expand:!!session.expand};session.draft=null;session.expand=false;session.motion=null;session.cancelMotion=false;
   const r=await request("/api/pilot-widget",{op:"sync",key,state});
   if(session!==widgetSession)return;
   for(const event of r.events){
    if(event.op==="closed"||event.op==="stop"){pilotPanel.close();dropWidget();return}
    if(event.op==="moved"){session.waitMotion=false;if(byVoice&&!recording&&!working&&!plan&&/^Pointer at/.test(event.text))pilotReply("Done.");else $("action-info").textContent=event.text;continue}
    if(event.op==="tools"&&window.chooseVideo){if(!working)window.chooseVideo().catch(e=>$("action-info").textContent=e.message);continue}
    if(event.op==="tools"){pilotPanel.classList.remove("native-badge");$("pilot-tools").open=true;window.focus()}
    if(event.op==="typing"){session.typing=true;hush();if(recording?.pilot)recording.finish(true)}
    if(event.op==="files"&&session.result){request("/api/studio-show",{id:session.result}).catch(e=>$("action-info").textContent=e.message)}
    if(event.op==="approve"&&event.text===session.token&&session.plan&&plan===session.plan&&!working){session.token="";$("execute").click()}
    if(event.op==="speak"&&stopListening){handsFree=false;stopPilot();continue}
    if(event.op==="speak"&&recording?.pilot){handsFree=false;hush();recording.finish(true);$("action-info").textContent="Microphone off";continue}
if(event.op==="speak"||event.op==="send"){
 session.typing=false;if(event.op==="speak"){handsFree=true;session.waitMotion=false;}
     if(recording?.pilot)recording.finish(true);
     if(working)stopPilot();
     hush();const id=++pilotEpoch;
     const resume=()=>{
      if(session!==widgetSession||id!==pilotEpoch||!pilotPanel.open)return;
      if(working){setTimeout(resume,150);return}
      switchPilot("desktop");$("app-task").value=event.op==="send"?String(event.text).slice(0,1500):"";
      if(event.op==="speak")dictate(true);else voiceRun()
     };resume()
    }
   }
   if(r.closed||(!r.ready&&Date.now()-start>8500)){
     if(session.ready)pilotPanel.close();dropWidget();return
   }
   session.ready=r.ready;
   await new Promise(resolve=>setTimeout(resolve,220));
  }
 }catch{if(session===widgetSession)dropWidget()}
}
window.addEventListener("pagehide",()=>{if(widgetSession?.key)navigator.sendBeacon("/api/pilot-widget",JSON.stringify({op:"close",key:widgetSession.key}))});

function parseMotion(command){
 const text=command.toLowerCase().trim().replace(/[.!?]+$/,"")
 .replace(/^(?:hey\s+)?(?:ally|pilot)[, ]+/,"").replace(/^(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?/,"")
 .replace(/(?:\s+for me|\s+please)$/,"");
 const m=text.match(/^(?:move|wiggle|show|move around|move around with)\s+(?:(?:the|my|your)\s+)?(?:mouse(?: pointer| cursor)?|cursor|pointer)(?:\s+(.*))?$/);
 if(!m)return null;
 const rest=(m[1]||"").replace(/^(?:over )?(?:to )?(?:the )?/,"").replace(/ of (?:the |my )?screen$/,"").trim();
 if(/^(?:around|a little|in a circle|around a little|a bit|now)?$/.test(rest))return {direction:"demo"};
 if(/^(?:center|centre|middle)$/.test(rest))return {direction:"center"};
 const pos=rest.match(/^(-?\d{1,5})\s*[, ]\s*(-?\d{1,5})$/);
 if(pos)return {direction:"point",x:Number(pos[1]),y:Number(pos[2])};
 const dir=rest.match(/^(?:(\d{1,4})\s*(?:px|pixels?)?\s*(?:to the )?)?(left|right|up|down)(?:\s+(?:by )?(\d{1,4})\s*(?:px|pixels?)?)?$/);
 if(dir)return {direction:dir[2],amount:Math.min(3000,Number(dir[1]||dir[3]||240))};
 return null;
}
function handlePointer(text){
 const motion=parseMotion(text);
 if(!motion)return false;
 if(!widgetSession){$("action-info").textContent="The Windows pointer widget isn't running.";return true}
 widgetSession.waitMotion=true;widgetSession.motion=motion;$("action-info").textContent="Moving your pointer · move it yourself to interrupt.";return true
}

