"use strict";
const $ = id => document.getElementById(id);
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
function renderSidebar() {
  const pinsFirst = (a,b) => Number(!!b.pinned) - Number(!!a.pinned);
  $("pin-chat").textContent = chat()?.pinned ? "Unpin" : "Pin";
  $("share-chat").disabled = !chat()?.runs.length;
  $("profile-btn").textContent = (localStorage.getItem("ally-name") || "Profile") + " · Usage";
  $("projects").innerHTML = data.projects.filter(item => item.kind !== "chat").sort(pinsFirst).map(item => '<button class="project-row ' + (item.id === selectedProject ? "selected" : "") + '" data-project="' + html(item.id) + '" aria-pressed="' + (item.id === selectedProject) + '"><span class="project-mark">{ }</span><span class="row-text"><span class="row-name">' + (item.pinned ? "★ " : "") + html(item.name) + '</span><span class="row-meta">' + (item.kind === "repository" ? "Existing local Git repo" : "Local web project") + '</span></span></button>').join("");
  const query = $("search").value.trim().toLowerCase();
  const chats = data.chats.filter(item => query ? item.title.toLowerCase().includes(query) : item.projectId === selectedProject)
    .sort((a,b) => pinsFirst(a,b) || Date.parse(b.runs.at(-1)?.startedAt || b.createdAt) - Date.parse(a.runs.at(-1)?.startedAt || a.createdAt));
  if (sourceProject && sourceProject !== selectedProject) {
    showFiles(false);
    $("editor").append($("edit-form"));
    $("choose").hidden = false;
    sourceProject = null;
  }
  $("chats").innerHTML = chats.map(item => '<button class="chat-row ' + (item.id === selectedChat ? "selected" : "") + '" data-chat="' + html(item.id) + '" aria-pressed="' + (item.id === selectedChat) + '"><span class="chat-icon">▱</span><span class="row-text"><span class="row-name">' + (item.pinned ? "★ " : "") + html(item.title) + '</span><span class="row-meta">' + timeLabel(item.createdAt) + ' · ' + item.runs.length + ' ' + (item.runs.length === 1 ? "turn" : "turns") + '</span></span></button>').join("");
  $("new-chat").disabled = !selectedProject;
  $("general-chat").classList.toggle("selected", generalChat());
}
function statusName(run) {
  if (run.status === "running") return "Running locally";
  if (run.status === "complete") return "Completed";
  if (run.status === "interrupted") return "Interrupted";
  return "Needs attention";
}
function activityView(run) {
  const entries = run.activity.map(entry => '<div class="activity-line"><strong>' + html(entry.label) + '</strong>' + (entry.detail ? '<br>' + html(entry.detail) : "") + '</div>').join("");
  return '<section class="activity-card"><div class="activity-header"><span>Agent activity</span><span class="run-state ' + (run.status === "running" ? "running" : run.status === "complete" ? "" : "error") + '">' + statusName(run) + '</span></div><div class="activity-log">' + (entries || "Preparing local run…") + '</div></section>';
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
  if (!current?.runs.length) return '<div class="empty-state"><span class="agent-icon">✳</span><h2>What should we build?</h2><p>Ask OpenCode to update the page, inspect its code or run the local tests.</p><button class="starter" id="use-demo-prompt"><span class="starter-icon">⌘</span><span><strong>Try a page update</strong><small>Change the headline, button and accent, then run the tests.</small></span><span class="starter-arrow">↗</span></button></div>';
  return current.runs.map(run => {
    const assistant = run.builder && run.status === "running" ? '<p class="assistant-text">Writing index.html · ' + run.assistant.length.toLocaleString() + ' characters…</p>' : run.assistant ? '<div class="assistant-text">' + messageHTML(run.question ? run.assistant.replace(/\x60{3}(?:workspace-question|json)[\s\S]*?\x60{3}/gi, "") : run.assistant) + '</div>' :
      run.status === "running" ? '<p class="assistant-text subtle">Working through the request…</p>' : '<p class="assistant-text">The local run has ended. See agent activity below.</p>';
    return '<article class="turn"><div class="user-message">' + html(run.prompt) + attachmentView(run) +
      '</div><div class="assistant-message"><span class="avatar" aria-hidden="true">✳</span><div class="assistant-body"><div class="assistant-head">' +
      (run.mode === "chat" ? "Local assistant" : run.portfolio ? "Portfolio studio" : run.builder ? "Page builder" : "OpenCode") + ' <span class="subtle">' + html(run.model || "qwen3:8b") + (run.effort != null ? " · " + ["Light","Balanced","Deep"][run.effort] : "") + '</span></div>' +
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
  const running = Boolean(data.activeRun);
  $("run-mode").querySelector("[value=site]").hidden = currentProject?.kind !== "generated" || !!currentProject.revision;
  $("run-mode").querySelector("[value=portfolio]").hidden = currentProject?.kind !== "generated" || !!currentProject.revision;
  if (["site","portfolio"].includes(selectedMode) && currentProject?.revision) selectedMode = "code";
  $("run-mode").value = selectedMode;
  $("run-mode").disabled = running || generalChat();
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
  try { data = await request("/api/state"); render(); }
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
      select.innerHTML = installedModels.map(model => '<option value="' + html(model.name) + '">' + html(model.name) + '</option>').join("");
    }
    select.value = selectedModel;
  } catch { health = false; }
  render();
}
async function sendMessage(event) {
  event.preventDefault();
  const prompt = $("prompt").value.trim();
  if (recording || !prompt || !chat() || busy || data.activeRun) return;
  busy = true;
  notice = "";
  render();
  try {
    await request("/api/run", { chatId: selectedChat, effort: Number($("effort").value), prompt, mode: selectedMode === "code" && !pendingAttachments.length && /^(hi|hello|hey|thanks|thank you|how are you)[ !?.]*$/i.test(prompt) ? "chat" : selectedMode, target: selectedMode === "desktop" ? desktopTarget : selectedMode === "browser" ? browserTarget : null, model: selectedModel, attachments: pendingAttachments.map(item => item.id) });
    pendingAttachments = []; renderAttachments();
    $("prompt").value = "";
    selectedTab = "conversation";
    await refreshData();
  } catch (error) { notice = error.message; }
  finally { busy = false; render(); }
}
$("projects").addEventListener("click", event => {
  const button = event.target.closest("[data-project]");
  if (button) select(button.dataset.project);
});
$("chats").addEventListener("click", event => {
  const button = event.target.closest("[data-chat]");
  if (button) { const item= data.chats.find(c=>c.id===button.dataset.chat); $("search").value=""; select(item.projectId,item.id); }
});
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
$("prompt").addEventListener("input", render);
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
    $("source-file").replaceChildren(...files.map(file => new Option(file,file)));
    $("dock").append($("edit-form")); $("choose").hidden=true; showFiles(true);
    await loadSource();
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
const pinProject = document.createElement("button");
pinProject.className = "open-repository";
pinProject.id = "pin-project";
$("projects").after(pinProject);
pinProject.onclick = () => pinItem("project", project());
function updateProjectPin() {
  pinProject.hidden = generalChat();
  pinProject.textContent = project()?.pinned ? "★ Unpin project" : "☆ Pin project";
}
setInterval(updateProjectPin, 500);
$("profile-btn").onclick = () => {
  $("nickname").value = localStorage.getItem("ally-name") || "";
  const runs = data.chats.flatMap(c => c.runs);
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
    [...rows].map(([name,row]) => '<p><strong>'+html(name)+'</strong><br>'+row.input.toLocaleString()+' input · '+row.output.toLocaleString()+' output</p>').join("") +
    '<p>'+runs.filter(r=>!r.tokens).length+' turns without usage data excluded. Totals cover saved chats on this PC.</p>';
  $("profile").showModal();
};
$("profile-done").onclick = () => {
  localStorage.setItem("ally-name",$("nickname").value.trim());
  $("profile").close();
  renderSidebar();
};
$("share-chat").onclick = () => {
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
let recording = null;
$("cancel-voice").onclick = () => recording?.finish(true);
$("voice").onclick = async () => {
  if (recording) return recording.finish(false);
  if (!chat() || data?.activeRun) {notice="Choose an idle chat before dictating.";render();return;}
  const field = $("prompt"), before = field.value, chatId = selectedChat;
  const session = {finish:()=>{}, stopped:false};
  recording = session;
  $("voice").disabled = true;
  field.readOnly = true;
  notice = "Requesting microphone…";
  render();
  let stream, context, capture, source, timer, live, pending, energy = 0, last = 0;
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
    $("voice-strip").hidden = true;
    field.readOnly = false;
    $("voice").disabled = false;
    $("voice").textContent = "◉ Voice";
    render();
  }
  async function transcribe(partial) {
    if (energy < .004 || audio.length < 6400) return false;
    const result = await request("/api/voice",{audio:wav(audio),partial});
    if (recording !== session || selectedChat !== chatId || (partial && session.stopped) || !result.text) return false;
    field.value = [before.trimEnd(),result.text].filter(Boolean).join(" ").slice(0,field.maxLength);
    field.scrollTop = field.scrollHeight;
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
    $("mic-state").textContent = "Whisper · final pass";
    try {
      await pending;
      if (recording !== session) return;
      const ok = await transcribe(false);
      if (recording !== session) return;
      notice = ok ? "Review before sending." : "No clear speech. Check your input device.";
      field.focus();
    } catch(e){ if(recording === session) notice = e.message; }
    finally { reset(); }
  };
  try {
    stream = await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
    if (recording !== session || selectedChat !== chatId) {release(); reset(); return;}
    context = new AudioContext({sampleRate:16000});
    await context.resume();
    if (recording !== session) {release(); return;}
    source = context.createMediaStreamSource(stream);
    capture = context.createScriptProcessor(1024,1,1);
    capture.onaudioprocess = event => {
      if (session.stopped) return;
      const chunk = event.inputBuffer.getChannelData(0);
      audio.push(...chunk);
      const rms = Math.sqrt(chunk.reduce((n,x)=>n+x*x,0)/chunk.length);
      energy = Math.max(energy,rms);
      levels.push(Math.min(1,rms*9)); levels.shift();
      pen.clearRect(0,0,564,44);
      pen.fillStyle = "#b4cfff";
      levels.forEach((v,i)=>pen.fillRect(i*6,21-v*20,3,2+40*v));
      const seconds = Math.floor(audio.length/16000);
      $("mic-state").textContent = energy<.004 && seconds>2 ? "Mic too quiet" : "Listening · "+seconds+"s";
    };
    source.connect(capture); capture.connect(context.destination);
    $("voice-strip").hidden = false;
    $("voice").textContent = "■ Stop mic";
    $("voice").disabled = false;
    notice = "";
    live = setInterval(()=>{
      if (selectedChat !== chatId) return session.finish(true);
      if (pending || session.stopped || audio.length === last) return;
      last = audio.length;
      pending = transcribe(true).catch(e=>{ if(recording===session) {notice=e.message;render();} }).finally(()=>pending=null);
    },2000);
    timer = setTimeout(()=>session.finish(false),30000);
    render();
  } catch(e) {
    release();
    if (recording === session) {notice = "Microphone unavailable · "+e.message;reset();}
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
};
effort.oninput();
const download = $("download-model");
let pulling = false;
function describeModel() {
  const installed = installedModels.some(m => m.name === download.value);
  $("model-details").textContent = "Selected · " + selectedModel + " · " + levels[effort.value] + ". Choose any installed local Ollama model in the top bar.";
  $("download-info").textContent = installed ? "Already installed. Select it in the top bar." :
    ({ "qwen3.5:4b": "Compact · about 3.3 GB", "qwen3:8b": "Default · about 5.2 GB", "qwen3.5:9b": "Larger · about 6.6 GB. May spill to CPU with 8 GB VRAM" })[download.value] + ". Downloads public weights over the internet. No project data is sent.";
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
    $("download-state").textContent = download.value + " installed. Select it in the top bar.";
  } catch (e) { $("download-state").textContent = e.message; }
  finally { pulling = false; download.disabled = false; describeModel(); }
};

const preload = $("preload");
preload.checked = localStorage.getItem("ally-preload") === "yes";
async function warmSelected() {
  if (!preload.checked || data?.activeRun) return;
  const name = selectedModel;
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
