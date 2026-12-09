import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "..");

test("index.html loads runtime config before the app bundle", () => {
  const html = readFileSync(path.join(root, "src", "index.html"), "utf8");
  assert.equal(html.includes('<script src="./config.js"></script>'), true);
  assert.equal(html.indexOf('config.js') < html.indexOf('app.js'), true);
  assert.equal(html.includes("<title>Obliq</title>"), true);
});

test("app.js references slug routes and invite capabilities", () => {
  const app = readFileSync(path.join(root, "src", "app.js"), "utf8");
  assert.equal(app.includes('/rooms/by-slug/'), true);
  assert.equal(app.includes('X-Oblique-Invite'), true);
  assert.equal(app.includes('apply-suggestion'), true);
});

test("app.js exposes creator auth entry copy and registration code gating", () => {
  const app = readFileSync(path.join(root, "src", "app.js"), "utf8");
  assert.equal(app.includes('Continue with Google'), true);
  assert.equal(app.includes('Continue with email'), true);
  assert.equal(app.includes('Registration code'), true);
  assert.equal(app.includes('Restored ${previewSessionLabel().toLowerCase()} session.'), true);
});
