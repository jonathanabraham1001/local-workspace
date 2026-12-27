"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawn, spawnSync } = require("node:child_process");
const integrations = require("./integrations.cjs");
const localChat = require("./local-chat.cjs");
integrations.cleanupStaleSecrets();

const ROOT = __dirname;
const PROJECTS = path.join(ROOT, "projects");
const STATE_FILE = path.join(ROOT, "state", "workspace.json");
const PORT = 43118;
const PREVIEW_PORT = 43119;
const ORIGIN = "http://127.0.0.1:" + PORT;
const PREVIEW_ORIGIN = "http://127.0.0.1:" + PREVIEW_PORT;
const MODEL = "ollama/qwen3:8b";
const bundledCLI = path.join(ROOT, "..", "tools", "node_modules", "@opencode", "cli", "bin", "opencode.exe");
const OPEN_CODE = fs.existsSync(bundledCLI) ? bundledCLI : path.join(process.env.APPDATA, "npm", "node_modules", "@opencode", "cli", "bin", "opencode.exe");
const OPEN_CODE_POLICY = [
  { action: "provider.use", resource: "*", effect: "deny" },
  { action: "provider.use", resource: "ollama", effect: "allow" },
  { action: "integration.connect", resource: "*", effect: "deny" },
  { action: "websearch.use", resource: "*", effect: "deny" },
  { action: "experimental.server.pair", resource: "*", effect: "deny" },
  { action: "mcp.use", resource: "*", effect: "deny" },
  { action: "tool.use", resource: "external_directory:*", effect: "deny" },
  { action: "tool.use", resource: "webfetch:*", effect: "deny" }
];
const CONTENT_TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon" };

fs.mkdirSync(PROJECTS, { recursive: true });
fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
let state = fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) : { projects: [], chats: [], version: 1 };
let active = null;
for (const chat of state.chats) for (const run of chat.runs) {
  if (!run.question && run.assistant) run.question = localChat.parseQuestion(run.assistant);
  if (run.status === "running") {
    run.status = "interrupted";
    run.finishedAt = new Date().toISOString();
    run.error = "Workspace stopped before this run completed.";
  }
}

