import { collect } from "./source.mjs";
import { inspect } from "./checks.mjs";
import { runTests } from "./isolated.mjs";
let data, checks;
function progress(label, done, total) {
  postMessage({ progress: { label, done, total } });
}
self.onmessage = async ({ data: action }) => {
  try {
    if (action.kind === "read") {
      data = await collect(action.input, progress);
      checks = inspect(data, progress);
      postMessage({ report: checks.report });
    } else if (action.kind === "tests" || action.kind === "probe") {
      const results = await runTests(data, checks, progress, action.probe);
      postMessage(
        action.kind === "probe" ? { probe: results.at(-1) } : { results },
      );
    } else if (action.kind === "scenario") {
      postMessage({ scenario: data.files.get(action.path) });
    } else if (action.kind === "preview") {
      postMessage({
        preview: {
          path: action.path,
          text: data.files.get(action.path).slice(0, 16000),
        },
      });
    }
  } catch (e) {
    postMessage({ error: String(e.message || e).slice(0, 360) });
  }
};
