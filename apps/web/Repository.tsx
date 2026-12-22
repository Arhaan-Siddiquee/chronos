import React, { useEffect, useRef, useState } from "react";
import {
  Github,
  FileArchive,
  FolderOpen,
  Download,
  Play,
  ArrowUpRight,
  ShieldCheck,
  Files,
  RefreshCcw,
  X,
} from "lucide-react";
import { project, download } from "./runtime";

const protocols = [
  ["github", "GitHub", Github],
  ["zip", "ZIP archive", FileArchive],
  ["folder", "Folder", FolderOpen],
  ["files", "Files", Files],
] as const;
function Summary({ value, label }: any) {
  return (
    <div>
      <strong>{value}</strong>
      <small>{label}</small>
    </div>
  );
}
function retryJson(v: string) {
  if (v.length > 16000) throw Error("Keep inputs under 16,000 characters.");
  return JSON.parse(v);
}
export function Repository({ open, drop, consume, importFile }: any) {
  const [source, choose] = useState("github"),
    [url, link] = useState(""),
    [ref, pin] = useState(""),
    [state, show] = useState<any>(),
    [results, setTests] = useState<any[]>(),
    [probe, result] = useState<any>(),
    [selected, select] = useState(""),
    [method, change] = useState("charge"),
    [first, initial] = useState('{"balance":100,"seen":[]}'),
    [arg, request] = useState('{"id":"P1","amount":10}'),
    [section, view] = useState("Overview"),
    [error, problem] = useState(""),
    [busy, wait] = useState<any>(),
    [file, preview] = useState<any>(),
    [filter, search] = useState("");
  const worker = useRef<Worker | null>(null),
    timer = useRef<number>(0),
    pick = useRef<HTMLInputElement>(null);
  function clean() {
    clearTimeout(timer.current);
    worker.current?.terminate();
    worker.current = null;
  }
  function reset() {
    clean();
    wait(null);
    show(null);
    preview(null);
    problem("");
    setTests(undefined);
    result(null);
    view("Overview");
    search("");
    select("");
  }
  function send(action: any, label: string) {
    const w = worker.current;
    if (!w) return;
    problem("");
    wait({ label });
    clearTimeout(timer.current);
    timer.current = window.setTimeout(
      () => {
        reset();
        problem(
          "The worker exceeded its time limit. Select a smaller package.",
        );
      },
      action.kind === "read" ? 120000 : 24000,
    );
    w.postMessage(action);
  }
  function start(input: any) {
    reset();
    const w = new Worker("./repository-worker.js", { type: "module" });
    worker.current = w;
    w.onmessage = ({ data }) => {
      if (w !== worker.current) return;
      if (data.progress) {
        wait(data.progress);
        return;
      }
      clearTimeout(timer.current);
      wait(null);
      if (data.error) {
        problem(data.error);
        return;
      }
      if (data.report) {
        const r = data.report;
        show(r);
        const paths = r.list.filter(
          (f: any) =>
            /^[cm]?[jt]sx?$/.test(f.language) && !r.suites.includes(f.path),
        );
        select(
          paths.find((f: any) => f.path.endsWith("checkout.ts"))?.path ||
            paths[0]?.path ||
            "",
        );
      }
      if (data.results) {
        setTests(data.results);
        view("Tests");
      }
      if (data.probe) result(data.probe);
      if (data.preview) preview(data.preview);
      if (data.scenario)
        try {
          open(project(data.scenario));
        } catch (e) {
          problem(String(e));
        }
    };
    w.onerror = (e) => {
      reset();
      problem(
        e.message ||
          "Could not start the project checker. Refresh and try again.",
      );
    };
    send(
      { kind: "read", input },
      input.type === "github" ? "Resolving GitHub commit…" : "Opening project…",
    );
  }
  function files(list: File[], mode: string) {
    if (!list.length) return;
    if (
      mode === "zip" ||
      list.some(
        (f) => f.name.toLowerCase().endsWith(".zip") && !f.webkitRelativePath,
      )
    ) {
      if (list.length !== 1 || !list[0].name.toLowerCase().endsWith(".zip")) {
        problem("Choose one ZIP archive.");
        return;
      }
      choose("zip");
      start({ type: "zip", file: list[0] });
    } else {
      choose(mode);
      start({
        type: mode,
        files: list.map((file) => ({
          file,
          path: file.webkitRelativePath || file.name,
        })),
      });
    }
  }
  useEffect(() => () => clean(), []);
  useEffect(() => {
    if (drop?.length) {
      files(drop, "files");
      consume();
    }
  }, [drop]);
  const scripts =
    state?.list.filter(
      (f: any) =>
        /^[cm]?[jt]sx?$/.test(f.language) && !state.suites.includes(f.path),
    ) || [];
  const filtered =
    state?.list.filter((f: any) =>
      f.path.toLowerCase().includes(filter.toLowerCase()),
    ) || [];
  function testProbe(e: any) {
    e.preventDefault();
    result(null);
    try {
      send(
        {
          kind: "probe",
          probe: {
            path: selected,
            method: method.trim(),
            state: retryJson(first),
            request: retryJson(arg),
          },
        },
        "Delivering the request twice…",
      );
    } catch {
      problem(
        "Enter valid JSON for both fields, up to 16,000 characters each.",
      );
    }
  }
  return (
    <div className="repository">
      <div className="over">
        <i /> Source testing
      </div>
      <h2>Test a project</h2>
      <p>
        Read the source tree, follow imports and run supported tests on the
        files you provide. No scenario file required.
      </p>
      {!state && !busy && (
        <div className="importbox">
          <div className="picktype">
            {protocols.map(([key, title, Icon]) => (
              <button
                key={key}
                className={source === key ? "selected" : ""}
                onClick={() => {
                  choose(key);
                  problem("");
                }}
              >
                <Icon size={17} />
                {title}
              </button>
            ))}
          </div>
          {source === "github" ? (
            <form
              className="reposource"
              onSubmit={(e) => {
                e.preventDefault();
                start({ type: "github", url, ref });
              }}
            >
              <label>
                Public repository URL
                <input
                  required
                  type="url"
                  value={url}
                  onChange={(e) => link(e.target.value)}
                  placeholder="https://github.com/owner/repository"
                />
              </label>
              <label>
                Branch or commit
                <input
                  value={ref}
                  onChange={(e) => pin(e.target.value)}
                  placeholder="Default branch"
                />
              </label>
              <button className="btn primary">
                Import GitHub <ArrowUpRight size={16} />
              </button>
              <small>
                For private repositories, use a ZIP or folder. Never put a token
                in the URL.
              </small>
            </form>
          ) : (
            <div className="pickzone">
              <input
                hidden
                type="file"
                key={source}
                ref={pick}
                aria-label="Project source"
                accept={source === "zip" ? ".zip" : undefined}
                multiple={source !== "zip"}
                {...(source === "folder" ? { webkitdirectory: "" } : {})}
                onChange={(e) => {
                  files(Array.from(e.target.files || []), source);
                  e.target.value = "";
                }}
              />
              <button
                className="btn primary"
                onClick={() => pick.current?.click()}
              >
                <FolderOpen size={16} />
                {source === "zip"
                  ? "Choose ZIP"
                  : source === "folder"
                    ? "Choose folder"
                    : "Choose source files"}
              </button>
              <p>
                {source === "folder"
                  ? "Select the project root to keep subfolder paths."
                  : source === "zip"
                    ? "Choose or drop a project archive up to 32 MiB."
                    : "Select one or more files in one directory. Use Folder for nested projects."}
              </p>
            </div>
          )}
          <div className="privacy">
            <ShieldCheck size={17} />
            Local checks run in this browser. GitHub imports contact GitHub
            directly. Remove secrets before importing.
          </div>
        </div>
      )}
      {!state && !busy && (
        <>
          <div className="tryproject">
            <div>
              <b>Try the checkout project</b>
              <p>
                Four files. One payment retry bug. Download the ZIP, import it
                and select Run tests.
              </p>
            </div>
            <a className="btn" href="./checkout.zip" download>
              <Download size={15} />
              Example ZIP
            </a>
          </div>
          <details>
            <summary>Supported languages and limits</summary>
            <p>
              Syntax checks cover JavaScript, TypeScript, Python, Rust, Java,
              HTML, CSS, JSON, YAML and TOML. Relative import checks cover JS
              and TS. The isolated runner supports synchronous JS and TS tests
              with local dependencies and a small assertion API. Frameworks,
              databases, real servers, third-party dependencies and full build
              commands require the original toolchain.
            </p>
            <p>
              CHRONOS checks up to 180 supported files per GitHub import. ZIP
              and local imports allow 1,500. Limit each source file to 1 MiB and
              total source to 16 MiB. Generated directories, common secret
              files, binaries and other formats are skipped. GitHub rate limits
              may apply.
            </p>
          </details>
          <button className="btn bare" onClick={importFile}>
            Open a single Raft scenario instead
          </button>
        </>
      )}
      {busy && (
        <div role="status" className="importbox statusline">
          <span>{busy.label}</span>
          {busy.total && <progress max={busy.total} value={busy.done} />}
          <button className="btn" onClick={reset}>
            Cancel
          </button>
        </div>
      )}
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      {state && (
        <>
          <div className="tryproject">
            <div>
              <h3>{state.name}</h3>
              <small>
                {state.sha ? (
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={
                      "https://github.com/" + state.name + "/tree/" + state.sha
                    }
                  >
                    Commit {state.sha.slice(0, 12)} ↗
                  </a>
                ) : (
                  "Local source"
                )}{" "}
                · {Math.ceil(state.total / 1024)} KiB
              </small>
            </div>
            <div className="actions">
              <button
                className="btn"
                onClick={() =>
                  download(
                    "project-checks",
                    { ...state, results, probe },
                    true,
                  ).catch((e) => problem(String(e)))
                }
              >
                <Download size={15} />
                Report
              </button>
              <button className="btn" onClick={reset}>
                New import
              </button>
            </div>
          </div>
          <div className="reposummary">
            <Summary value={state.checked} label="Files checked" />
            <Summary value={state.imports} label="Local imports" />
            <Summary value={state.flagged} label="Review items" />
            <Summary value={state.suites.length} label="Test files" />
          </div>
          <div className="switch">
            {["Overview", "Tests", "Retry check", "Source files"].map((x) => (
              <button
                key={x}
                className={x === section ? "active" : ""}
                onClick={() => {
                  view(x);
                  problem("");
                }}
              >
                {x}
              </button>
            ))}
          </div>
          {section === "Overview" && (
            <>
              <p>
                {state.languages
                  .map(([k, n]: any) => k.toUpperCase() + " × " + n)
                  .join("  ·  ")}
              </p>
              <p>{state.tools.join(" · ")}</p>
              <small>
                {state.count - state.checked} of {state.count} files skipped{" "}
                {Object.entries(state.skipped).map(
                  ([k, n]) => " · " + n + " " + k,
                )}
              </small>
              <div className="tryproject">
                <div>
                  <b>
                    {state.suites.length
                      ? "Run the project's test files"
                      : "No matching JS or TS test files"}
                  </b>
                  <p>
                    {state.suites.length
                      ? "Runs supported synchronous cases in a separate QuickJS VM. A syntax check does not establish runtime behavior."
                      : "Review the source checks below. For other stacks, run the native test suite in your development environment."}
                  </p>
                </div>
                {state.suites.length > 0 && (
                  <button
                    disabled={!!busy}
                    className="btn primary"
                    onClick={() =>
                      send({ kind: "tests" }, "Starting isolated tests…")
                    }
                  >
                    <Play size={16} />
                    Run tests
                  </button>
                )}
              </div>
              {scripts.length > 0 && (
                <button className="btn" onClick={() => view("Retry check")}>
                  <RefreshCcw size={16} />
                  Test an exported function
                </button>
              )}
              {state.scenarios.map((path: string) => (
                <button
                  key={path}
                  className="btn"
                  onClick={() =>
                    send({ kind: "scenario", path }, "Opening scenario")
                  }
                >
                  Replay {path}
                </button>
              ))}
              <h3>Source checks</h3>
              {!state.flagged && (
                <p>
                  No parser or relative import findings in the checked files.
                </p>
              )}
              {state.findings.map((f: any, i: number) => (
                <button
                  className="fileline"
                  key={i}
                  onClick={() => {
                    view("Source files");
                    send({ kind: "preview", path: f.path }, "Reading source");
                  }}
                >
                  <code>
                    {f.path} · {f.line}
                  </code>
                  <span>{f.message}</span>
                </button>
              ))}
              {state.flagged > 160 && (
                <small>Showing the first 160 findings.</small>
              )}
            </>
          )}
          {section === "Tests" && (
            <>
              <p>
                Runs local modules in a bounded, isolated VM with a subset of
                node:test, assert and synchronous describe / it / expect. No
                package installs, network, DOM or filesystem. Async cases and
                unsupported dependencies need the native runner. Review test
                output before sharing.
              </p>
              <button
                className="btn primary"
                disabled={!state.suites.length || !!busy}
                onClick={() =>
                  send({ kind: "tests" }, "Running isolated tests…")
                }
              >
                Run tests
              </button>
              {!results && (
                <p>
                  {state.suites.length
                    ? state.suites.join(" · ")
                    : "No supported test files detected."}
                </p>
              )}
              {results && (
                <>
                  <h3>
                    {results.filter((x) => x.status === "pass").length} passed ·{" "}
                    {results.filter((x) => x.status === "fail").length} failed ·{" "}
                    {
                      results.filter(
                        (x) => !["pass", "fail"].includes(x.status),
                      ).length
                    }{" "}
                    errors or unsupported
                  </h3>
                  {results.map((r, i) => (
                    <div className="fileline" key={i}>
                      <span className={"res-" + r.status}>
                        {r.status.toUpperCase()}
                      </span>
                      <div>
                        <b>{r.name}</b>
                        <small>{r.path}</small>
                        {r.detail && <p>{r.detail}</p>}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
          {section === "Retry check" && (
            <>
              <p>
                Choose an exported JS or TS function with the signature{" "}
                <code>(state, request) → nextState</code>. CHRONOS calls it
                twice with the same request and checks if the second call
                changes the returned state. Use this only for operations
                intended to be idempotent.
              </p>
              {!scripts.length ? (
                <p>No supported source modules.</p>
              ) : (
                <form
                  className="retryedit"
                  onSubmit={testProbe}
                  onChange={() => result(null)}
                >
                  <label>
                    Source module
                    <select
                      value={selected}
                      onChange={(e) => select(e.target.value)}
                    >
                      {scripts.map((f: any) => (
                        <option key={f.path}>{f.path}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Export name
                    <input
                      required
                      value={method}
                      onChange={(e) => change(e.target.value)}
                    />
                  </label>
                  <label>
                    Initial state
                    <textarea
                      value={first}
                      onChange={(e) => initial(e.target.value)}
                    />
                  </label>
                  <label>
                    Request
                    <textarea
                      value={arg}
                      onChange={(e) => request(e.target.value)}
                    />
                  </label>
                  <button className="btn primary" disabled={!!busy}>
                    Run retry check
                  </button>
                </form>
              )}
              {probe && (
                <div>
                  <h3 className={"res-" + probe.status}>
                    {probe.status.toUpperCase()} · {probe.detail}
                  </h3>
                  {probe.first && (
                    <>
                      <small>First response</small>
                      <pre>{probe.first}</pre>
                      <small>After retry</small>
                      <pre>{probe.second}</pre>
                    </>
                  )}
                </div>
              )}
            </>
          )}
          {section === "Source files" && (
            <>
              <p>
                Read-only preview of the first 16,000 characters of each
                imported file.
              </p>
              {file && (
                <div>
                  <button className="btn" onClick={() => preview(null)}>
                    <X size={15} />
                    Close {file.path}
                  </button>
                  <pre>{file.text}</pre>
                </div>
              )}
              <input
                type="search"
                placeholder="Filter paths"
                value={filter}
                onChange={(e) => search(e.target.value)}
              />
              {filtered.map((x: any) => (
                <button
                  key={x.path}
                  className="fileline"
                  onClick={() => {
                    send({ kind: "preview", path: x.path }, "Reading source");
                    document.querySelector(".repository")?.scrollIntoView();
                  }}
                >
                  <code>{x.path}</code>
                  <span>
                    {x.issues} findings{" "}
                    {x.dependencies.length
                      ? " · imports " + x.dependencies.join(", ")
                      : ""}
                  </span>
                </button>
              ))}
            </>
          )}
        </>
      )}
    </div>
  );
}
