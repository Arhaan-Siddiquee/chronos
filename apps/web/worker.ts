import { loadEngine } from "./engine.mjs";
const ready = fetch("./engine.wasm")
  .then((r) => r.arrayBuffer())
  .then(loadEngine);
self.onmessage = async ({ data }) => {
  try {
    let run = await ready;
    postMessage({ ok: run(data) });
  } catch (e) {
    postMessage({ error: String(e) });
  }
};
