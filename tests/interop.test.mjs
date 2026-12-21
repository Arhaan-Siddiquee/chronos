import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadEngine } from "../apps/web/engine.mjs";
const run = await loadEngine(readFileSync("dist/engine.wasm"));
const exe =
  process.platform === "win32"
    ? "target/release/chronos.exe"
    : "target/release/chronos";
const demos = run({ mode: "examples" });
test("twelve examples", () => assert.equal(demos.length, 12));
for (const [i, d] of demos.entries())
  test("WASM / native " + d.name, () =>
    assert.deepEqual(
      run({ config: d.config }),
      JSON.parse(execFileSync(exe, ["run", String(i + 1)])),
    ),
  );
test("process recovery and persistence", () => {
  const tmp = mkdtempSync(join(tmpdir(), "chronos-"));
  try {
    const local = JSON.parse(
      execFileSync(exe, ["local", "1", join(tmp, "cluster")]),
    );
    assert.deepEqual(local, run({ config: demos[0].config }));
    assert.ok(readFileSync(join(tmp, "cluster", "node-3.wal")).length > 0);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
test("import guards", () =>
  assert.throws(() => run({ config: { nodes: 9000 } })));
