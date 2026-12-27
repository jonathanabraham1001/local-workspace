const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
test("page has a document title", () => assert.match(html, /<title>[^<]+<\/title>/i));
test("page includes a primary heading", () => assert.match(html, /<h1(?:\s[^>]*)?>[\s\S]*?<\/h1>/i));
test("page has a body", () => assert.match(html, /<body(?:\s[^>]*)?>[\s\S]*?<\/body>/i));
