import { loadEngine } from "../apps/web/engine.mjs";
import fs from "node:fs";
const engine = await loadEngine(
  fs.readFileSync("target/wasm32-unknown-unknown/release/chronos_engine.wasm"),
);
let examples = engine({ mode: "examples" });
for (const { name, config } of examples) {
  const r = engine({ config });
  let b = engine({ config: { ...config, bug: "none" } });
  console.log(
    name,
    r.events.length,
    r.issues.map((i) => i.kind).slice(0, 3),
    r.linear,
    r.convergence,
    r.metrics.replies,
    "fixed",
    b.issues.length,
    b.linear,
    b.convergence,
    r.events.filter((e) => e.kind == "leader").map((x) => [x.to, x.at]),
  );
}
