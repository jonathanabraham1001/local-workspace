"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const os = require("node:os");
const { spawnSync } = require("node:child_process");
const ROOT = __dirname;
const MODEL = "ollama/qwen3:8b";
const PREVIEW_ORIGIN = "http://127.0.0.1:43119";
const TOOLS = path.join(ROOT, "..", "tools", "node_modules");
const DESKTOP_SCRIPT = path.join(ROOT, "desktop-control.cjs").replaceAll("\\", "/");
const PLAYWRIGHT_CLI = path.join(TOOLS, "@playwright", "mcp", "cli.js");
const BROWSER_TOOLS = ["browser_navigate", "browser_click", "browser_snapshot", "browser_close", "browser_wait_for", "browser_type", "browser_press_key"];
const BASE_POLICIES = [
  { action: "provider.use", resource: "*", effect: "deny" },
  { action: "provider.use", resource: "ollama", effect: "allow" },
  { action: "integration.connect", resource: "*", effect: "deny" },
  { action: "websearch.use", resource: "*", effect: "deny" },
  { action: "experimental.server.pair", resource: "*", effect: "deny" },
  { action: "plugin.use", resource: "*", effect: "deny" },
  { action: "skill.use", resource: "*", effect: "deny" },
  { action: "mcp.use", resource: "*", effect: "deny" },
  { action: "tool.use", resource: "external_directory:*", effect: "deny" },
  { action: "tool.use", resource: "webfetch:*", effect: "deny" }
];
function inside(root, target) {
  const relative = path.relative(root, target);
  return relative !== "" && !relative.startsWith(".." + path.sep) && relative !== ".." && !path.isAbsolute(relative);
}
function safeRelative(value) {
  const normalized = String(value || "").trim().replaceAll("\\", "/");
  if (!normalized || path.win32.isAbsolute(normalized) || normalized.includes(":") || normalized.split("/").some(part => !part || part === "." || part === "..")) throw Error("Use a repository-relative file path.");
  return normalized;
}
function secretPath(relative) {
  return /(^|\/)(?:\.git|\.env[^/]*|secrets?|credentials?|private-keys?|node_modules)(\/|$)|(^|\/)(?:id_rsa|id_ed25519)(\.|$)|\.(?:pem|pfx|key|p12)$/i.test(relative);
}
function approvedFile(root, relative) {
  const file = safeRelative(relative);
  if (secretPath(file)) throw Error("That path is outside the approved source-file scope.");
  const target = path.resolve(root, file);
  if (!inside(root, target) || !fs.existsSync(target)) throw Error("File does not exist: " + file);
  const resolved = fs.realpathSync(target);
  if (!inside(root, resolved) || !fs.statSync(resolved).isFile()) throw Error("File must stay within the repository.");
  return file;
}
function approvedEditFile(root, relative) {
  const file = safeRelative(relative);
  if (secretPath(file)) throw Error("That path is outside the approved source-file scope.");
  const candidate = path.resolve(root, file);
  if (!inside(root, candidate)) throw Error("File must stay within the repository.");
  if (fs.existsSync(candidate)) return approvedFile(root, file);
  const parent = path.dirname(candidate);
  if (!fs.existsSync(parent) || !fs.statSync(parent).isDirectory()) throw Error("The parent folder must already exist for new files.");
  const realParent = fs.realpathSync(parent);
  if (realParent.toLowerCase() !== root.toLowerCase() && !inside(root, realParent)) throw Error("File must stay within the repository.");
  return file;
}
function git(root, args) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true, timeout: 10000 });
  if (result.error || result.status !== 0) throw Error("Git could not inspect the selected repository.");
  return result.stdout;
}
function registerRepository(body) {
  const given = String(body.path || "").trim();
  if (!body.approved) throw Error("Confirm the repository and edit/test scope first.");
  if (!path.isAbsolute(given) || !fs.existsSync(given) || !fs.statSync(given).isDirectory()) throw Error("Enter an existing absolute local folder.");
  const root = fs.realpathSync(given);
  const gitRoot = fs.realpathSync(git(root, ["rev-parse", "--show-toplevel"]).trim());
  if (root.toLowerCase() !== gitRoot.toLowerCase()) throw Error("Select the Git repository root.");
  const files = String(body.editable || "").split(/[\n,]/).map(item => item.trim()).filter(Boolean);
  if (files.length > 40) throw Error("Choose up to 40 editable files per repository.");
  const editable = [...new Set(files.map(file => approvedEditFile(root, file)))];
  const testFile = body.testFile?.trim() ? approvedFile(root, body.testFile) : null;
  const testType = body.testType === "npm" ? "npm" : "node";
  const readOnly = [...new Set(String(body.readOnly || "").split(/[\n,]/).map(item => item.trim()).filter(Boolean).map(file => approvedFile(root, file)))].slice(0, 60);
  if (testType === "npm" && !fs.existsSync(path.join(root, "package.json"))) throw Error("npm test requires a package.json.");
  if (testFile && !/\.(?:[cm]?js)$/i.test(testFile)) throw Error("The test file must be a local Node.js test file.");
  if (testFile && editable.includes(testFile)) throw Error("Keep the verification test outside the edit scope.");
  const requestedPreview = String(body.preview || "index.html").trim();
  let preview = null;
  if (requestedPreview && fs.existsSync(path.join(root, requestedPreview))) {
    preview = approvedFile(root, requestedPreview);
    if (!/\.html?$/i.test(preview)) throw Error("The preview entry must be an HTML file.");
  }
  let previewUrl = null;
  if (String(body.previewUrl || "").trim()) {
    const url = new URL(String(body.previewUrl).trim());
    if (url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname) || !url.port || url.username || url.password) throw Error("Use an http://127.0.0.1:PORT or localhost development server.");
    previewUrl = url.href;
  }
  const name = path.basename(root);
  const repoId = "repo-" + crypto.createHash("sha256").update(root.toLowerCase()).digest("hex").slice(0, 14);
  return { id: repoId, name, root, kind: "repository", editable, readOnly, testFile, testType, preview, previewUrl, createdAt: new Date().toISOString(), revision: 0 };
}
function readableFiles(root, editable, testFile, readOnly = []) {
  const tracked = git(root, ["ls-files", "-z"]).split("\0").filter(Boolean);
  const acceptable = tracked.filter(file => !secretPath(file) && /\.(?:[cm]?[jt]sx?|css|scss|html?|md|txt|py|rs|go|java|cs|json|yaml|yml|toml|sql|sh|ps1|vue|svelte)$/i.test(file));
  return [...new Set([...editable, ...readOnly, testFile, ...acceptable].filter(Boolean))].filter(file => {
    try { approvedFile(root, file); return true; } catch { return false; }
  }).slice(0, 180);
}
function testCommand(project) {
  if (project.kind === "repository" && project.testType === "npm") {
    const npmCli = path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
    if (!fs.existsSync(npmCli)) throw Error("The installed npm CLI was not found.");
    return { command: process.execPath, args: [npmCli, "test"], label: "npm test" };
  }
  const file = project.kind === "repository" ? project.testFile : "page.test.cjs";
  if (!file) return null;
  return { command: process.execPath, args: ["--test", file], label: "node --test " + file };
}
function createRunConfig(project, root, mode, target, model = "qwen3:8b", effort = 1) {
  const policies = [...BASE_POLICIES];
  const permissions = [{ action: "*", resource: "*", effect: "deny" }];
  let cleanup = () => {};
  let redact = value => value;
  const config = {
    model: "ollama/" + model,
    providers: { ollama: { settings: { baseURL: "http://127.0.0.1:11434/v1" }, models: { [model]: { limit: { context: 8192, output: [1280,2048,3584][effort] } } } } },
    policies, permissions
  };
  const env = { ...process.env, OPENCODE_CONFIG_PROJECT_DISABLE: "true", OPENCODE_DISABLE_PROJECT_CONFIG: "true", OPENCODE_CONFIG_DIR: path.join(ROOT, "state", "opencode-config") };
  if (mode === "code") {
    const editable = project.editable || ["index.html", "styles.css"];
    const test = testCommand(project);
    const read = project.kind === "repository" ? readableFiles(root, editable, project.testFile, project.readOnly || []) : [...new Set(["AGENTS.md", "page.test.cjs", ...editable])].filter(file => fs.existsSync(path.join(root, file)));
    permissions.push(...read.map(resource => ({ action: "read", resource, effect: "allow" })));
    permissions.push(...editable.map(resource => ({ action: "edit", resource, effect: "allow" })));
    permissions.push({ action: "glob", resource: "*", effect: "allow" });
    for (const command of [...(project.kind === "repository" ? [] : ["git diff"]), "git status --short", ...(editable.length ? ["git diff -- " + editable.join(" ")] : []), ...(test ? [test.label] : [])]) {
      permissions.push({ action: "shell", resource: command, effect: "allow" });
    }
  } else if (mode === "browser") {
    let allowedOrigin = PREVIEW_ORIGIN;
    if (target?.url) {
      const url = new URL(String(target.url));
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw Error("Use an HTTP or HTTPS URL without credentials.");
      if (url.origin !== PREVIEW_ORIGIN && !target.approved) throw Error("Approve the external browser origin first.");
      allowedOrigin = url.origin;
    } else if (!project.preview && !project.previewUrl && project.kind === "repository") {
      throw Error("This repository has no approved static preview.");
    }
    if (!fs.existsSync(PLAYWRIGHT_CLI)) throw Error("Playwright MCP installation not found.");
    policies.push({ action: "mcp.use", resource: "playwright", effect: "allow" });
    const outputDirectory = path.join(ROOT, "state", "browser-artifacts", crypto.randomUUID());
    fs.mkdirSync(outputDirectory, { recursive: true });
    const command = [process.execPath, PLAYWRIGHT_CLI, "--browser", "firefox", "--headless", "--isolated", "--sandbox", "--allowed-origins", allowedOrigin, "--block-service-workers", "--no-webmcp", "--output-dir", outputDirectory];
    if (target?.login) {
      if (!target.login.approved) throw Error("Explicitly approve the one-time sign-in credentials.");
      const username = String(target.login.username || "");
      const password = String(target.login.password || "");
      if (!username || !password || username.length > 256 || password.length > 256) throw Error("Enter both one-time credential fields.");
      const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "local-workspace-browser-"));
      const configFile = path.join(temporary, "browser-secrets.json");
      fs.writeFileSync(configFile, JSON.stringify({ secrets: { WORKSPACE_USERNAME: username, WORKSPACE_PASSWORD: password } }), { mode: 0o600, flag: "wx" });
      cleanup = () => {
        try { if (fs.existsSync(configFile)) fs.unlinkSync(configFile); } catch {}
        try { fs.rmdirSync(temporary); } catch {}
      };
      const values = [username, password].sort((a, b) => b.length - a.length);
      redact = value => {
        if (typeof value === "string") return values.reduce((text, item) => text.split(item).join("[redacted]"), value);
        if (Array.isArray(value)) return value.map(redact);
        if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, redact(item)]));
        return value;
      };
      command.push("--config", configFile);
    }
    config.mcp = { servers: { playwright: { type: "local", command, codemode: false, timeout: { startup: 45000, catalog: 30000, execution: 120000 } } } };
    permissions.push(...BROWSER_TOOLS.map(tool => ({ action: "playwright_" + tool, resource: "*", effect: "allow" })));
  } else if (mode === "desktop") {
    if (!target?.approved || !target.app || !target.title) throw Error("Approve the exact desktop app and window title first.");
    const operation = target.operation === "type" ? "type" : "click";
    const bounded = { app: String(target.app).trim(), title: String(target.title).trim(), operation };
    if (operation === "click") bounded.button = String(target.button || "").trim();
    else {
      bounded.field = String(target.field || "").trim();
      bounded.text = String(target.text || "");
    }
    if (Object.values(bounded).some(value => !value || value.length > 140)) throw Error("Desktop target fields and approved text must be 1–140 characters.");
    if (/\b(?:chrome|msedge|firefox|brave|opera)\b/i.test(bounded.app)) throw Error("Browser windows are excluded from desktop control; use isolated Playwright.");
    env.LOCAL_WORKSPACE_DESKTOP_TARGET = JSON.stringify(bounded);
    env.LOCAL_WORKSPACE_DESKTOP_SESSION = "workspace-" + crypto.randomBytes(6).toString("hex");
    for (const action of ["snapshot", operation, "verify"]) permissions.push({ action: "shell", resource: "node " + DESKTOP_SCRIPT + " " + action, effect: "allow" });
  } else {
    throw Error("Unknown tool mode.");
  }
  env.OPENCODE_CONFIG_CONTENT = JSON.stringify(config);
  return { config, env, cleanup, redact };
}
function previewEntry(project) {
  return project.kind === "repository" ? project.preview : "index.html";
}
function previewFile(root, project, requested) {
  const entry = previewEntry(project);
  if (!entry) return null;
  const file = requested || entry;
  if (!/\.(?:html?|css|js|png|jpg|jpeg|svg|ico|webp)$/i.test(file)) return null;
  try { return path.join(root, approvedFile(root, file)); } catch { return null; }
}
function editScope(project) {
  return project.editable || ["index.html", "styles.css"];
}
function newFileDiff(root, scope) {
  const tracked = new Set(git(root, ["ls-files", "-z"]).split("\0").filter(Boolean));
  const files = [];
  const blocks = [];
  for (const name of scope) {
    if (tracked.has(name) || !fs.existsSync(path.join(root, name))) continue;
    try {
      const relative = approvedFile(root, name);
      const buffer = fs.readFileSync(path.join(root, relative));
      if (buffer.length > 100000 || buffer.includes(0)) continue;
      const text = buffer.toString("utf8");
      const lines = text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");
      files.push(name);
      blocks.push("diff --git a/" + name + " b/" + name + "\nnew file mode 100644\n--- /dev/null\n+++ b/" + name + "\n@@ -0,0 +1," + lines.length + " @@\n" + lines.map(line => "+" + line).join("\n") + "\n");
    } catch {}
  }
  return { files, diff: blocks.join("") };
}
function cleanupStaleSecrets() {
  const temporaryRoot = fs.realpathSync(os.tmpdir());
  for (const entry of fs.readdirSync(temporaryRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^local-workspace-browser-[A-Za-z0-9]+$/.test(entry.name)) continue;
    const directory = path.join(temporaryRoot, entry.name);
    let resolved;
    try { resolved = fs.realpathSync(directory); } catch { continue; }
    if (!inside(temporaryRoot, resolved)) continue;
    const file = path.join(directory, "browser-secrets.json");
    try { if (fs.existsSync(file) && fs.lstatSync(file).isFile()) fs.unlinkSync(file); } catch {}
    try { fs.rmdirSync(directory); } catch {}
  }
}
module.exports = { approvedEditFile, cleanupStaleSecrets, editScope, newFileDiff, registerRepository, createRunConfig, testCommand, previewFile, previewEntry, DESKTOP_SCRIPT, PREVIEW_ORIGIN };