function save() {
  const temporary = STATE_FILE + ".tmp";
  fs.writeFileSync(temporary, JSON.stringify(state, null, 2));
  fs.renameSync(temporary, STATE_FILE);
}
function id() { return crypto.randomUUID(); }
function projectDir(project) { return project.kind === "repository" ? project.root : path.join(PROJECTS, project.id); }
function projectById(projectId) { return state.projects.find(item => item.id === projectId); }
function chatById(chatId) { return state.chats.find(item => item.id === chatId); }
function syncCommand(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", windowsHide: true, timeout: 30000 });
  if (result.error || result.status !== 0) throw Error(result.error?.message || result.stderr || result.stdout || command + " failed");
  return result.stdout;
}
function createProject(name) {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 48) throw Error("Use a project name of 1–48 characters.");
  const slug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "web-project";
  const project = { id: slug + "-" + crypto.randomBytes(3).toString("hex"), name: trimmed, kind: "generated", editable: ["index.html", "styles.css", "app.js", "README.md"], createdAt: new Date().toISOString(), revision: 0 };
  const dir = projectDir(project);
  fs.mkdirSync(dir);
  fs.copyFileSync(path.join(ROOT, "template", "index.html"), path.join(dir, "index.html"));
  fs.copyFileSync(path.join(ROOT, "template", "styles.css"), path.join(dir, "styles.css"));
  fs.copyFileSync(path.join(ROOT, "template", "page.test.cjs"), path.join(dir, "page.test.cjs"));
  const permissions = [
    { action: "*", resource: "*", effect: "deny" },
    ...["AGENTS.md", "index.html", "styles.css", "page.test.cjs"].map(resource => ({ action: "read", resource, effect: "allow" })),
    { action: "glob", resource: "*", effect: "allow" },
    { action: "grep", resource: "*", effect: "allow" },
    ...["index.html", "styles.css"].map(resource => ({ action: "edit", resource, effect: "allow" })),
    ...["node --test page.test.cjs", "git diff -- index.html styles.css", "git diff", "git status --short"].map(resource => ({ action: "shell", resource, effect: "allow" }))
  ];
  const config = { model: MODEL, providers: { ollama: { settings: { baseURL: "http://127.0.0.1:11434/v1" }, models: { "qwen3:8b": { limit: { context: 8192, output: 2048 } } } } }, policies: OPEN_CODE_POLICY, permissions };
  fs.writeFileSync(path.join(dir, "opencode.json"), JSON.stringify(config, null, 2));
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "# Project rules\nWork only within this disposable project. Use local Qwen3 through Ollama. Read the page and test before editing. Edit the approved page files index.html, styles.css, app.js, and README.md. Create app.js or README.md if the requested project needs them. Run node --test page.test.cjs and show the Git diff. Never access real accounts, secrets, billing, network services, deployment or email. Ask the user before any such action.\n");
  syncCommand("git", ["init", "--quiet"], dir);
  syncCommand("git", ["add", "index.html", "styles.css", "page.test.cjs", "opencode.json", "AGENTS.md"], dir);
  syncCommand("git", ["-c", "user.name=Local Workspace", "-c", "user.email=local-workspace@example.invalid", "commit", "--quiet", "-m", "Create disposable web project"], dir);
  state.projects.unshift(project);
  const chat = createChat(project.id, false);
  save();
  return { project, chat };
}
function openRepository(body) {
  const project = integrations.registerRepository(body);
  const existing = projectById(project.id);
  if (existing) {
    existing.editable = project.editable;
    existing.readOnly = project.readOnly;
    existing.testType = project.testType;
    existing.previewUrl = project.previewUrl;
    existing.testFile = project.testFile;
    existing.preview = project.preview;
    save();
    return { project: existing, chat: state.chats.find(item => item.projectId === existing.id) || createChat(existing.id) };
  }
  state.projects.unshift(project);
  const chat = createChat(project.id, false);
  save();
  return { project, chat };
}
function createChat(projectId, persist = true) {
  if (!projectById(projectId)) throw Error("Unknown project.");
  const chat = { id: id(), projectId, title: "New chat", createdAt: new Date().toISOString(), sessionId: null, runs: [] };
  state.chats.unshift(chat);
  if (persist) save();
  return chat;
}
if (!state.projects.length) createProject("Daily Desk");
if (!projectById("general-chat")) {
  state.projects.push({ id: "general-chat", name: "General chat", kind: "chat", createdAt: new Date().toISOString(), revision: 0 });
  createChat("general-chat", false);
}
save();

