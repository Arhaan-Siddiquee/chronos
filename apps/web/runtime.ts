export const native = (window as any).__TAURI__;
export const invoke = native?.core.invoke;
export const site = "https://chronos-raft-lab.divinejelly32768.chatgpt.site";
export const api =
  typeof CHRONOS_API === "string"
    ? CHRONOS_API
    : "https://chronos-raft-api.onrender.com";
declare const CHRONOS_API: string;
export const version = "0.1.0";
export const defaults = {
  profile: "Balanced",
  workers: 2,
  mem: 256,
  limit: 50000,
  quota: 128,
  checkpoint: 100,
  theme: "dark",
  notify: false,
  motion: !matchMedia("(prefers-reduced-motion: reduce)").matches,
  retention: 12,
  cpu: 75,
};
export let options = {
  ...defaults,
  ...JSON.parse(localStorage.getItem("prefs") || "{}"),
};
export function prefs(next: any) {
  Object.assign(options, next);
  localStorage.setItem("prefs", JSON.stringify(options));
}
let active = new Set<Worker>();
export function cancel() {
  active.forEach((w) => {
    w.dispatchEvent(new ErrorEvent("error", { message: "Cancelled" }));
    w.terminate();
  });
  active.clear();
  if (native) invoke("cancel");
}
export async function execute(config?: any, mode = "run", target = "local") {
  const data = { config, mode };
  if (target === "cloud") return remote("/v1/run", config, undefined, 70000);
  if (native) {
    let raw =
      target === "processes"
        ? await invoke("processes", { config: JSON.stringify(config) })
        : await invoke("compute", {
            data: JSON.stringify(data),
            workers: options.workers,
            limit: options.limit,
            mem: options.mem,
          });
    return JSON.parse(raw);
  }
  return new Promise<any>((resolve, reject) => {
    const w = new Worker("./worker.js", { type: "module" });
    active.add(w);
    function end() {
      w.terminate();
      active.delete(w);
    }
    w.onmessage = (e) => {
      end();
      e.data.error ? reject(Error(e.data.error)) : resolve(e.data.ok);
    };
    w.onerror = (e) => {
      end();
      reject(Error(e.message || "Worker failed"));
    };
    w.postMessage(data);
  });
}
export async function remote(
  path: string,
  data?: any,
  method?: string,
  timeout = 60000,
) {
  const token = sessionStorage.getItem("session");
  const r = await fetch(api + path, {
    method: method || (data ? "POST" : "GET"),
    headers: {
      ...(token ? { authorization: "Bearer " + token } : {}),
      ...(data ? { "content-type": "application/json" } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(timeout),
  });
  if (!native && r.status === 401 && token && !path.includes("/auth/")) {
    clearSession();
    window.dispatchEvent(new Event("signedout"));
  }
  if (r.status === 502 || r.status === 504)
    throw Error("Cloud service is starting. Retry in a few seconds.");
  const body = await r.text();
  let v;
  try {
    v = JSON.parse(body);
  } catch {
    throw Error(body.slice(0, 180) || "API unavailable");
  }
  if (!r.ok) throw Error(v.error || r.statusText);
  return v;
}
async function record(key: string, body?: string) {
  if (native)
    return invoke("store", { key, body: body ?? null, quota: options.quota });
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const o = indexedDB.open(
      "chronos-user-" + sessionStorage.getItem("uid"),
      1,
    );
    o.onupgradeneeded = () => o.result.createObjectStore("data");
    o.onsuccess = () => resolve(o.result);
    o.onerror = () => reject(o.error);
  });
  try {
    return await new Promise<any>((resolve, reject) => {
      const tx = db.transaction(
          "data",
          body === undefined ? "readonly" : "readwrite",
        ),
        s = tx.objectStore("data"),
        q = body === undefined ? s.get(key) : s.put(body, key);
      tx.oncomplete = () => resolve(q.result);
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export async function read(key: string, fallback: any) {
  let v = await record(key);
  return v ? JSON.parse(v) : fallback;
}
export async function save(key: string, value: any) {
  await record(key, JSON.stringify(value));
}
export async function download(name: string, value: any, report = false) {
  const data = JSON.stringify(value);
  if (native) return invoke("save_file", { data, report });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([data], { type: "application/octet-stream" }),
  );
  a.download = name + (report ? ".json" : ".chronos");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function project(raw: string) {
  if (raw.length > 16777216) throw Error("File exceeds 16 MiB");
  const p = JSON.parse(raw);
  if (!p || typeof p !== "object" || Array.isArray(p))
    throw Error("Project must be a JSON object");
  if (p.format && p.format !== "chronos/1")
    throw Error("Unsupported project format");
  if (
    p.engine &&
    p.engine !== version &&
    !confirm(
      "Engine version differs. Replay only the configuration on this version?",
    )
  )
    throw Error("Import cancelled");
  const config = p.config || p;
  if (
    !Array.isArray(config.actions) ||
    !Number.isInteger(config.nodes) ||
    !Number.isInteger(config.seed)
  )
    throw Error("Expected nodes, seed and scheduled actions");
  return {
    name: String(p.name || "Imported project").slice(0, 90),
    config,
    progress:
      p.engine === version && Number.isInteger(p.progress) ? p.progress : 0,
    marks: Array.isArray(p.marks)
      ? p.marks.filter(Number.isSafeInteger).slice(0, 512)
      : [],
  };
}
export const fields = [
  "seed",
  "nodes",
  "duration",
  "latency",
  "jitter",
  "loss",
  "heartbeat",
  "election",
  "snapshot",
  "convergence",
];
export const faults =
  "crash restart isolate heal cut connect pause clock diskFail diskFull tornWrite diskDelay reorderWrite loseTail walCorrupt snapshotCorrupt bitFlip loss delay duplicate reorder bandwidth exhaust".split(
    " ",
  );
export const bugs =
  "none retry stale doubleVote unsafeAck uncheckedWal uncheckedSnapshot replica blindCas".split(
    " ",
  );
export const ops = ["put", "add", "get", "cas"];
export const fmt = (n: number) => n.toLocaleString("en-US");
export const estimate = (c: any) =>
  Math.ceil(
    ((c.duration / c.heartbeat) * (2 * c.nodes - 1) +
      c.actions.length * (4 * c.nodes - 3) +
      c.nodes * 3) *
      1.1,
  );
export function states(c: any, events: any[]) {
  let a = Array.from({ length: c.nodes }, (_, i) => ({
    id: i + 1,
    role: "follower",
    up: true,
    paused: false,
    isolated: false,
    kv: c.initial,
    term: 0,
    last: 0,
    commit: 0,
    base: 0,
  }));
  const frames = [a.slice()];
  function patch(a: any[], e: any) {
    if (e.message?.op === "heal")
      for (let i = 0; i < a.length; i++) a[i] = { ...a[i], isolated: false };
    if (e.state) a[e.to - 1] = e.state;
  }
  events.forEach((e, i) => {
    patch(a, e);
    if ((i + 1) % 128 === 0) frames.push(a.slice());
  });
  return (i: number) => {
    const k = Math.floor(i / 128),
      a = frames[k].slice();
    for (let j = k * 128; j < i; j++) patch(a, events[j]);
    return a;
  };
}

export function clearSession() {
  for (const k of ["session", "email", "uid"]) sessionStorage.removeItem(k);
}
