import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { collect, githubUrl } from "../apps/web/source.mjs";
import { inspect } from "../apps/web/checks.mjs";
import { runTests } from "../apps/web/isolated.mjs";
const local = (entries) =>
  collect({
    type: "folder",
    files: Object.entries(entries).map(([path, value]) => ({
      path,
      file: new Blob([value]),
    })),
  });
const demo = () =>
  collect({ type: "zip", file: new Blob([readFileSync("dist/checkout.zip")]) });
test("built ZIP runs the real nested TypeScript imports and exposes the bug", async () => {
  const data = await demo(),
    checks = inspect(data);
  assert.equal(data.files.size, 4);
  assert.equal(checks.report.imports, 2);
  assert.equal(checks.report.flagged, 0);
  const rows = await runTests(data, checks);
  assert.deepEqual(
    rows.map((r) => r.status),
    ["pass", "fail", "pass"],
  );
  assert.match(rows[1].detail, /90.*80/);
  for (const method of ["charge", "chargeOnce"]) {
    const [r] = await runTests(data, checks, undefined, {
      method,
      path: "checkout.ts",
      state: { balance: 100, seen: [] },
      request: { amount: 10, id: "P1" },
    });
    assert.equal(JSON.parse(r.first).balance, 90);
    assert.equal(JSON.parse(r.second).balance, method === "charge" ? 80 : 90);
    assert.equal(r.status, method === "charge" ? "fail" : "pass");
  }
});
test("folder import follows nested modules and excludes generated files and common secrets", async () => {
  const data = await local({
    "repo/lib/math.js": "exports.add=(a,b)=>a+b",
    "repo/tests/math.test.js":
      'const {add}=require("../lib/math"); test("sum",()=>expect(add(3,4)).toBe(7))',
    "repo/.env.json": "{}",
    "repo/node_modules/package/index.js": "void 0",
    "repo/secrets.json": "{}",
    "repo/README.md": "test",
  });
  assert.equal(data.files.size, 2);
  assert.equal(data.count, 6);
  const checks = inspect(data);
  assert.equal(checks.report.flagged, 0);
  assert.equal((await runTests(data, checks))[0].status, "pass");
});
test("bad imports and syntax give actionable findings", async () => {
  const data = await local({
    "src/main.ts": 'import thing from "./missing"',
    "notes.json": "{",
    "lib.py": "def xyz(:\n pass",
    "app.yml": "hello: ]",
  });
  const { report: r } = inspect(data);
  assert.equal(r.list.filter((f) => f.issues > 0).length, 4);
  assert.ok(r.findings.some((f) => f.message.includes("./missing")));
});
test("unsafe paths, damaged archives and credential URLs are rejected", async () => {
  assert.equal(githubUrl("https://github.com/example/lib.git"), "example/lib");
  for (const url of [
    "https://github.com/example/lib?access_token=example",
    "https://host.example/a/b",
    "https://github.com/owner/..",
    "https://github.com/owner/lib/tree/main",
  ])
    assert.throws(() => githubUrl(url));
  await assert.rejects(local({ "app/../a.ts": "" }), /Invalid path/);
  await assert.rejects(
    collect({ type: "zip", file: new Blob(["broken zip"]) }),
    /Cannot import ZIP/,
  );
  const bytes = readFileSync("dist/checkout.zip");
  for (let i = 0; (i = bytes.indexOf("checkout/", i)) !== -1; i += 9)
    bytes.write("../other/", i);
  await assert.rejects(
    collect({ type: "zip", file: new Blob([bytes]) }),
    /Invalid path|Unsafe filename/,
  );
});
test("no host capabilities, silent async passes or arbitrary package imports", async () => {
  const data = await local({
    "case.test.js":
      'test("no host",()=>{for(const x of ["fetch","document","process","postMessage","indexedDB","WebSocket"])expect(typeof globalThis[x]).toBe("undefined")}); test("async",async()=>{});require("express")',
  });
  const r = await runTests(data, inspect(data));
  assert.deepEqual(
    r.map((x) => x.status),
    ["pass", "unsupported", "unsupported"],
  );
  assert.match(r[2].detail, /express/);
});
test("distinguishes unsupported native runners from missing local modules", async () => {
  const data = await local({
    "a.test.js": "const engine=await loadEngine()",
    "b.test.js": 'require("./oops")',
    "c.test.js":
      'async function deferred(){await Promise.resolve()} test("sync",()=>expect(true).toBe(true))',
  });
  const r = await runTests(data, inspect(data));
  assert.deepEqual(
    r.map((x) => x.status),
    ["unsupported", "error", "pass"],
  );
  assert.match(r[0].detail, /Top-level await/);
  assert.match(r[1].detail, /oops/);
});
test("runaway suite is interrupted", async () => {
  const data = await local({ "loop.test.js": "while(true){}" });
  const [r] = await runTests(data, inspect(data));
  assert.equal(r.status, "error");
});