function getBody(req, limit = 16000) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", chunk => {
      body += chunk;
      if (body.length > limit) {
        reject(Error("Request too large."));
        req.destroy();
      }
    });
    req.on("end", () => {
      try { resolve(JSON.parse(body || "{}")); } catch { reject(Error("Invalid JSON.")); }
    });
    req.on("error", reject);
  });
}
function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(JSON.stringify(body));
}
function safeText(value, max = 4000) {
  if (typeof value !== "string") return "";
  return value.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "").slice(0, max);
}
function appendActivity(run, label, detail = "") {
  run.activity.push({ label: safeText(label, 150), detail: safeText(detail, 2000) });
  if (run.activity.length > 90) run.activity.shift();
}
function updateEvent(chat, run, line, redact = value => value) {
  if (!line.trim()) return;
  let event;
  try { event = redact(JSON.parse(line)); }
  catch {
    appendActivity(run, "OpenCode", redact(line));
    save();
    return;
  }
  const part = event.part || event.data?.part || event.data || {};
  const type = event.type || event.event || part.type || "event";
  const session = event.sessionID || event.sessionId || part.sessionID || part.sessionId || event.properties?.sessionID;
  if (typeof session === "string" && session.length < 200) {
    chat.sessions ||= {};
    chat.sessions[run.mode || "code"] = session;
    if (!run.mode || run.mode === "code") chat.sessionId = session;
  }
  if (type === "text" || part.type === "text") {
    const text = part.text || event.text || event.delta || "";
    if (typeof text === "string") {
      if (text.startsWith(run.assistant) && run.assistant) run.assistant = text;
      else run.assistant += text;
      if (run.assistant.length > 18000) run.assistant = run.assistant.slice(-18000);
    }
  } else if (type === "tool_use" || type === "tool" || part.type === "tool") {
    const tool = part.tool || event.tool || part.name || "Tool";
    const toolState = part.state || event.state || {};
    const title = toolState.title || part.title || "";
    const input = toolState.input || part.input || event.input || {};
    const output = toolState.error || toolState.output || part.output || event.output || "";
    const detail = output ? String(output) : JSON.stringify(input);
    appendActivity(run, title || (toolState.status === "error" ? tool + " failed" : tool), detail);
    run.toolEvents ||= [];
    run.toolEvents.push({ name: tool, status: toolState.status || "reported", input, output: safeText(detail, 12000) });
    if (run.toolEvents.length > 50) run.toolEvents.shift();
  } else if (type === "step_finish" || part.type === "step-finish") {
    const usage = part.tokens || part.usage || event.tokens || event.usage;
    if (usage && typeof usage === "object") {
      const input = Number(usage.input ?? usage.inputTokens ?? usage.promptTokens ?? 0);
      const output = Number(usage.output ?? usage.outputTokens ?? usage.completionTokens ?? 0);
      if (Number.isFinite(input) && Number.isFinite(output) && (input || output)) {
        run.tokens ||= { input: 0, output: 0, total: 0, source: "OpenCode" };
        run.tokens.input += input;
        run.tokens.output += output;
        run.tokens.total = run.tokens.input + run.tokens.output;
      }
    }
  } else if (type === "error" || event.error) {
    appendActivity(run, "OpenCode error", JSON.stringify(event.error || part));
  } else if (!["step_start", "step_finish", "reasoning"].includes(type)) {
    appendActivity(run, type, JSON.stringify(part));
  }
  save();
}
function runCommand(command, args, cwd, timeout = 30000) {
  return new Promise(resolve => {
    const child = spawn(command, args, { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let standardOut = ""; let standardError = "";
    let done = false;
    const finish = (code, error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ exit: code ?? 1, stdout: safeText(standardOut, 50000), stderr: safeText(standardError, 10000), output: safeText(standardOut + standardError + (error ? "\n" + error : ""), 50000) });
    };
    const timer = setTimeout(() => { child.kill(); finish(1, "Command timed out."); }, timeout);
    child.stdout.on("data", value => { standardOut += value.toString(); });
    child.stderr.on("data", value => { standardError += value.toString(); });
    child.once("error", error => finish(1, error.message));
    child.once("close", code => finish(code));
  });
}
function startRun(chat, project, prompt, mode = "code", target = null, model = "qwen3:8b", attachments = []) {
  if (active) throw Error("Another local model run is active. Wait until it completes.");
  if (!fs.existsSync(OPEN_CODE)) throw Error("OpenCode CLI was not found.");
  const cwd = projectDir(project);
  const settings = integrations.createRunConfig(project, cwd, mode, target, model);
  const run = {
    id: id(), prompt, mode, model, attachments: attachments.map(({ text, ...meta }) => meta), assistant: "", activity: [], toolEvents: [], tokens: null, status: "running", startedAt: new Date().toISOString(),
    diff: "", testOutput: "", testExit: null, changedFiles: [], error: ""
  };
  if (!chat.runs.length) chat.title = prompt.length > 42 ? prompt.slice(0, 41).trimEnd() + "…" : prompt;
  chat.runs.push(run);
  save();
  const args = ["run", "--standalone", "--format", "json", "--model", "ollama/" + model];
  const savedSession = chat.sessions?.[mode] || (mode === "code" ? chat.sessionId : null);
  if (savedSession) args.push("--session", savedSession);
  const decisionHint = mode === "code" ? "\nIf you need a decision or another permission, pause and provide a fenced workspace-question JSON object with question, kind (question or permission), and 2–4 options. Do not act outside the approved scope." : "";
  args.push("--", localChat.promptWithAttachments(prompt, attachments) + decisionHint);
  const child = spawn(OPEN_CODE, args, { cwd, env: settings.env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  active = { child, runId: run.id, stopped: false };
  let pending = "";
  let stderr = "";
  let finalized = false;
  appendActivity(run, "Local model started", "ollama/" + model);
  save();
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", chunk => {
    pending += chunk;
    const lines = pending.split(/\r?\n/);
    pending = lines.pop();
    for (const line of lines) updateEvent(chat, run, line, settings.redact);
  });
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", chunk => {
    stderr += chunk;
    if (stderr.length > 6000) stderr = stderr.slice(-6000);
  });
  async function finalize(code, error = "") {
    if (finalized) return;
    finalized = true;
    if (pending.trim()) updateEvent(chat, run, pending, settings.redact);
    settings.cleanup();
    if (stderr.trim()) appendActivity(run, "CLI output", settings.redact(stderr));
    run.agentExit = code ?? 1;
    if (error) run.error = error;
    if (mode === "code") {
      const test = integrations.testCommand(project);
      const scope = integrations.editScope(project);
      run.testCommand = test?.label || "";
      appendActivity(run, "Independent verification", test ? "Reading Git diff and running the approved local test." : "Reading Git diff.");
      save();
      const [diff, files, tests] = await Promise.all([
        scope.length ? runCommand("git", ["diff", "--no-ext-diff", "HEAD", "--", ...scope], cwd) : Promise.resolve({ stdout: "" }),
        scope.length ? runCommand("git", ["diff", "--name-only", "HEAD", "--", ...scope], cwd) : Promise.resolve({ stdout: "" }),
        test ? runCommand(test.command, test.args, cwd) : Promise.resolve(null)
      ]);
      const added = integrations.newFileDiff(cwd, scope);
      run.diff = diff.stdout + added.diff;
      run.changedFiles = [...new Set([...files.stdout.trim().split(/\r?\n/).filter(Boolean), ...added.files])];
      run.testOutput = tests?.output || "";
      run.testExit = tests?.exit ?? null;
      run.status = active?.stopped ? "interrupted" : code === 0 && !error && (!tests || tests.exit === 0) ? "complete" : "failed";
      project.revision++;
    } else {
      const successful = run.toolEvents.filter(event => event.status === "completed" || event.status === "reported").filter(event => mode === "browser" ? event.name.startsWith("playwright_") : event.name === "shell");
      run.status = active?.stopped ? "interrupted" : code === 0 && !error && successful.length > 0 ? "complete" : "failed";
      run.integrationResult = successful.length ? successful.at(-1).output : "";
    }
    run.question = localChat.parseQuestion(run.assistant);
    if (!run.question && mode === "code" && run.toolEvents.some(event => event.status === "error" && /permission|denied|blocked by/i.test(event.output))) {
      run.question = { kind: "permission", question: "An action was outside the approved repository scope. Review the scope or cancel this action.", options: ["Review repository scope", "Cancel"] };
    }
    run.finishedAt = new Date().toISOString();
    active = null;
    save();
  }
  child.on("error", error => finalize(1, error.message));
  child.on("close", code => finalize(code));
  return run;
}
function startGeneralChat(chat, prompt, model, attachments) {
  if (active) throw Error("Another local model run is active.");
  const run = { id: id(), mode: "chat", model, prompt, attachments: attachments.map(({ text, ...meta }) => meta), assistant: "", activity: [], toolEvents: [], tokens: null, status: "running", startedAt: new Date().toISOString(), diff: "", testOutput: "", testExit: null, changedFiles: [], error: "" };
  if (!chat.runs.length) chat.title = prompt.length > 42 ? prompt.slice(0, 41).trimEnd() + "…" : prompt;
  const history = chat.runs.filter(item => item.mode === "chat" && item.status === "complete").slice(-6).flatMap(item => [
    { role: "user", content: item.prompt.slice(0, 3000) },
    { role: "assistant", content: item.assistant.slice(0, 3000) }
  ]);
  chat.runs.push(run);
  const controller = new AbortController();
  active = { controller, runId: run.id, stopped: false };
  appendActivity(run, "Local chat started", "ollama/" + model);
  save();
  let lastSave = Date.now();
  localChat.streamChat({
    model, history, prompt: localChat.promptWithAttachments(prompt, attachments), controller,
    onText(text) {
      run.assistant += text;
      if (Date.now() - lastSave > 250) { save(); lastSave = Date.now(); }
    },
    onUsage(usage) { run.tokens = usage; }
  }).then(() => {
    run.status = active?.stopped ? "interrupted" : "complete";
    run.question = localChat.parseQuestion(run.assistant);
  }).catch(error => {
    run.status = active?.stopped ? "interrupted" : "failed";
    if (!active?.stopped) run.error = error.message;
  }).finally(() => {
    run.finishedAt = new Date().toISOString();
    active = null;
    save();
  });
  return run;
}
async function modelHealth(name = "qwen3:8b") {
  try { return (await localChat.models()).some(model => model.name === name); }
  catch { return false; }
}
function respondAsset(res, file, headers = {}) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    return res.end("Not found");
  }
  res.writeHead(200, { "Content-Type": CONTENT_TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers });
  fs.createReadStream(file).pipe(res);
}
const app = http.createServer(async (req, res) => {
  if (req.headers.host !== "127.0.0.1:" + PORT) return sendJson(res, 403, { error: "Local host only." });
  const pathname = new URL(req.url, ORIGIN).pathname;
  try {
    if (req.method === "GET" && pathname === "/api/state") return sendJson(res, 200, { ...state, activeRun: active?.runId || null, model: MODEL, previewOrigin: PREVIEW_ORIGIN, desktopScript: integrations.DESKTOP_SCRIPT });
    if (req.method === "GET" && pathname === "/api/health") return sendJson(res, 200, { online: await modelHealth(), model: MODEL });
    if (req.method === "GET" && pathname === "/api/models") return sendJson(res, 200, { models: await localChat.models(), defaultModel: "qwen3:8b" });
    if (req.method === "POST" && pathname.startsWith("/api/")) {
      if (req.headers.origin !== ORIGIN) return sendJson(res, 403, { error: "Requests must originate from the local workspace." });
      const body = await getBody(req, ["/api/voice","/api/attachments"].includes(pathname) ? 8 * 1024 * 1024 : 1500000);
      if (pathname === "/api/attachments") return sendJson(res, 201, localChat.storeAttachment(body));
      if (pathname === "/api/pin") {
        const target = body.kind === "project" ? projectById(body.id) : chatById(body.id);
        if (!target) throw Error("Choose an existing project or chat.");
        target.pinned = Boolean(body.pinned);
        save();
        return sendJson(res, 200, { pinned: target.pinned });
      }
      if (pathname === "/api/voice") {
        if (typeof body.audio !== "string" || body.audio.length > 1450000 || !body.audio.startsWith("UklG")) throw Error("Expected a short WAV recording.");
        const processResult = await new Promise((resolve,reject) => {
          const worker = spawn("powershell.exe",["-NoProfile","-NonInteractive","-File",path.join(ROOT,"Voice.ps1")],{windowsHide:true,timeout:30000});
          let text = "";
          worker.stdout.setEncoding("utf8");
          worker.stdout.on("data", chunk => text += chunk);
          worker.stderr.resume();
          worker.stdin.on("error", () => {});
          worker.on("error",reject);
          worker.on("close", code => code === 0 ? resolve(text.trim()) : reject(Error("Could not transcribe. Check Windows offline speech recognition and try again.")));
          worker.stdin.end(body.audio);
        });
        return sendJson(res, 200, { text:processResult });
      }
      if (pathname === "/api/editor") {
        const project = projectById(body.projectId);
        if (!project || project.kind === "chat") throw Error("Select a coding project.");
        const files = integrations.editScope(project);
        if (!body.file) return sendJson(res, 200, { files });
        if (!files.includes(body.file)) throw Error("File outside approved scope.");
        const root = projectDir(project);
        const file = path.join(root, integrations.approvedEditFile(root, body.file));
        const exists = fs.existsSync(file);
        if (exists && fs.statSync(file).size > 300000) throw Error("Editor limit: 300 KB.");
        const original = exists ? fs.readFileSync(file, "utf8") : null;
        if (original?.includes("\0")) throw Error("Text files only.");
        if (body.write) {
          if (active || original !== body.original) throw Error("File changed or agent active. Reopen the file before saving.");
          if (typeof body.text !== "string" || Buffer.byteLength(body.text) > 300000) throw Error("Editor limit: 300 KB.");
          fs.writeFileSync(file, body.text, {flag:exists?"w":"wx"});
          project.revision++;
          save();
          return sendJson(res, 200, {text:body.text});
        }
        return sendJson(res, 200, {text:original});
      }
      if (pathname === "/api/projects") return sendJson(res, 201, createProject(String(body.name || "")));
      if (pathname === "/api/repositories") return sendJson(res, 201, openRepository(body));
      if (pathname === "/api/chats") return sendJson(res, 201, createChat(body.projectId));
      if (pathname === "/api/stop") {
        if (!active) throw Error("No local run is active.");
        active.stopped = true;
        if (active.controller) { active.controller.abort(); return sendJson(res, 200, { stopped: true }); }
        const result = spawnSync("taskkill.exe", ["/PID", String(active.child.pid), "/T", "/F"], { windowsHide: true });
        if (result.status !== 0) throw Error("Could not stop the local run.");
        return sendJson(res, 200, { stopped: true });
      }
      if (pathname === "/api/run") {
        const chat = chatById(body.chatId);
        const project = chat && projectById(chat.projectId);
        const prompt = String(body.prompt || "").trim();
        if (!chat || !project || !prompt || prompt.length > 6000) throw Error("Select a project and enter a message.");
        const model = String(body.model || "qwen3:8b");
        if (!(await modelHealth(model))) throw Error("Selected local model is unavailable. Start Ollama or download it first.");
        const attachments = localChat.loadAttachments(body.attachments || []);
        const mode = project.kind === "chat" ? "chat" : body.mode || "code";
        if (mode === "chat") return sendJson(res, 202, startGeneralChat(chat, prompt, model, attachments));
        return sendJson(res, 202, startRun(chat, project, prompt, mode, body.target || null, model, attachments));
      }
      return sendJson(res, 404, { error: "Unknown action." });
    }
    const files = { "/": "index.html", "/styles.css": "styles.css", "/app.js": "app.js" };
    if (req.method !== "GET" || !files[pathname]) return sendJson(res, 404, { error: "Not found." });
    respondAsset(res, path.join(ROOT, "public", files[pathname]), { "Content-Security-Policy": "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; frame-src " + PREVIEW_ORIGIN + " http://127.0.0.1:* http://localhost:*; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" });
  } catch (error) {
    if (!res.headersSent) sendJson(res, 400, { error: error.message });
    else res.end();
  }
});
const preview = http.createServer((req, res) => {
  if (req.headers.host !== "127.0.0.1:" + PREVIEW_PORT || req.method !== "GET") { res.writeHead(403); return res.end("Local preview only."); }
  const pathname = new URL(req.url, PREVIEW_ORIGIN).pathname;
  const match = pathname.match(/^\/preview\/([a-z0-9-]+)\/(.*)$/);
  const project = match && projectById(match[1]);
  if (!project) { res.writeHead(404); return res.end("Project not found."); }
  let file;
  try { file = integrations.previewFile(projectDir(project), project, decodeURIComponent(match[2])); } catch {}
  if (!file) { res.writeHead(404); return res.end("No approved preview asset."); }
  respondAsset(res, file, {
    "Content-Security-Policy": "default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors " + ORIGIN,
    "Referrer-Policy": "no-referrer"
  });
});
app.listen(PORT, "127.0.0.1", () => console.log("Workspace ready at " + ORIGIN));
preview.listen(PREVIEW_PORT, "127.0.0.1", () => console.log("Preview ready at " + PREVIEW_ORIGIN));













