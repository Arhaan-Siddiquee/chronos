import React, {
  useState as use,
  useEffect as effect,
  useRef,
  useMemo,
} from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ArrowRight,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  Download,
  Monitor,
  Cloud,
  BookOpen,
  Activity,
  Plus,
  Upload,
  Code2,
  FolderOpen,
  Settings,
  Workflow,
  BarChart3,
  History,
  GitBranch,
  PanelRight,
  Maximize,
  Save,
  ChevronRight,
  Search,
  ShieldCheck,
  Sun,
  Moon,
  Bookmark,
  Zap,
  Check,
  TriangleAlert,
  GitCompare,
  Network as NetIcon,
  FlaskConical,
  X,
  Menu,
  ChevronDown,
  UserRound,
  SquareTerminal,
  ChevronLeft,
  Copy,
  Trash2,
  PauseCircle,
  StepBack,
  StepForward,
  Box,
  Link2,
} from "lucide-react";
import {
  native,
  clearSession,
  invoke,
  options,
  prefs,
  cancel,
  execute,
  remote,
  version,
  site,
  read,
  save,
  download,
  project,
  estimate,
  fmt,
  states,
  fields,
  ops,
  bugs,
  faults,
} from "./runtime";
import { Network } from "./network";
import { Repository } from "./Repository";
import "./style.css";

const go = (page: string) => (location.hash = page);
const page = () => location.hash.slice(1) || (native ? "projects" : "home");
const num = (v: number) => String(v).padStart(2, "0");
const error = (e: any) => String(e?.message ?? e);
const names: any = {
  latency: "Link latency · ms",
  duration: "Duration · ms",
  heartbeat: "Heartbeat · ms",
  election: "Election min · ms",
  loss: "Packet loss · %",
  jitter: "Jitter · ms",
  snapshot: "Snapshot interval",
  convergence: "Recovery bound · ms",
  nodes: "Replicas",
  seed: "Seed",
};
const repo = "https://github.com/Arhaan-Siddiquee/chronos";
const tabs: any[] = [
  ["projects", "Projects", FolderOpen],
  ...(!native ? [["import", "Test code", Code2]] : []),
  ["lab", "Playground", NetIcon],
  ["builder", "Builder", Workflow],
  ["campaigns", "Campaigns", FlaskConical],
  ["reports", "Verification", ShieldCheck],
  ["compare", "Compare", GitCompare],
  ["docs", "Docs", BookOpen],
  ["download", "Desktop", Monitor],
  ["settings", "Settings", Settings],
  ["account", "Account", UserRound],
];
function Btn({ icon: I, children, className = "", ...props }: any) {
  return (
    <button {...props} className={"btn " + className}>
      {I && <I size={16} aria-hidden />}
      {children}
    </button>
  );
}
function Brand() {
  return (
    <a className="brand" href="#home">
      <img src="./mark.svg" width="34" alt="" />
      CHRONOS
    </a>
  );
}
function Title({ label, children, right }: any) {
  return (
    <div className="title">
      <div>
        <div className="over">{label}</div>
        <h2>{children}</h2>
      </div>
      <div className="actions">{right}</div>
    </div>
  );
}
function Metric({ label, value }: any) {
  return (
    <div className="metric">
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
  );
}
function Tag({ children }: any) {
  return <span className="tag">{children}</span>;
}
function App() {
  const [route, setRoute] = use(page),
    [menu, setMenu] = use(false),
    [theme, setTheme] = use(options.theme),
    [demos, setDemos] = use<any[]>([]),
    [run, setRun] = use<any>(),
    [base, setBase] = use<any>(),
    [at, setAt] = use(0),
    [playing, play] = use(false),
    [speed, speedSet] = use(1),
    [focus, select] = use(3),
    [marks, mark] = use<number[]>([]),
    [busy, wait] = use(""),
    [notice, say] = use(""),
    [projects, library] = use<any[]>([]),
    [drop, setDrop] = use<File[]>([]),
    [target, mode] = use("local"),
    [campaign, update] = use<any>(),
    [hist, history] = use<any[]>([]),
    [session, login] = use(sessionStorage.getItem("email") || ""),
    [reduced, reduction] = use<any>(),
    [popup, modal] = use(""),
    [ready, loaded] = use(false);
  const seq = useRef(0),
    input = useRef<HTMLInputElement>(null),
    timer = useRef<any>(null),
    start = useRef<any>(null);
  const cfg = run?.config,
    r = run?.result,
    events = r?.events ?? [],
    max = events.length,
    cursor = Math.min(at, max),
    e = events[cursor - 1],
    time = e?.at ?? 0;
  const frame = useMemo(() => (run ? states(cfg, events) : () => []), [run]),
    nodes = frame(cursor);
  const current = nodes.find((n) => n.id === focus) || nodes[0],
    leader = nodes
      .filter((n) => n.up && !n.paused && n.role === "leader")
      .sort((a, b) => b.term - a.term)[0];
  const trace = () => ({
    format: "chronos/1",
    name: run.name,
    config: cfg,
    engine: version,
    progress: cursor,
    marks,
  });
  function notify(s: string) {
    say(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => say(""), 5800);
  }
  async function safe(f: any) {
    try {
      return await f();
    } catch (err) {
      notify(error(err));
    }
  }
  function move(i: number, p = false) {
    play(p);
    setAt(Math.max(0, Math.min(max, i)));
  }
  async function launch(item: any, where?: string, params: any = {}) {
    const id = ++seq.current;
    const dest = where || target;
    wait(
      dest === "cloud"
        ? "Contacting Render · a cold start may take a minute…"
        : dest === "processes"
          ? "Starting isolated replicas…"
          : "Executing Rust simulation…",
    );
    play(false);
    try {
      const tick = performance.now();
      if (
        !Number.isInteger(item.config.nodes) ||
        !Array.isArray(item.config.actions) ||
        !Number.isInteger(item.config.seed)
      )
        throw Error("Supply nodes, seed and an actions array");
      const result = await execute(item.config, "run", dest);
      if (seq.current !== id) return;
      const elapsed = performance.now() - tick;
      const data = {
        name: item.name || "Untitled",
        config: { ...demos[0]?.config, ...item.config },
        result,
        elapsed,
        dest,
      };
      if (params.branch && run) setBase(run);
      else if (!params.keep) setBase(undefined);
      setRun(data);
      select(Math.min(3, item.config.nodes));
      mark(item.marks || []);
      reduction(undefined);
      modal("");
      let idx = Math.min(
        Math.max(0, params.play ? 0 : (item.progress ?? 0)),
        result.events.length,
      );
      if (params.time != null)
        idx = result.events.filter((x: any) => x.at <= params.time).length;
      setAt(idx);
      play(!!params.play && options.motion);
      mode(dest);
      if (params.page) go(params.page);
      if (!result.complete)
        notify(result.reason + " · export, reduce duration or use Desktop");
      if (!params.preview) {
        const entry = {
          name: data.name,
          config: data.config,
          marks: item.marks || [],
          progress: 0,
          dest,
          elapsed,
          summary: {
            issues: result.issues.map((x: any) => x.kind),
            events: result.events.length,
            metrics: result.metrics,
            linear: result.linear,
          },
          date: new Date().toISOString(),
        };
        const next = [entry, ...hist].slice(0, options.retention);
        history(next);
        await save("history", next);
      }
    } catch (err) {
      if (seq.current === id) {
        notify(error(err));
        if (dest === "cloud") modal("limits");
      }
    } finally {
      if (seq.current === id) wait("");
    }
  }
  function open(item: any) {
    launch(item, "local", { page: "lab", play: false });
  }
  async function incoming(p: any) {
    if (p?.token) {
      if (
        !confirm(
          "Redeem this one-time CHRONOS transfer and open its configuration?",
        )
      )
        return;
      const result = await remote("/v1/redeem", { token: p.token });
      open(project(JSON.stringify(result)));
    } else if (p?.data) open(project(p.data));
  }
  async function upload(f?: File) {
    if (!f) return;
    if (f.size > 16777216) throw Error("File too large. Limit is 16 MiB.");
    open(project(await f.text()));
  }
  function receive(files: File[]) {
    if (!files.length) return;
    if (
      files.length === 1 &&
      /\.(?:chronos|json)$/i.test(files[0].name) &&
      route !== "import"
    )
      safe(() => upload(files[0]));
    else {
      setDrop(files);
      go("import");
    }
  }
  function importFile() {
    if (native)
      safe(async () => {
        const s = await invoke("open_file");
        if (s) open(project(s));
      });
    else input.current?.click();
  }
  effect(() => {
    const hash = () => {
      setRoute(page());
      setMenu(false);
      modal("");
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", hash);
    safe(async () => {
      let list = await execute(undefined, "examples");
      setDemos(list);
      let old = await read("resume", null);
      start.current = old;
      library(await read("projects", []));
      history(await read("history", []));
      update(await read("campaign", null));
      let demo = list[0];
      if (page() === "home")
        demo = {
          ...demo,
          config: {
            ...demo.config,
            actions: demo.config.actions.filter(
              (a: any) => ops.includes(a.op) && a.id !== "T2",
            ),
            duration: 4600,
          },
          progress: 35,
        };
      await launch(page() !== "home" && old ? old : demo, "local", {
        preview: true,
        play: page() === "home" || !old,
      });
      loaded(true);
      const pick = sessionStorage.getItem("example");
      if (!native && pick && page() === "lab") {
        sessionStorage.removeItem("example");
        if (list[Number(pick)])
          await launch(list[Number(pick)], "local", {
            play: true,
            page: "lab",
          });
      }
      if (native) {
        native.event.listen("incoming", (e: any) =>
          safe(() => incoming(e.payload)),
        );
        await incoming(await invoke("initial"));
      }
    });
    return () => removeEventListener("hashchange", hash);
  }, []);
  effect(() => {
    document.documentElement.dataset.theme = theme;
    prefs({ theme });
  }, [theme]);
  effect(() => {
    if (!ready || !run || route !== "lab") return;
    safe(() => save("resume", trace()));
    start.current = trace();
  }, [
    playing,
    run,
    playing ? Math.floor(cursor / options.checkpoint) : cursor,
    marks,
    ready,
    route,
  ]);
  effect(() => {
    if (!playing || !r || !["lab", "home"].includes(route)) return;
    const t = setInterval(
      () =>
        setAt((i) => {
          if (i >= max) {
            if (route === "home") return 0;
            play(false);
            return i;
          }
          return Math.min(max, i + Math.max(1, Math.round(speed * 2)));
        }),
      speed < 1 ? 120 : route === "home" ? 95 : 60,
    );
    return () => clearInterval(t);
  }, [playing, route, run, speed]);
  effect(() => {
    const key = (event: KeyboardEvent) => {
      if (
        /INPUT|TEXTAREA|SELECT/.test((event.target as HTMLElement).tagName) ||
        route !== "lab" ||
        popup
      )
        return;
      if (event.key === " ") {
        event.preventDefault();
        cursor === max ? move(0, true) : play(!playing);
      }
      if (event.key === "ArrowLeft") move(cursor - 1);
      if (event.key === "ArrowRight") move(cursor + 1);
      if (event.key === "b") toggleMark();
      if (event.key === "f") full();
    };
    window.addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });
  function full() {
    if (document.fullscreenElement) document.exitFullscreen();
    else
      document.documentElement
        .requestFullscreen?.()
        .catch(() => notify("Fullscreen is unavailable here."));
  }
  function toggleMark() {
    mark(
      marks.includes(cursor)
        ? marks.filter((x) => x !== cursor)
        : [...marks, cursor].sort((a, b) => a - b),
    );
  }
  async function storeProject(name = run.name) {
    if (!name?.trim()) return;
    const p = {
      ...trace(),
      name: name.trim().slice(0, 90),
      date: new Date().toISOString(),
    };
    const next = [p, ...projects.filter((x: any) => x.name !== p.name)];
    await save("projects", next);
    library(next);
    setRun({ ...run, name: p.name });
    modal("");
    notify("Saved locally · " + p.name);
  }
  function inject(a: any, home = false) {
    const when = Math.min(cfg.duration, Math.max(1, a.at));
    const actions = [...cfg.actions, { ...a, at: when }].sort(
      (x: any, y: any) => x.at - y.at,
    );
    launch(
      {
        name: run.name + " · branch",
        config: {
          ...cfg,
          actions,
          duration: Math.max(cfg.duration, when + 1000),
        },
      },
      target,
      { branch: true, play: true, time: when - 1, page: home ? "lab" : "lab" },
    );
  }
  function demo(i: number) {
    launch(demos[i], "local", { play: true, page: "lab" });
  }
  function showLab() {
    if (!demos.length) return;
    if (!run || route === "home") demo(0);
    else go("lab");
  }
  function themeButton() {
    return (
      <Btn
        className="bare"
        icon={theme === "dark" ? Sun : Moon}
        title="Toggle theme"
        aria-label="Toggle theme"
        onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      />
    );
  }
  function compare() {
    let next = {
      name:
        cfg.bug === "none" ? "No injected faults" : "Corrected · " + cfg.bug,
      config: {
        ...cfg,
        bug: "none",
        actions:
          cfg.bug === "none"
            ? cfg.actions.filter((a: any) => ops.includes(a.op))
            : cfg.actions,
      },
    };
    launch(next, target, { branch: true, page: "compare" });
  }
  async function minimize() {
    wait("Reducing actions and replaying each candidate…");
    try {
      const m = await execute(cfg, "minimize");
      reduction(m);
    } finally {
      wait("");
    }
  }
  const props: any = {
    route: route,
    run,
    cfg,
    r,
    events,
    max,
    cursor,
    move,
    e,
    time,
    nodes,
    leader,
    current,
    select,
    focus,
    frame,
    playing,
    play,
    speed,
    speedSet,
    marks,
    toggleMark,
    full,
    demos,
    demo,
    inject,
    compare,
    target,
    mode,
    launch,
    base,
    setBase,
    projects,
    library,
    hist,
    campaign,
    update,
    notify,
    safe,
    modal,
    storeProject,
    open,
    trace,
    importFile,
    minimize,
    reduced,
    session,
    login,
    start,
    showLab,
    theme,
    setTheme,
  };
  const nav = (
    <nav>
      <Brand />
      <div className={"links " + (menu ? "shown" : "")}>
        <a href="#projects">Experiments</a>
        <a href="#docs">Documentation</a>
        <a href="#download">Desktop</a>
        <a href={repo} target="_blank" rel="noreferrer">
          GitHub <ArrowUpRight size={14} />
        </a>
      </div>
      <div className="actions">
        {themeButton()}
        <Btn className="primary" onClick={showLab}>
          Launch playground <ArrowUpRight size={16} />
        </Btn>
        <Btn
          className="mobile"
          icon={Menu}
          title="Menu"
          onClick={() => setMenu(!menu)}
        />
      </div>
    </nav>
  );
  const sitePage = ["home", "docs", "download"].includes(route);
  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!native) receive(Array.from(e.dataTransfer.files));
      }}
    >
      <input
        hidden
        type="file"
        ref={input}
        aria-label="Scenario file"
        accept=".chronos,.json"
        onChange={(e) => {
          safe(() => upload(e.target.files?.[0]));
          e.target.value = "";
        }}
      />
      {sitePage ? (
        <>
          {nav}
          {route === "home" ? (
            <Home {...props} />
          ) : route === "docs" ? (
            <Docs {...props} />
          ) : (
            <DownloadPage />
          )}
          <footer>
            <Brand />
            <span>Engine v{version}</span>
            <a href="#docs">Documentation</a>
            <a href="#account">Account</a>
            <a href={repo}>Private repository ↗</a>
          </footer>
        </>
      ) : (
        <>
          <div className="appbar">
            <Brand />
            <span className="crumb">/</span>
            <a href="#projects" className="ellipsis">
              {route === "import" ? "Experiments" : run?.name || "Workspace"}
            </a>
            <div className="spacer" />
            <div className="actions">
              {route === "import" ? (
                themeButton()
              ) : (
                <>
                  {" "}
                  <select
                    aria-label="Execution environment"
                    value={target}
                    onChange={(e) => mode(e.target.value)}
                  >
                    <option value="local">
                      {native ? "Native Rust" : "Browser · WASM"}
                    </option>
                    <option value="cloud">Cloud · Render</option>
                    {native && (
                      <option value="processes">Local processes</option>
                    )}
                  </select>
                  {themeButton()}
                  <Btn icon={Save} onClick={() => modal("save")}>
                    Save
                  </Btn>
                  <Btn
                    className="primary"
                    icon={Play}
                    disabled={!run || !!busy}
                    onClick={() =>
                      launch(run, target, { play: true, page: "lab" })
                    }
                  >
                    Run
                  </Btn>
                </>
              )}
            </div>
          </div>
          <div className="shell">
            <aside>
              {tabs.map(([k, label, I]) => (
                <a
                  href={"#" + k}
                  key={k}
                  className={route === k ? "active" : ""}
                  title={label}
                >
                  <I size={19} />
                  <span>{label}</span>
                </a>
              ))}
            </aside>
            <main className={route === "lab" ? "lab" : "sheet"}>
              {!native && (
                <div hidden={route !== "import"}>
                  <Repository
                    open={open}
                    drop={drop}
                    consume={() => setDrop([])}
                    importFile={importFile}
                  />
                </div>
              )}
              {route === "import" && !native ? null : !run ? (
                <p>Loading Rust engine…</p>
              ) : route === "lab" ? (
                <Lab {...props} />
              ) : route === "builder" ? (
                <Builder {...props} />
              ) : route === "reports" ? (
                <Reports {...props} />
              ) : route === "compare" ? (
                <Compare {...props} />
              ) : route === "campaigns" ? (
                <Campaign {...props} />
              ) : route === "account" ? (
                <Account {...props} />
              ) : route === "settings" ? (
                <Preferences {...props} />
              ) : (
                <Projects {...props} />
              )}
            </main>
          </div>
        </>
      )}
      {popup && run && (
        <div className="shade" onMouseDown={() => modal("")}>
          <div
            role="dialog"
            aria-modal="true"
            className="modal"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <Btn
              className="close bare"
              icon={X}
              title="Close"
              onClick={() => modal("")}
            />
            {popup === "save" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  safe(() =>
                    storeProject(new FormData(e.currentTarget).get("title")),
                  );
                }}
              >
                <h3>Save local project</h3>
                <p>
                  Use a new name to keep a separate copy. An existing name
                  replaces that copy.
                </p>
                <input
                  maxLength={90}
                  name="title"
                  autoFocus
                  required
                  defaultValue={run.name}
                />
                <div className="actions">
                  <Btn className="primary" icon={Save}>
                    Save locally
                  </Btn>
                  <Btn
                    type="button"
                    onClick={() =>
                      safe(() =>
                        download("experiment", { ...trace(), report: r }),
                      )
                    }
                  >
                    Export .chronos
                  </Btn>
                </div>
              </form>
            ) : popup === "limits" ? (
              <>
                <h3>Cloud execution unavailable</h3>
                <p>
                  Render may be waking up, or the workload may exceed 15 nodes,
                  128 actions, 20 virtual seconds or the event budget. Your
                  current trace is preserved.
                </p>
                <div className="actions">
                  <Btn onClick={() => go("builder")}>Reduce workload</Btn>
                  <Btn onClick={() => go("download")}>Get Desktop</Btn>
                  <Btn
                    onClick={() => safe(() => download("experiment", trace()))}
                  >
                    Export
                  </Btn>
                </div>
              </>
            ) : (
              <ActionForm {...props} txn={popup === "txn"} />
            )}
          </div>
        </div>
      )}
      {busy && (
        <div className="busy" role="status">
          <span className="spinner" />
          {busy}
          <Btn
            onClick={() => {
              seq.current++;
              cancel();
              wait("");
            }}
          >
            Cancel
          </Btn>
        </div>
      )}
      {notice && (
        <div role="alert" className="toast" onClick={() => say("")}>
          {notice}
        </div>
      )}
    </div>
  );
}
function Home({
  run,
  r,
  nodes,
  leader,
  events,
  cursor,
  move,
  playing,
  play,
  e,
  inject,
  showLab,
  demos,
  demo,
  cfg,
  launch,
  select,
}: any) {
  return (
    <div className="landing">
      <section className="hero">
        <div className="copy">
          <div className="over">
            <i /> Distributed systems lab
          </div>
          <h1>
            Break the cluster.
            <br />
            <em>Replay the failure.</em>
          </h1>
          <p>
            Crash a leader, split a network, or corrupt a write. Rewind a
            deterministic Raft simulation to find the first event that went
            wrong.
          </p>
          <div className="actions">
            <Btn className="primary big" onClick={showLab} disabled={!run}>
              <Play size={17} fill="currentColor" />
              Launch playground
            </Btn>
            <Btn className="big" icon={Download} onClick={() => go("download")}>
              Windows
            </Btn>
          </div>
          <div className="hint">
            <Check size={14} /> No account required <span /> Rust engine · v
            {version}
          </div>
        </div>
        <div className="stage">
          <div className="strip">
            <span>
              <i /> {playing ? "LIVE TRACE" : "PAUSED"} &nbsp; / &nbsp; RAFT
            </span>
            <span>{run ? "SEED " + cfg.seed : "LOADING"}</span>
          </div>
          {run ? (
            <>
              <Network
                nodes={nodes}
                events={events.slice(Math.max(0, cursor - 9), cursor)}
                select={(id: number) => {
                  select(id);
                  go("lab");
                }}
              />
              <div className="strip stagefoot">
                <Btn
                  className="bare"
                  title={playing ? "Pause" : "Play"}
                  icon={playing ? Pause : Play}
                  onClick={() => play(!playing)}
                />
                <span>{e?.at ?? 0} ms</span>
                <span className="ellipsis">
                  {e
                    ? (e.from ? "N" + e.from + " → " : "") +
                      "N" +
                      e.to +
                      " " +
                      e.label
                    : "Boot cluster"}
                </span>
                <Btn
                  className="crash"
                  icon={Zap}
                  disabled={!leader}
                  onClick={() =>
                    inject({ at: (e?.at || 0) + 1, node: 0, op: "crash" }, true)
                  }
                >
                  Crash leader
                </Btn>
              </div>
            </>
          ) : (
            <div className="loading">Loading local engine…</div>
          )}
        </div>
      </section>
      <section className="band">
        <div>
          <span>01</span>
          <h3>Build a cluster</h3>
          <p>
            Set timing, connectivity and the initial state of your key-value
            store.
          </p>
        </div>
        <div>
          <span>02</span>
          <h3>Inject a fault</h3>
          <p>
            Schedule a partition or a crash, then follow the votes and
            acknowledgments.
          </p>
        </div>
        <div>
          <span>03</span>
          <h3>Rewind and compare</h3>
          <p>
            Branch from an event and compare a failing execution with its
            correction.
          </p>
        </div>
      </section>
      <section className="section">
        <Title
          label="Scenario library"
          right={
            <Btn onClick={() => go("projects")}>
              All experiments <ArrowRight size={15} />
            </Btn>
          }
        >
          Start with a failure
        </Title>
        {[2, 4, 5, 10].map(
          (i) =>
            demos[i] && (
              <button className="demoRow" key={i} onClick={() => demo(i)}>
                <span>{num(i + 1)}</span>
                <b>{demos[i].name}</b>
                <code>{demos[i].config.bug}</code>
                <ArrowUpRight />
              </button>
            ),
        )}
      </section>
      <section className="section">
        <Title label="One engine · three ways to run">
          Choose where to execute
        </Title>
        <div className="columns">
          <article>
            <NetIcon />
            <h3>Browser</h3>
            <p>
              Start in a local WebAssembly worker. Your scenario stays in this
              browser until you choose a cloud action.
            </p>
            <Btn onClick={showLab}>Open playground</Btn>
          </article>
          <article>
            <Cloud />
            <h3>Cloud</h3>
            <p>
              Choose Cloud in the workspace to send a bounded experiment to the
              Rust API on Render.
            </p>
            <Btn onClick={() => go("docs")}>Execution limits</Btn>
          </article>
          <article>
            <Monitor />
            <h3>Windows</h3>
            <p>
              Run offline on native workers, inspect isolated replica processes,
              and keep projects in SQLite.
            </p>
            <Btn onClick={() => go("download")}>Desktop builds</Btn>
          </article>
        </div>
      </section>
    </div>
  );
}
function Lab(p: any) {
  const {
    run,
    r,
    cfg,
    events,
    max,
    cursor,
    move,
    e,
    time,
    nodes,
    leader,
    current,
    select,
    focus,
    frame,
    playing,
    play,
    speed,
    speedSet,
    marks,
    toggleMark,
    full,
    demos,
    demo,
    inject,
    compare,
    target,
    mode,
    launch,
    modal,
    notify,
  } = p;
  const [tab, pick] = use("Node"),
    [q, search] = use(""),
    [width, size] = use(Number(localStorage.getItem("panel") || 340));
  const results = useMemo(() => {
    const term = q.toLowerCase();
    return events
      .map((x: any, i: number) => ({ ...x, i: i + 1 }))
      .filter(
        (x: any) =>
          !q ||
          [x.label, x.kind, x.i, "N" + x.to, x.tx.join(" ")]
            .join(" ")
            .toLowerCase()
            .includes(term),
      );
  }, [events, q]);
  const pins = useMemo(
    () =>
      events.map((x: any, i: number) =>
        ["leader", "fault", "recovery"].includes(x.kind) ? (
          <button
            key={i}
            style={{ left: ((i + 1) / max) * 100 + "%" }}
            title={x.label}
            className={x.kind}
            onClick={() => move(i + 1)}
          />
        ) : null,
      ),
    [events],
  );
  const feed = q
    ? results.slice(0, 100)
    : results.slice(Math.max(0, cursor - 60), cursor).reverse();
  const prior = frame(Math.max(0, cursor - 1));
  const affected = e && nodes[e.to - 1],
    old = e && prior[e.to - 1];
  const issues = r.issues.filter((i: any) => i.event <= cursor);
  const life = Object.values(r.clients).filter((a: any) => a.start <= cursor);
  const chain = [];
  let ptr = cursor;
  while (ptr && chain.length < 15) {
    chain.unshift(ptr);
    ptr = events[ptr - 1].parent;
  }
  function link(i: number) {
    return (
      <button className="jump" key={i} onClick={() => move(i)}>
        #{i} · {events[i - 1]?.label}
      </button>
    );
  }
  function drag(e: any) {
    let x = e.clientX;
    const cb = (ev: PointerEvent) => {
      let w = Math.max(285, Math.min(560, width + x - ev.clientX));
      size(w);
      localStorage.setItem("panel", String(w));
    };
    window.addEventListener("pointermove", cb);
    window.addEventListener(
      "pointerup",
      () => removeEventListener("pointermove", cb),
      { once: true },
    );
  }
  return (
    <>
      <div className="toolbar">
        <select
          aria-label="Scenario"
          value={demos.findIndex((x: any) => x.name === run.name)}
          onChange={(e) => demo(+e.target.value)}
        >
          <option value={-1} disabled>
            Custom experiment
          </option>
          {demos.map((d: any, i: number) => (
            <option key={i} value={i}>
              {num(i + 1)} · {d.name}
            </option>
          ))}
        </select>
        <span className="mono">Seed {cfg.seed}</span>
        <Tag>{cfg.bug === "none" ? "Standard Raft" : "Bug · " + cfg.bug}</Tag>
        <div className="spacer" />
        <Btn
          icon={Plus}
          onClick={() => {
            play(false);
            modal("txn");
          }}
        >
          Transaction
        </Btn>
        <Btn
          className="crash"
          icon={Zap}
          onClick={() => {
            play(false);
            modal("fault");
          }}
        >
          Inject fault
        </Btn>
        <Btn icon={Maximize} title="Fullscreen" onClick={full} />
      </div>
      <div className="desk" style={{ "--right": width + "px" } as any}>
        <div className="map">
          <div className="strip">
            <span>
              <i />
              {playing ? "REPLAYING" : "PAUSED"} · {run.dest.toUpperCase()}
            </span>
            <span>VIRTUAL TIME &nbsp; {time} ms</span>
          </div>
          <Network
            nodes={nodes}
            events={events.slice(Math.max(0, cursor - 9), cursor)}
            select={(i: number) => {
              select(i);
              pick("Node");
            }}
            selected={focus}
            links={cfg.links}
          />
          <div className="stats">
            <Metric
              label="Online"
              value={
                nodes.filter((n: any) => n.up && !n.paused).length +
                " / " +
                cfg.nodes
              }
            />
            <Metric
              label="Leader"
              value={leader ? "N" + leader.id : "Electing"}
            />
            <Metric
              label="Term"
              value={Math.max(...nodes.map((n: any) => n.term))}
            />
            <Metric
              label="Commit index"
              value={Math.max(...nodes.map((n: any) => n.commit))}
            />
            <Metric
              label="Replies"
              value={life.filter((x: any) => x.end && x.end <= cursor).length}
            />
          </div>
        </div>
        <div className="inspector">
          <div className="handle" onPointerDown={drag} />
          <div className="switch">
            {["Node", "Event", "Clients", "Checks"].map((k) => (
              <button
                key={k}
                className={tab === k ? "active" : ""}
                onClick={() => pick(k)}
              >
                {k}
                {k === "Checks" && issues.length ? " · " + issues.length : ""}
              </button>
            ))}
          </div>
          <div className="inspectBody">
            {tab === "Node" ? (
              <>
                <div className="row">
                  <h3>Node {num(current.id)}</h3>
                  <Tag>
                    {!current.up
                      ? "Offline"
                      : current.paused
                        ? "Paused"
                        : current.isolated
                          ? "Isolated"
                          : current.role}
                  </Tag>
                </div>
                <div className="nodepick">
                  {nodes.map((n: any) => (
                    <button
                      className={n.id === focus ? "selected" : ""}
                      key={n.id}
                      onClick={() => select(n.id)}
                    >
                      N{n.id}
                    </button>
                  ))}
                </div>
                {["term", "last", "commit", "base"].map((k, i) => (
                  <div className="kv" key={k}>
                    <span>
                      {
                        [
                          "Election term",
                          "Last log index",
                          "Committed",
                          "Snapshot index",
                        ][i]
                      }
                    </span>
                    <code>{current[k]}</code>
                  </div>
                ))}
                <h4>Key-value state</h4>
                {Object.entries(current.kv).map(([k, v]: any) => (
                  <div className="kv" key={k}>
                    <code>{k}</code>
                    <b>{v}</b>
                  </div>
                ))}
                {!current.up && (
                  <p>
                    Offline. Inspect an earlier event to see the last in-memory
                    values.
                  </p>
                )}
                <div className="actions">
                  <Btn
                    icon={Zap}
                    onClick={() =>
                      inject({
                        at: time + 1,
                        node: current.id,
                        op: current.up && !current.paused ? "crash" : "restart",
                      })
                    }
                  >
                    {current.up && !current.paused ? "Crash" : "Restart"} N
                    {current.id}
                  </Btn>
                  <Btn
                    onClick={() =>
                      inject({
                        at: time + 1,
                        node: current.id,
                        op: current.isolated ? "heal" : "isolate",
                      })
                    }
                  >
                    {current.isolated ? "Heal network" : "Isolate"}
                  </Btn>
                </div>
              </>
            ) : tab === "Event" ? (
              e ? (
                <>
                  <h3>
                    #{cursor} · {e.label}
                  </h3>
                  <p>
                    Logical clock {e.clock} ·{" "}
                    {e.from ? "N" + e.from : "Scheduler"} → N{e.to}
                  </p>
                  <pre>{JSON.stringify(e.message, null, 2)}</pre>
                  <h4>State changes</h4>
                  {Object.keys(affected)
                    .filter(
                      (k) =>
                        JSON.stringify(old[k]) !== JSON.stringify(affected[k]),
                    )
                    .map((k) => (
                      <div className="change" key={k}>
                        {k}{" "}
                        <code>
                          {JSON.stringify(old[k])} →{" "}
                          {JSON.stringify(affected[k])}
                        </code>
                      </div>
                    ))}
                  {!e.state && <p>No node state change.</p>}
                  <h4>Scheduled by</h4>
                  <div className="chain">{chain.map(link)}</div>
                  {e.prior > 0 && (
                    <>
                      <h4>Previous on N{e.to}</h4>
                      {link(e.prior)}
                    </>
                  )}
                  <p>
                    Sent to {e.sent.join(", ") || "—"} · Dropped to{" "}
                    {e.dropped.join(", ") || "—"}
                  </p>
                </>
              ) : (
                <p>Step into the trace to inspect an event.</p>
              )
            ) : tab === "Clients" ? (
              <>
                <h3>Transactions</h3>
                {!life.length && (
                  <p>No requests yet. Step forward or issue a transaction.</p>
                )}
                {life.map((x: any) => (
                  <div className="record" key={x.cmd.id}>
                    <b>
                      {x.cmd.id} · {x.cmd.op} {x.cmd.key}
                    </b>
                    {link(x.start)}
                    {x.end && x.end <= cursor ? (
                      <>
                        <p>
                          Result {x.value} · {x.latency} ms
                        </p>
                        {link(x.end)}
                      </>
                    ) : (
                      <Tag>awaiting reply</Tag>
                    )}
                  </div>
                ))}
              </>
            ) : (
              <>
                <h3>{issues.length} observed violations</h3>
                <p>
                  {cursor === max
                    ? "Linearizability · " + r.linear
                    : "Checking through event " + cursor + " of " + max}
                </p>
                {issues.map((v: any, i: number) => (
                  <button
                    className="jump danger"
                    key={i}
                    onClick={() => move(v.event)}
                  >
                    #{v.event} {v.kind} {v.tx}
                  </button>
                ))}
                <Btn onClick={() => go("reports")}>Full report</Btn>
              </>
            )}
          </div>
        </div>
        <div className="timeline">
          <div className="actions">
            <Btn title="Rewind" icon={RotateCcw} onClick={() => move(0)} />
            <Btn
              title="Previous event"
              icon={StepBack}
              onClick={() => move(cursor - 1)}
            />
            <Btn
              className="primary"
              title={playing ? "Pause" : "Play"}
              icon={playing ? Pause : Play}
              onClick={() => (cursor === max ? move(0, true) : play(!playing))}
            />
            <Btn
              title="Next event"
              icon={StepForward}
              onClick={() => move(cursor + 1)}
            />
            <Btn title="End" icon={SkipForward} onClick={() => move(max)} />
            <select
              aria-label="Speed"
              value={speed}
              onChange={(e) => speedSet(+e.target.value)}
            >
              {[0.5, 1, 2, 5, 10].map((i) => (
                <option key={i} value={i}>
                  {i}×
                </option>
              ))}
            </select>
            <input
              type="number"
              title="Go to event"
              className="jumpnum"
              value={cursor}
              min="0"
              max={max}
              onChange={(e) => move(+e.target.value)}
            />
            <span className="mono">/ {max}</span>
            <div className="spacer" />
            <Btn
              icon={Bookmark}
              title="Bookmark"
              className={marks.includes(cursor) ? "selected" : ""}
              onClick={toggleMark}
            />
            <Btn
              icon={GitBranch}
              onClick={() => {
                play(false);
                modal("fault");
              }}
            >
              Branch
            </Btn>
          </div>
          <div className="track">
            <input
              aria-label="Trace timeline"
              type="range"
              min="0"
              max={max}
              value={cursor}
              onChange={(e) => move(+e.target.value)}
            />
            {pins}
            {marks.map((i: number) => (
              <button
                className="mark"
                style={{ left: (i / max) * 100 + "%" }}
                key={i}
                title={"Bookmark #" + i}
                onClick={() => move(i)}
              />
            ))}
          </div>
        </div>
        <div className="terminal">
          <div className="row">
            <h4>
              <SquareTerminal size={16} /> Event log
            </h4>
            <input
              placeholder="Search event, node or transaction"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <Btn
              onClick={() => go("reports")}
              className={issues.length ? "crash" : "bare"}
              icon={issues.length ? TriangleAlert : ShieldCheck}
            >
              {issues.length ? issues.length + " violations" : "Verification"}
            </Btn>
          </div>
          <div className="feed">
            {feed.map((x: any) => (
              <button
                className={x.i === cursor ? "now" : ""}
                key={x.i}
                onClick={() => {
                  move(x.i);
                  pick("Event");
                }}
              >
                <span>#{x.i}</span>
                <span>{x.at} ms</span>
                <b className={x.kind}>{x.kind}</b>
                <span>
                  {x.from ? "N" + x.from : "SYS"} → N{x.to}
                </span>
                <span className="ellipsis">{x.label}</span>
              </button>
            ))}
            {!feed.length && (
              <p>
                {q
                  ? "No matching events."
                  : "Press play or step forward to begin."}
              </p>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
function ActionForm({ txn, time, cfg, current, inject }: any) {
  const [op, set] = use(txn ? "add" : "crash");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget));
        inject({
          op,
          at: +f.at,
          node: +f.node,
          peer: +f.peer || 0,
          value: +f.value || 0,
          key: f.key || "",
          id: f.id || "",
          expect: +f.expect || 0,
        });
      }}
    >
      <div className="over">Branch at {time} ms</div>
      <h3>{txn ? "Submit transaction" : "Schedule failure or recovery"}</h3>
      <p>The original trace stays available in Compare.</p>
      <div className="inputs">
        <label>
          Operation
          <select value={op} onChange={(e) => set(e.target.value)}>
            {(txn ? ops : faults).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Virtual time · ms
          <input
            name="at"
            type="number"
            min="0"
            max={cfg.duration}
            required
            defaultValue={Math.min(time + 1, cfg.duration)}
          />
        </label>
        <label>
          Target
          <select name="node" defaultValue={txn ? 0 : current.id}>
            <option value="0">Current leader</option>
            {Array.from({ length: cfg.nodes }, (_, i) => (
              <option value={i + 1} key={i}>
                Node {i + 1}
              </option>
            ))}
          </select>
        </label>
        {["cut", "connect"].includes(op) && (
          <label>
            To node
            <input
              type="number"
              name="peer"
              min="1"
              max={cfg.nodes}
              defaultValue="2"
            />
          </label>
        )}
        {txn && (
          <>
            <label>
              Transaction ID
              <input
                name="id"
                required
                defaultValue={"tx" + (cfg.actions.length + 1)}
              />
            </label>
            <label>
              Key
              <input name="key" required defaultValue="balance" />
            </label>
            {op === "cas" && (
              <label>
                Expected
                <input type="number" name="expect" defaultValue="0" />
              </label>
            )}
          </>
        )}
        {[
          "put",
          "add",
          "cas",
          "pause",
          "clock",
          "exhaust",
          "loss",
          "delay",
          "duplicate",
          "reorder",
          "bandwidth",
          "diskDelay",
        ].includes(op) && (
          <label>
            {txn
              ? "Value"
              : op === "bandwidth"
                ? "Packets / second"
                : ["loss", "duplicate", "clock", "reorder"].includes(op)
                  ? "Percent"
                  : "Milliseconds"}
            <input type="number" name="value" defaultValue={txn ? 10 : 50} />
          </label>
        )}
      </div>
      <Btn className="primary" icon={GitBranch}>
        Run branch
      </Btn>
    </form>
  );
}
function Projects({
  projects,
  library,
  hist,
  demos,
  demo,
  safe,
  open,
  importFile,
  start,
  showLab,
  run,
  trace,
  notify,
}: any) {
  const [group, set] = use("Scenarios");
  const list =
    group === "Saved" ? projects : group === "History" ? hist : demos;
  return (
    <>
      <Title
        label={native ? "SQLite · this device" : "Local workspace"}
        right={
          <>
            {!native && (
              <Btn icon={Code2} onClick={() => go("import")}>
                Import project
              </Btn>
            )}
            <Btn icon={Upload} onClick={importFile}>
              Open scenario
            </Btn>
            <Btn icon={Plus} className="primary" onClick={() => go("builder")}>
              Build experiment
            </Btn>
          </>
        }
      >
        Experiments
      </Title>
      <div className="rollup">
        <Metric label="Local projects" value={projects.length} />
        <Metric label="Recent runs" value={hist.length} />
        <Metric
          label="Runs with violations"
          value={hist.filter((x: any) => x.summary?.issues?.length).length}
        />
        <Btn
          icon={History}
          onClick={() => (start.current ? open(start.current) : showLab())}
        >
          {start.current ? "Resume " + start.current.name : "Open playground"}
        </Btn>
      </div>
      <div className="switch">
        {["Scenarios", "Saved", "History"].map((k) => (
          <button
            key={k}
            className={group === k ? "active" : ""}
            onClick={() => set(k)}
          >
            {k}
          </button>
        ))}
      </div>
      {list.map((item: any, i: number) => (
        <div className="item" key={i}>
          <button
            className="demoRow"
            onClick={() => (group === "Scenarios" ? demo(i) : open(item))}
          >
            <span>{num(i + 1)}</span>
            <b>{item.name}</b>
            <span>{item.config.nodes} nodes</span>
            <code>
              {item.summary
                ? item.summary.events + " events"
                : item.config.bug !== "none"
                  ? item.config.bug
                  : "Raft"}
            </code>
            {item.summary?.issues?.length > 0 && (
              <TriangleAlert className="danger" />
            )}
            <ChevronRight />
          </button>
          {group === "Saved" && (
            <Btn
              icon={Trash2}
              title="Remove local project"
              onClick={() =>
                safe(async () => {
                  if (!confirm("Remove this local copy?")) return;
                  const a = projects.filter((x: any) => x.name !== item.name);
                  await save("projects", a);
                  library(a);
                })
              }
            />
          )}
        </div>
      ))}
      {!list.length && (
        <p>
          Nothing here yet. Open a scenario and choose Save to keep it locally.
        </p>
      )}
    </>
  );
}
function Builder({ run, cfg, launch, target, notify, modal, importFile }: any) {
  const [text, write] = use(JSON.stringify(cfg, null, 2)),
    [json, isJSON] = use(false);
  let c: any,
    invalid = "";
  try {
    c = JSON.parse(text);
    if (
      !c ||
      !Array.isArray(c.actions) ||
      c.actions.some((a: any) => !a || typeof a.op !== "string") ||
      !Array.isArray(c.links) ||
      c.links.some((a: any) => !Array.isArray(a))
    )
      throw Error("Expected actions and links arrays.");
  } catch (e) {
    invalid = error(e);
  }
  function edit(p: any) {
    write(JSON.stringify({ ...c, ...p }, null, 2));
  }
  function action(i: number, v: any) {
    let a = c.actions.slice();
    if (v) a[i] = { ...a[i], ...v };
    else a.splice(i, 1);
    edit({ actions: a });
  }
  const n = invalid ? 0 : estimate(c);
  return (
    <>
      <Title
        label="Scenario builder"
        right={
          <>
            <Btn icon={Upload} onClick={importFile}>
              Import
            </Btn>
            <Btn
              icon={Code2}
              disabled={!!invalid}
              onClick={() => isJSON(!json)}
            >
              {json ? "Visual editor" : "JSON editor"}
            </Btn>
            <Btn
              className="primary"
              icon={Play}
              disabled={!!invalid}
              onClick={() =>
                launch({ name: run.name + " · custom", config: c }, target, {
                  branch: true,
                  play: true,
                  page: "lab",
                })
              }
            >
              Run {target}
            </Btn>
          </>
        }
      >
        Configure cluster
      </Title>
      {invalid ? (
        <p className="danger">{invalid}</p>
      ) : (
        <div className="rollup">
          <Metric label="Est. events" value={"~" + fmt(n)} />
          <Metric
            label="Est. trace RAM"
            value={(n * 0.0024).toFixed(1) + " MiB"}
          />
          <Metric label="Est. JSON" value={(n * 0.00025).toFixed(1) + " MB"} />
          <Metric
            label="Fault actions"
            value={c.actions.filter((a: any) => faults.includes(a.op)).length}
          />
          <Metric label="Replicas" value={c.nodes} />
        </div>
      )}
      {!invalid &&
        (n > 18000 ||
          c.nodes > 15 ||
          c.duration > 20000 ||
          c.actions.length > 128) && (
          <div className="warning">
            May exceed cloud capacity.{" "}
            <Btn
              onClick={() =>
                edit({
                  nodes: 5,
                  duration: Math.min(10000, c.duration),
                  actions: c.actions
                    .filter(
                      (a: any) => a.at <= 10000 && a.node <= 5 && a.peer <= 5,
                    )
                    .slice(0, 64),
                  links: [],
                })
              }
            >
              Trim draft to 5 nodes / 10s
            </Btn>
            <Btn
              onClick={() =>
                download("experiment", {
                  format: "chronos/1",
                  engine: version,
                  config: c,
                })
              }
            >
              Export
            </Btn>
            <a href="#download">Get Desktop ↗</a>
          </div>
        )}
      {json || invalid ? (
        <textarea
          className="editor"
          spellCheck="false"
          value={text}
          onChange={(e) => write(e.target.value)}
        />
      ) : (
        <>
          <h3>Timing and storage</h3>
          <div className="inputs params">
            {fields.map((k) => (
              <label key={k}>
                {names[k]}
                <input
                  type="number"
                  value={c[k] ?? 0}
                  onChange={(e) => edit({ [k]: +e.target.value })}
                />
              </label>
            ))}
            <label>
              Implementation
              <select
                value={c.bug}
                onChange={(e) => edit({ bug: e.target.value })}
              >
                {bugs.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Ties
              <select
                value={c.order}
                onChange={(e) => edit({ order: e.target.value })}
              >
                <option>fifo</option>
                <option>reverse</option>
              </select>
            </label>
          </div>
          <details>
            <summary>
              Directed links ·{" "}
              {c.links.length ? c.links.length + " enabled" : "full mesh"}
            </summary>
            <p>
              Choose enabled source → destination pairs. Empty resets to full
              mesh. Edit larger topologies in JSON.
            </p>
            <div className="actions">
              {Array.from(
                { length: Math.min(12, Math.max(0, c.nodes)) },
                (_, i) =>
                  Array.from(
                    { length: Math.min(12, Math.max(0, c.nodes)) },
                    (_, j) => {
                      if (i === j) return null;
                      const on = c.links.some(
                        (x: any) => x[0] === i + 1 && x[1] === j + 1,
                      );
                      return (
                        <Btn
                          key={i + "-" + j}
                          className={on ? "selected" : ""}
                          onClick={() =>
                            edit({
                              links: on
                                ? c.links.filter(
                                    (x: any) =>
                                      x[0] !== i + 1 || x[1] !== j + 1,
                                  )
                                : [...c.links, [i + 1, j + 1]],
                            })
                          }
                        >
                          {i + 1} → {j + 1}
                        </Btn>
                      );
                    },
                  ),
              )}
            </div>
          </details>
          <div className="row">
            <h3>Workload and fault schedule</h3>
            <Btn
              icon={Plus}
              onClick={() =>
                action(c.actions.length, {
                  at: Math.floor(c.duration / 2),
                  op: "crash",
                  node: 0,
                  peer: 0,
                  id: "T" + (c.actions.length + 1),
                  key: "balance",
                  value: 0,
                  expect: 0,
                })
              }
            >
              Add action
            </Btn>
          </div>
          <p>
            Node 0 targets the leader. A restart on node 0 targets the most
            recent crash.
          </p>
          <div className="schedule">
            {c.actions.map((a: any, i: number) => (
              <div className="actions" key={i}>
                <label>
                  Time · ms
                  <input
                    type="number"
                    value={a.at}
                    onChange={(e) => action(i, { at: +e.target.value })}
                  />
                </label>
                <label>
                  Action
                  <select
                    value={a.op}
                    onChange={(e) => action(i, { op: e.target.value })}
                  >
                    {[...ops, ...faults].map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
                {[
                  "node",
                  ...(["cut", "connect"].includes(a.op) ? ["peer"] : []),
                  ...(ops.includes(a.op) ? ["id", "key"] : []),
                  "value",
                  ...(a.op === "cas" ? ["expect"] : []),
                ].map((k) => (
                  <label key={k}>
                    {k}
                    <input
                      type={["key", "id"].includes(k) ? "text" : "number"}
                      value={a[k] ?? ""}
                      onChange={(e) =>
                        action(i, {
                          [k]:
                            e.target.type === "number"
                              ? +e.target.value
                              : e.target.value,
                        })
                      }
                    />
                  </label>
                ))}
                <Btn
                  title="Remove action"
                  icon={X}
                  onClick={() => action(i, null)}
                />
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function Reports({
  run,
  r,
  cfg,
  move,
  compare,
  safe,
  minimize,
  reduced,
  launch,
  trace,
  events,
  open,
}: any) {
  return (
    <>
      <Title
        label={"Verification · seed " + cfg.seed}
        right={
          <>
            <Btn
              icon={Download}
              onClick={() =>
                safe(() => download("report", { ...trace(), report: r }, true))
              }
            >
              Report
            </Btn>
            <Btn icon={GitCompare} onClick={compare}>
              Compare {cfg.bug === "none" ? "without faults" : "corrected"}
            </Btn>
          </>
        }
      >
        {r.issues.length
          ? r.issues.length + " violations"
          : r.complete
            ? "No violations observed"
            : "Incomplete run"}
      </Title>
      <div className="rollup">
        <Metric label="Linearizability" value={r.linear} />
        <Metric label="Recovery bound" value={r.convergence} />
        <Metric label="Trace" value={r.complete ? "complete" : "partial"} />
        <Metric label="Events" value={events.length} />
      </div>
      <p>
        These checks cover a bounded execution. Pending requests and exhausted
        search budgets can leave a check unresolved. Temporary replication lag
        is allowed.
      </p>
      {r.issues.map((x: any, i: number) => (
        <div key={i} className="evidence">
          <div className="row">
            <h3>
              {i === 0 ? "First observation · " : ""}
              {x.kind}
            </h3>
            <Btn
              onClick={() => {
                move(x.event);
                go("lab");
              }}
            >
              Event #{x.event} ↗
            </Btn>
          </div>
          <code>
            {x.signature} · {x.at} ms
          </code>
          <p>
            Expected {x.expected}
            <br />
            Observed {x.actual}
          </p>
          {i === 0 && (
            <>
              <h4>Prior faults · possible contributors</h4>
              {events.slice(0, x.event).map((e: any, j: number) =>
                e.kind === "fault" ? (
                  <button
                    className="jump"
                    key={j}
                    onClick={() => {
                      move(j + 1);
                      go("lab");
                    }}
                  >
                    #{j + 1} · N{e.to} {e.label}
                  </button>
                ) : null,
              )}
              <div className="actions">
                <Btn className="primary" onClick={() => safe(minimize)}>
                  Minimize failure
                </Btn>
              </div>
              {reduced && (
                <div className="record">
                  <h3>Verified replay</h3>
                  <p>
                    {reduced.original} → {reduced.reduced} events ·{" "}
                    {reduced.attempts} trials · {cfg.actions.length} →{" "}
                    {reduced.config.actions.length} scheduled actions
                  </p>
                  <code>{reduced.signature}</code>
                  <p>
                    {reduced.config.actions
                      .map(
                        (a: any) =>
                          a.at + " ms " + a.op + " " + (a.id || "N" + a.node),
                      )
                      .join(" · ")}
                    . No global minimum guaranteed.
                  </p>
                  <div className="actions">
                    <Btn
                      onClick={() =>
                        launch(
                          { name: "Reduced case", config: reduced.config },
                          "local",
                          { branch: true, page: "compare" },
                        )
                      }
                    >
                      Compare trace
                    </Btn>
                    <Btn
                      onClick={() =>
                        safe(() =>
                          download("regression", {
                            format: "chronos/1",
                            engine: version,
                            config: reduced.config,
                            expected: reduced.signature,
                          }),
                        )
                      }
                    >
                      Export regression
                    </Btn>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      ))}
      <h3>Client observations</h3>
      {Object.values(r.clients).map((x: any) => (
        <button
          className="demoRow"
          key={x.cmd.id}
          onClick={() => {
            move(x.end || x.start);
            go("lab");
          }}
        >
          <b>
            {x.cmd.id} · {x.cmd.op} {x.cmd.key}
          </b>
          <code>{x.value ?? "Pending"}</code>
          <span>{x.latency == null ? "—" : x.latency + " ms"}</span>
          <ChevronRight />
        </button>
      ))}
    </>
  );
}
function Compare({
  base,
  run,
  r,
  compare,
  open,
  launch,
  hist,
  setBase,
  safe,
}: any) {
  const [t, set] = use(0);
  const runs = base ? [base, run] : [run];
  const metrics = (x: any) => {
    let m = x.result.metrics;
    let mean = (a: number[]) =>
      a.length ? Math.round(a.reduce((s, v) => s + v, 0) / a.length) : "—";
    return [
      x.result.events.length,
      m.time,
      m.messages,
      m.dropped,
      m.writes,
      m.snapshots,
      m.replies,
      Math.round((m.replies * 1000) / Math.max(1, m.time)),
      mean(
        Object.values(x.result.clients)
          .filter((a: any) => a.end)
          .map((a: any) => a.latency),
      ),
      mean(m.elections),
      mean(m.recovery),
      Number((m.messages / Math.max(1, m.replies)).toFixed(1)),
      Math.round(x.elapsed),
      Math.round((x.result.events.length * 1000) / Math.max(1, x.elapsed)),
    ];
  };
  const data = runs.map(metrics);
  const labels = [
    "Events",
    "Virtual time · ms",
    "Packets sent",
    "Dropped",
    "Disk mutations",
    "Snapshots",
    "Replies",
    "Replies / virtual s",
    "Mean reply · ms",
    "Mean election · ms",
    "Crash or split to election · ms",
    "Messages per reply",
    "Wall time incl. transport · ms",
    "Events / wall s",
  ];
  const duration = Math.max(...runs.map((a) => a.config.duration));
  return (
    <>
      <Title
        label="Execution analysis"
        right={
          <>
            <select
              aria-label="Compare with prior run"
              value=""
              onChange={(e) =>
                launch(hist[+e.target.value], "local", {
                  branch: true,
                  page: "compare",
                })
              }
            >
              <option disabled value="">
                Compare with history
              </option>
              {hist.map((h: any, i: number) => (
                <option key={i} value={i}>
                  {h.name} · {h.config.seed}
                </option>
              ))}
            </select>
            <Btn className="primary" onClick={compare}>
              Run {run.config.bug === "none" ? "without faults" : "correction"}
            </Btn>
          </>
        }
      >
        Compare runs
      </Title>
      <div className="columns">
        {runs.map((x: any, i: number) => (
          <article key={i}>
            <div className="over">
              {i ? "B" : "A"} · {x.dest} · seed {x.config.seed}
            </div>
            <h3>{x.name}</h3>
            <p>
              {x.result.issues.length} violations · {x.result.linear}
            </p>
            <Btn
              onClick={() =>
                open({
                  ...x,
                  progress: x.result.events.filter((e: any) => e.at <= t)
                    .length,
                })
              }
            >
              Inspect at {t} ms
            </Btn>
          </article>
        ))}
      </div>
      <h4>State at {t} ms</h4>
      <input
        type="range"
        aria-label="Compare time"
        min="0"
        max={duration}
        value={t}
        onChange={(e) => set(+e.target.value)}
      />
      <div className="columns">
        {runs.map((x: any, i: number) => {
          const v = states(
            x.config,
            x.result.events,
          )(x.result.events.filter((a: any) => a.at <= t).length);
          return (
            <pre key={i}>
              {v
                .map(
                  (n) =>
                    "N" +
                    n.id +
                    "  " +
                    (n.up ? n.role : "offline") +
                    "  #" +
                    n.commit +
                    "  " +
                    JSON.stringify(n.kv),
                )
                .join("\n")}
            </pre>
          );
        })}
      </div>
      {labels.map((l, i) => (
        <React.Fragment key={l}>
          {(i === 0 || i === 12) && (
            <h3>{i ? "Measured runtime" : "Simulated workload"}</h3>
          )}
          <div className="bars">
            <span>{l}</span>
            <div>
              {data.map((d, j) => (
                <div className="bar" key={j}>
                  <div
                    style={{
                      width:
                        ((+d[i] || 0) * 100) /
                          Math.max(1, ...data.map((v) => +v[i] || 0)) +
                        "%",
                    }}
                  />
                  <code>
                    {j ? "B" : "A"} · {d[i]}
                  </code>
                </div>
              ))}
            </div>
          </div>
        </React.Fragment>
      ))}
    </>
  );
}
function Campaign({
  cfg,
  run,
  campaign,
  update,
  notify,
  safe,
  open,
  session,
}: any) {
  const [total, count] = use(10),
    [random, randomize] = use(true),
    [running, set] = use(false),
    [cloud, cloudSet] = use<any>(),
    [older, archive] = use<any[]>([]);
  const stop = useRef(false),
    [done, progress] = use(0);
  effect(() => {
    read("past", []).then(archive);
    return () => {
      stop.current = true;
    };
  }, []);
  async function batch(resume = false) {
    stop.current = false;
    set(true);
    const job = resume
      ? campaign
      : {
          config: cfg,
          total,
          random,
          items: [],
          id: Date.now(),
          name: run.name,
        };
    let next = 0,
      chain = Promise.resolve();
    async function worker() {
      while (!stop.current) {
        let ordinal = next++;
        if (ordinal >= job.total) return;
        if (job.items[ordinal]) continue;
        const c = structuredClone(job.config);
        c.seed = (c.seed + ordinal) >>> 0;
        if (job.random) {
          let x = (c.seed + 1) >>> 0;
          const rand = (n: number) => {
            x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
            return x % n;
          };
          const at = Math.floor((c.duration * (30 + rand(30))) / 100),
            node = 1 + rand(c.nodes);
          c.actions.push(
            {
              op: "add",
              id: "campaign" + ordinal,
              at: at - 1,
              value: rand(101) - 50,
              key: "balance",
            },
            { op: "isolate", node, at },
            { op: "heal", at: Math.min(c.duration, at + 320) },
          );
        }
        const start = performance.now();
        const r = await execute(c);
        const ms = performance.now() - start;
        job.items[ordinal] = {
          config: c,
          ms,
          signature:
            r.issues[0]?.signature ||
            (!r.complete ? "Partial trace" : r.linear),
          events: r.events.length,
        };
        const copy = structuredClone(job);
        chain = chain.then(() => save("campaign", copy));
        await chain;
        progress(copy.items.filter(Boolean).length);
        update(copy);
        if (options.cpu < 100)
          await new Promise((res) =>
            setTimeout(res, ms * (100 / options.cpu - 1)),
          );
      }
    }
    try {
      await save("campaign", job);
      update(job);
      await Promise.all(
        Array.from({ length: Math.min(options.workers, job.total) }, () =>
          worker(),
        ),
      );
      if (job.items.filter(Boolean).length === job.total) {
        const next = [
          { name: job.name, total: job.total, id: job.id, groups: groups(job) },
          ...older,
        ].slice(0, 10);
        archive(next);
        await save("past", next);
        if (native && options.notify) await invoke("notify_done");
      }
    } finally {
      set(false);
    }
  }
  const groups = (c: any) =>
    c.items.filter(Boolean).reduce((m: any, i: any) => {
      m[i.signature] = (m[i.signature] || 0) + 1;
      return m;
    }, {});
  const n = campaign?.items.filter(Boolean).length || 0;
  async function loadCloud(id: number) {
    cloudSet(await remote("/v1/jobs/" + id));
  }
  return (
    <>
      <Title label="Independent seeded runs">Testing campaigns</Title>
      <div className="rollup">
        <Metric label="Scenario" value={run.name} />
        <Metric
          label="Projected events"
          value={"~" + fmt(estimate(cfg) * total)}
        />
        <Metric label="Local workers" value={options.workers} />
      </div>
      <div className="actions">
        <label>
          Seeds
          <input
            type="number"
            min="1"
            max={native ? 1000 : 100}
            value={total}
            onChange={(e) =>
              count(
                Math.min(
                  native ? 1000 : 100,
                  Math.max(1, Math.floor(+e.target.value)),
                ),
              )
            }
          />
        </label>
        <label className="inline">
          <input
            checked={random}
            type="checkbox"
            onChange={(e) => randomize(e.target.checked)}
          />
          Add seeded transfers and partitions
        </label>
        <Btn
          className="primary"
          disabled={running}
          onClick={() => safe(() => batch())}
        >
          Run locally
        </Btn>
        {running ? (
          <Btn
            onClick={() => {
              stop.current = true;
              cancel();
            }}
          >
            Cancel
          </Btn>
        ) : campaign && n < campaign.total ? (
          <Btn onClick={() => safe(() => batch(true))}>Resume</Btn>
        ) : null}
      </div>
      <p>
        Each completed seed is saved. Leaving this view pauses local scheduling
        after the current batch.
      </p>
      {campaign && (
        <>
          <h3>
            {campaign.name} · {n}/{campaign.total}
          </h3>
          <progress value={n} max={campaign.total} />
          {Object.entries(groups(campaign)).map(([k, v]: any) => (
            <div className="kv" key={k}>
              <code>{k}</code>
              <b>{v} runs</b>
            </div>
          ))}
          <details>
            <summary>Replay a seed</summary>
            {campaign.items.filter(Boolean).map((x: any) => (
              <button
                className="jump"
                key={x.config.seed}
                onClick={() => open({ config: x.config, name: campaign.name })}
              >
                Seed {x.config.seed} · {x.events} events · {x.signature}
              </button>
            ))}
          </details>
        </>
      )}
      <h3>Saved summaries</h3>
      {older.map((x) => (
        <div className="kv" key={x.id}>
          <span>
            {x.name} · {x.total}
          </span>
          <code>{JSON.stringify(x.groups)}</code>
        </div>
      ))}
      <h3>Cloud queue</h3>
      <p>
        Each cloud job uses the current schedule with consecutive seeds. Up to
        12 per batch and 5 batches per day. A sleeping service resumes on
        demand.
      </p>
      {session ? (
        <div className="actions">
          <Btn
            disabled={total > 12}
            onClick={() =>
              safe(async () => {
                const j = await remote("/v1/jobs", { config: cfg, total });
                await loadCloud(j.id);
              })
            }
          >
            Queue {total} seeds
          </Btn>
          <Btn
            onClick={() =>
              safe(async () => {
                const a = await remote("/v1/jobs");
                if (a.length) await loadCloud(a[0].id);
                else notify("No cloud jobs");
              })
            }
          >
            Check latest
          </Btn>
          {cloud && (
            <>
              <span>
                #{cloud.id} · {cloud.status} · {cloud.done}/{cloud.total}
              </span>
              <Btn
                onClick={() =>
                  safe(async () => {
                    await remote("/v1/jobs/" + cloud.id, null, "DELETE");
                    await loadCloud(cloud.id);
                  })
                }
              >
                Cancel job
              </Btn>
              {cloud.results.map((v: any) => (
                <Btn
                  key={v.seed}
                  onClick={() =>
                    open({
                      config: { ...cloud.config, seed: v.seed },
                      name: "Cloud replay",
                    })
                  }
                >
                  Seed {v.seed} · {v.issues.length} violations
                </Btn>
              ))}
            </>
          )}
        </div>
      ) : (
        <a href="#account">Check cloud account availability ↗</a>
      )}
    </>
  );
}
function Preferences({ theme, setTheme, notify, safe }: any) {
  const [p, settings] = use({ ...options }),
    [hw, hardware] = use<any>(),
    [status, show] = use<any>();
  effect(() => {
    if (native) {
      const refresh = () =>
        safe(async () => hardware(await invoke("hardware")));
      refresh();
      let t = setInterval(refresh, 3500);
      return () => clearInterval(t);
    }
  }, []);
  function change(data: any) {
    const next = { ...p, ...data };
    prefs(next);
    settings(next);
  }
  return (
    <>
      <Title label="Preferences">Execution settings</Title>
      <div className="actions">
        {["Eco", "Balanced", "Performance", "Custom"].map((x, i) => (
          <Btn
            key={x}
            className={p.profile === x ? "selected" : ""}
            onClick={() =>
              change({
                profile: x,
                ...[
                  { workers: 1, mem: 96, cpu: 40 },
                  { workers: 2, mem: 256, cpu: 75 },
                  {
                    workers: Math.min(6, navigator.hardwareConcurrency || 4),
                    mem: 768,
                    cpu: 100,
                  },
                  {},
                ][i],
              })
            }
          >
            {x}
          </Btn>
        ))}
      </div>
      <div className="inputs params">
        {[
          [
            "workers",
            "Parallel runs",
            1,
            Math.min(12, navigator.hardwareConcurrency || 4),
          ],
          ["cpu", "Campaign duty target · %", 10, 100],
          ["retention", "Recent runs", 1, 100],
          ["checkpoint", "Auto-save interval", 10, 1000],
          ...(native
            ? [
                ["mem", "Trace budget · MiB", 64, 2048],
                ["limit", "Event limit", 500, 500000],
                ["quota", "SQLite quota · MiB", 8, 8192],
              ]
            : []),
        ].map(([k, label, min, max]: any) => (
          <label key={k}>
            {label}
            <input
              key={p.profile + "-" + k}
              type="number"
              min={min}
              max={max}
              defaultValue={(p as any)[k]}
              onBlur={(e) => {
                let num = Math.min(
                  max,
                  Math.max(min, Math.round(+e.target.value)),
                );
                e.target.value = String(num);
                change({ [k]: num, profile: "Custom" });
              }}
            />
          </label>
        ))}
      </div>
      <p>
        CPU duty adds idle time between runs. It cannot cap instantaneous CPU
        usage. Trace budgets exclude UI, queues and process-mode WAL files. No
        tasks start in the background on launch.
      </p>
      <div className="actions">
        <Btn
          icon={Sun}
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        >
          {theme === "dark" ? "Light" : "Dark"} theme
        </Btn>
        <Btn onClick={() => change({ motion: !p.motion })}>
          Motion · {p.motion ? "On" : "Off"}
        </Btn>
        {native && (
          <Btn onClick={() => change({ notify: !p.notify })}>
            Notifications · {p.notify ? "On" : "Off"}
          </Btn>
        )}
      </div>
      {hw && (
        <>
          <h3>Live system</h3>
          <div className="rollup">
            <Metric label="System CPU" value={hw.cpu.toFixed(1) + "%"} />
            <Metric
              label="RAM used"
              value={(hw.used / 2 ** 30).toFixed(1) + " GiB"}
            />
            <Metric
              label="Free across disks"
              value={(hw.free / 2 ** 30).toFixed(1) + " GiB"}
            />
            <Metric label="Active workers" value={hw.workers} />
          </div>
        </>
      )}
      <h3>Version {version}</h3>
      <Btn
        onClick={() =>
          safe(async () => {
            let r = await fetch(site + "/release.json");
            if (!r.ok) throw Error("Release metadata unavailable");
            show(await r.json());
          })
        }
      >
        Check for updates
      </Btn>
      {status && (
        <p>
          Latest build {status.version} · <a href="#download">View release</a>
        </p>
      )}
    </>
  );
}
function Account({ session, login, trace, safe, open, notify }: any) {
  const [state, set] = use("login"),
    [list, items] = use<any[]>([]),
    [busy, wait] = use(false),
    [result, show] = use<any>(),
    [recovery, code] = use(""),
    [admin, stats] = use<any>();
  async function refresh() {
    wait(true);
    try {
      show(await remote("/healthz"));
      if (session) items(await remote("/v1/projects"));
    } finally {
      wait(false);
    }
  }
  effect(() => {
    safe(refresh);
  }, [session]);
  return (
    <>
      <Title
        label="Private workspace"
        right={<Btn onClick={() => safe(refresh)}>Refresh</Btn>}
      >
        Cloud account
      </Title>
      {busy ? (
        <p>Contacting Render. A cold start can take a minute…</p>
      ) : !result?.database ? (
        <>
          <div className="warning">
            Cloud project storage is {result ? "disconnected" : "unavailable"}.
            Sign-in, synchronization and one-time transfers require the
            dedicated database.
          </div>
          <p>
            Browser and Desktop projects remain local. Use Export to move files
            between devices.
          </p>
        </>
      ) : !session ? (
        <form
          className="login"
          onSubmit={(e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            safe(async () => {
              const u = await remote("/v1/auth/" + state, data);
              sessionStorage.setItem("session", u.token);
              sessionStorage.setItem("email", u.email);
              login(u.email);
              code(u.recovery || "");
            });
          }}
        >
          <div className="switch">
            {["login", "register", "recover"].map((x) => (
              <button
                type="button"
                key={x}
                className={state === x ? "active" : ""}
                onClick={() => set(x)}
              >
                {x}
              </button>
            ))}
          </div>
          <label>
            Email
            <input name="email" type="email" required />
          </label>
          {state === "recover" && (
            <label>
              One-time recovery code
              <input name="recovery" required />
            </label>
          )}
          <label>
            {state === "recover" ? "New password" : "Password"}
            <input
              type="password"
              name="password"
              minLength={12}
              maxLength={128}
              required
            />
          </label>
          <Btn className="primary">{state}</Btn>
        </form>
      ) : (
        <>
          <h3>{session}</h3>
          {recovery && (
            <div className="warning">
              Store this one-time recovery code privately. It will disappear
              when you leave this page.<pre>{recovery}</pre>
            </div>
          )}
          <p>
            Sync sends the current configuration and cursor to your account.
            Saving with an existing title replaces that cloud copy.
          </p>
          <div className="actions">
            <Btn
              className="primary"
              icon={Cloud}
              onClick={() =>
                safe(async () => {
                  await remote("/v1/projects", trace());
                  await refresh();
                })
              }
            >
              Save to cloud
            </Btn>
            {!native && (
              <Btn
                icon={Monitor}
                onClick={() =>
                  safe(async () => {
                    const x = await remote("/v1/transfer", trace());
                    location.href = x.uri;
                  })
                }
              >
                Open in Desktop
              </Btn>
            )}
            <Btn
              onClick={() => safe(async () => stats(await remote("/v1/admin")))}
            >
              Admin stats
            </Btn>
            <Btn
              onClick={() =>
                safe(async () => {
                  try {
                    await remote("/v1/logout", {});
                  } finally {
                    clearSession();
                    if (!native) {
                      cancel();
                      window.dispatchEvent(new Event("signedout"));
                      return;
                    }
                    login("");
                    code("");
                    items([]);
                  }
                })
              }
            >
              Sign out
            </Btn>
          </div>
          {admin && <pre>{JSON.stringify(admin, null, 2)}</pre>}
          {list.map((x) => (
            <button
              key={x.id}
              className="demoRow"
              onClick={() =>
                safe(async () =>
                  open(
                    project(
                      JSON.stringify(await remote("/v1/projects/" + x.id)),
                    ),
                  ),
                )
              }
            >
              <b>{x.name}</b>
              <span>{x.updated}</span>
              <ArrowUpRight />
            </button>
          ))}
        </>
      )}
    </>
  );
}

const guide = [
  [
    "How do I test a whole project?",
    "Sign in and choose Projects → Import project. Paste a public GitHub repository URL and an optional branch or commit. For a private project, use ZIP archive or Folder to preserve nested paths. Files selects multiple files in one directory. Remove secrets first. Source stays in browser memory and is discarded when you start a new import, leave the workspace or refresh.",
    -1,
  ],
  [
    "What runs on the imported code?",
    "CHRONOS checks syntax in JS, TS, Python, Rust, Java, CSS, HTML, JSON, TOML and YAML, then resolves relative JS and TS imports. Run tests uses a separate QuickJS VM with synchronous test, describe, it, expect and basic assert support. Name suites like cart.test.ts or cart.spec.js. Async tests, external packages, browsers, databases and full application builds need the original toolchain. Report exports paths, findings and test output. Review it before sharing.",
    -1,
  ],
  [
    "Can I check a retry without a test file?",
    "Choose Retry check and select a JS or TS module. Enter an exported function taking (state, request) and returning the next JSON state. The runner delivers the request twice and compares the two results. Try the example ZIP with charge, then chargeOnce. The first function leaves 80 after retry. The corrected one keeps 90. This check covers only the selected input.",
    -1,
  ],
  [
    "How do I open a Raft scenario?",
    "Use Projects → Open scenario or drop a .chronos file or JSON into the signed-in workspace. The file describes replicas, a seed, starting balances and timed operations. Import runs a local replay. Select Cloud · Render and Run to send only the configuration to the API. For a source tree, use Import project in the web app. Use synthetic data.",
    2,
  ],
  [
    "Model your own workload",
    "Download the example. Change initial.balance, then change the two T2 debit amounts together. Both attempts must use the same ID and payload. In Builder, edit the JSON or adjust the timing visually. Operations are put, add, get and cas. Set bug to none to check the normal implementation. Save → Export .chronos keeps a portable replay.",
    2,
  ],
  [
    "Test custom Rust logic",
    "For code you own, adapt a local Rust module to the Replica, StableStore and Transport traits. Implement an Invariant to check the rule that matters to your application. The ledger example runs with cargo run --release -p chronos-engine --example ledger. Repository access is required. Rust execution requires the local toolchain.",
    2,
  ],
  [
    "Accounts and private projects",
    "Use Register with an email and a password of 12–128 bytes. Keep the one-time recovery code somewhere private. Sessions last up to 24 hours. Save locally keeps a browser copy on this device. Account → Save to cloud stores the current inputs and cursor. A matching title updates that cloud copy. Sign out on shared computers.",
    1,
  ],
  [
    "First experiment",
    "Open Leader crash. Node 3 wins the first vote for seed 42. At 585 ms the scheduler crashes the current leader. Press Space to pause. Use ← and → to walk one event at a time. Click an event to inspect the message, state changes and scheduling chain. Press B to bookmark, F for fullscreen.",
    0,
  ],
  [
    "Time travel and branches",
    "Scrub to the point of interest, then select Inject fault or Transaction. The engine reruns the schedule from the seed with the new action. Compare shows both executions at the same virtual time. A parent edge identifies the event that scheduled a message. A prior edge links events at the receiver. Neither establishes root cause alone.",
    1,
  ],
  [
    "Check a duplicate debit",
    "Run Duplicate debit, then open Verification. The faulty version reapplies T2 on retry. Minimize failure removes scheduled actions and reruns the candidate to check the same failure signature. Compare corrected restores transaction deduplication.",
    2,
  ],
  [
    "Reading checks",
    "Safety checks track elected leaders per term, committed entries by index, state fingerprints and unique effects. The independent per-key search tests legal sequential order for put, add, get and compare-and-set. It is bounded at 48 requests per key and 50,000 search states. Incomplete indicates pending operations or a truncated trace. Inconclusive means the search or convergence preconditions were insufficient. A pass applies only to that history.",
    5,
  ],
  [
    "Configuration and storage",
    "Use Builder to change timing or switch to JSON. Times are virtual milliseconds. Nodes start at 1. A zero client target follows the current leader. Use unique transaction IDs except when retrying the same operation. Compare-and-set writes only if the previous integer equals expect. Empty links selects a full mesh. Snapshot compaction retains deduplication state. Media faults model logical damage or fencing, with restoration from a retained clean image in standard mode.",
    10,
  ],
  [
    "Cloud execution",
    "Select Cloud and Run to send your configuration to Render. Free services can sleep. Allow a minute for a cold start. Limits are 15 replicas, 128 actions, 20 virtual seconds, 18,000 events and two concurrent tasks. A truncated run carries a reason. For larger experiments, reduce the draft, split campaigns or export to Desktop. Cloud accounts depend on database availability.",
    11,
  ],
  [
    "Portable projects",
    "Save writes to this browser or the desktop SQLite database. Export creates a .chronos file with the seed, actions, engine version, cursor, bookmarks and trace. Import validates and regenerates the trace instead of trusting recorded results. Use a matching engine to reproduce the original order. Import the result into the browser and explicitly save to cloud to synchronize.",
    7,
  ],
  [
    "Desktop and isolation",
    "Use Windows 10 or 11 x64 with WebView2. Native mode runs Rust on your computer. Local processes starts one worker per replica over private pipes with a write-ahead journal in the application data folder. The scheduler still controls virtual delivery. Eco, Balanced and Performance tune parallel work. Campaigns save each completed seed. Reopen Campaigns to resume interrupted work.",
    6,
  ],
  [
    "API and CLI",
    "GET /healthz returns limits. POST a configuration to /v1/run for JSON or /v1/stream for server-sent events. The command chronos run 1 produces a report. chronos check path.chronos exits with code 2 for failures or incomplete checking. chronos local 1 fresh-directory creates isolated replica journals.",
    4,
  ],
];
function Docs({ demo, demos, locked = false }: any) {
  const [q, set] = use("");
  return (
    <div className="section docs">
      <Title label="Field guide">Documentation</Title>
      <Resources />
      <input
        type="search"
        placeholder="Search guides, checks, commands…"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      {guide
        .filter((a) => a.join(" ").toLowerCase().includes(q.toLowerCase()))
        .map(([title, body, i]: any) => (
          <details key={title} open={!!q || i === 0}>
            <summary>{title}</summary>
            <p>{body}</p>
            {i === -1 ? (
              <div className="actions">
                <a
                  className="btn primary"
                  href={native ? site + "/#import" : "#import"}
                >
                  Import project
                </a>
                <a
                  className="btn"
                  href={native ? site + "/checkout.zip" : "./checkout.zip"}
                  download
                >
                  Example ZIP
                </a>
              </div>
            ) : (
              <Btn
                icon={Play}
                disabled={!locked && !demos.length}
                onClick={() => demo(i)}
              >
                {locked ? "Sign in to run" : "Run example"}
              </Btn>
            )}
          </details>
        ))}
    </div>
  );
}
function DownloadPage() {
  const [release, set] = use<any>(),
    [fail, issue] = use(false);
  effect(() => {
    fetch(native ? site + "/release.json" : "./release.json")
      .then((r) => r.json())
      .then(set)
      .catch(() => issue(true));
  }, []);
  return (
    <div className="section docs">
      <Title label="CHRONOS Desktop · x64">Run the lab offline.</Title>
      <p>
        Run larger traces on your own CPU, compare isolated replica processes
        and keep projects on your machine. The app includes the Rust engine, the
        workspace and a local SQLite store.
      </p>
      {release ? (
        <>
          <a
            className="btn primary big"
            href={site + "/" + release.file}
            download
          >
            <Download size={18} /> Download for Windows ·{" "}
            {(release.bytes / 1048576).toFixed(1)} MB
          </a>
          <p>
            v{release.version} · {release.date} · Windows 10/11 x64 · Unsigned
            preview
          </p>
          <div className="warning">{release.status}</div>
          <h3>Verify the download</h3>
          <p>
            In PowerShell, run the following command from Downloads and compare
            the SHA-256 value.
          </p>
          <pre>Get-FileHash .\{release.file} -Algorithm SHA256</pre>
          <pre>{release.sha256}</pre>
        </>
      ) : (
        <p>
          {fail
            ? "Release metadata unavailable. Check your connection."
            : "Checking the latest release…"}
        </p>
      )}
      <h3>Install and launch</h3>
      <ol>
        <li>
          Check that Microsoft Edge WebView2 Runtime is installed. Use the{" "}
          <a href="https://developer.microsoft.com/microsoft-edge/webview2/">
            Microsoft installer
          </a>{" "}
          if required.
        </li>
        <li>
          Check the SHA-256 and run the setup file. This build is unsigned and
          may trigger SmartScreen. Only proceed if you trust its origin.
        </li>
        <li>
          Launch CHRONOS from Start. Choose a scenario or import a .chronos
          file. Switch to Native Rust for offline execution.
        </li>
      </ol>
      <h3>Release history</h3>
      <p>
        0.1.0 · First preview with Raft replay, scenario editing, verification,
        minimization and campaigns.{" "}
        <a href={repo + "/releases"}>Private releases ↗</a>
      </p>
      <p>
        Remove the app in Windows Settings → Apps. Export projects first.
        User-created data is retained in the local application data directory.
      </p>
    </div>
  );
}

function Resources() {
  return (
    <div className="actions resources">
      <a
        className="btn"
        href="./CHRONOS-Quickstart.pdf"
        target="_blank"
        rel="noreferrer"
      >
        <BookOpen size={16} />
        One-page guide
      </a>
      <a className="btn" href="./duplicate-debit.chronos" download>
        <Download size={16} />
        Example project
      </a>
    </div>
  );
}
function Preview() {
  const [record, set] = use<any>(),
    [cursor, tick] = use(42),
    [playing, play] = use(options.motion),
    [failed, fail] = use(false);
  effect(() => {
    fetch("./preview.json")
      .then((r) => r.json())
      .then(set)
      .catch(() => fail(true));
  }, []);
  const frame = useMemo(
    () => record && states(record.config, record.events),
    [record],
  );
  effect(() => {
    if (!record || !playing) return;
    const timer = setInterval(
      () => tick((i) => (i + 1) % record.events.length),
      48,
    );
    return () => clearInterval(timer);
  }, [playing, record]);
  if (!record)
    return (
      <div className="stage loading">
        {failed
          ? "Preview unavailable. Open the guide below."
          : "Loading recorded trace…"}
      </div>
    );
  const events = record.events,
    e = events[cursor - 1];
  return (
    <div className="stage">
      <div className="strip">
        <span>
          <i /> TRACE REPLAY &nbsp; / &nbsp; RAFT
        </span>
        <span>SEED {record.config.seed}</span>
      </div>
      <div inert>
        <Network
          nodes={frame(cursor)}
          events={events.slice(Math.max(0, cursor - 9), cursor)}
          select={() => {}}
        />
      </div>
      <div className="strip stagefoot">
        <Btn
          className="bare"
          title={playing ? "Pause replay" : "Play replay"}
          icon={playing ? Pause : Play}
          onClick={() => play(!playing)}
        />
        <span>{e?.at ?? 0} ms</span>
        <span className="ellipsis">
          {e ? "N" + e.to + " " + e.label : "Boot cluster"}
        </span>
        <span>
          {cursor} / {events.length}
        </span>
      </div>
    </div>
  );
}
function Landing({ enter }: any) {
  return (
    <div className="landing">
      <section className="hero">
        <div className="copy">
          <div className="over">
            <i /> Distributed systems lab
          </div>
          <h1>
            Break the cluster.
            <br />
            <em>Replay the failure.</em>
          </h1>
          <p>
            What happens if a server crashes during a payment? Watch five
            replicas elect a new leader, then test your own sequence of
            transactions and failures.
          </p>
          <div className="actions">
            <Btn className="primary big" onClick={enter}>
              <Play size={16} fill="currentColor" />
              Open lab
            </Btn>
            <a href="#docs" className="btn big">
              <BookOpen size={17} />
              Read the docs
            </a>
          </div>
          <div className="hint">
            <Check size={14} /> Sign in to experiment <span /> Offline on
            Windows
          </div>
        </div>
        <Preview />
      </section>
      <section className="band">
        <div>
          <span>01</span>
          <h3>Describe a transaction</h3>
          <p>
            Give a debit an ID and send it twice. A retry should affect the
            balance once.
          </p>
        </div>
        <div>
          <span>02</span>
          <h3>Make the failure repeatable</h3>
          <p>
            Choose a seed and schedule a crash. The same inputs reproduce the
            same message order.
          </p>
        </div>
        <div>
          <span>03</span>
          <h3>Find the first bad event</h3>
          <p>
            Rewind the trace, inspect each replica and compare the result with
            the corrected implementation.
          </p>
        </div>
      </section>
      <section className="section introdocs">
        <Title
          label="Documentation"
          right={
            <a className="btn" href="#docs">
              All guides <ArrowRight size={16} />
            </a>
          }
        >
          Test a project
        </Title>
        <p>
          Start with a public GitHub link, a ZIP, a folder or a selection of
          files. CHRONOS follows local imports and runs supported JavaScript and
          TypeScript tests in your browser. No .chronos file required.
        </p>
        <div className="actions">
          <a className="btn primary" href="#import">
            Import project
          </a>
          <a className="btn" href="./checkout.zip" download>
            Example ZIP
          </a>
        </div>
        <ol className="howto">
          <li>
            <b>Open the checkout project</b>
            <span>
              Download the four-file ZIP. Sign in, choose ZIP archive and select
              the file. Review the modules and their imports.
            </span>
          </li>
          <li>
            <b>Find the failing test</b>
            <span>
              Choose Run tests. Two tests pass. One exposes a double debit when
              the same payment arrives twice.
            </span>
          </li>
          <li>
            <b>Verify the fix</b>
            <span>
              Open Retry check. Run charge, then chargeOnce. The corrected
              function keeps the balance at 90 after the retry.
            </span>
          </li>
        </ol>
        <h3>Explore a Raft replay</h3>
        <p>
          For a distributed simulation, select Projects → Open scenario and
          choose the example below. Inspect event 145 in Verification, then
          select Compare corrected.
        </p>
        <Resources />
      </section>
    </div>
  );
}
function SignIn({ accept }: any) {
  const [mode, set] = use("login"),
    [pending, wait] = use(false),
    [message, msg] = use(""),
    [issued, code] = use<any>();
  async function submit(e: any) {
    e.preventDefault();
    if (pending) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    wait(true);
    msg("");
    try {
      const a = await remote("/v1/auth/" + mode, data, undefined, 100000);
      if (a.recovery) code(a);
      else await accept(a);
    } catch (e) {
      msg(error(e));
    } finally {
      wait(false);
    }
  }
  return (
    <section className="section gate">
      <div className="over">
        <i /> Private workspace
      </div>
      <h2>
        {issued
          ? "Keep your recovery code"
          : mode === "register"
            ? "Create your account"
            : mode === "recover"
              ? "Reset your password"
              : "Sign in to CHRONOS"}
      </h2>
      {issued ? (
        <>
          <p>
            This code resets your password once. Store it privately before
            continuing.
          </p>
          <pre>{issued.recovery}</pre>
          <Btn className="primary" onClick={() => accept(issued)}>
            Continue to lab
          </Btn>
        </>
      ) : (
        <form className="login" onSubmit={submit}>
          <div className="switch">
            {["login", "register", "recover"].map((k, i) => (
              <button
                type="button"
                key={k}
                disabled={pending}
                className={k === mode ? "active" : ""}
                onClick={() => {
                  set(k);
                  msg("");
                }}
              >
                {["Sign in", "Register", "Recover"][i]}
              </button>
            ))}
          </div>
          <label>
            Email
            <input type="email" name="email" required autoComplete="email" />
          </label>
          {mode === "recover" && (
            <label>
              One-time recovery code
              <input name="recovery" required />
            </label>
          )}
          <label>
            {mode === "recover" ? "New password" : "Password"}
            <input
              type="password"
              name="password"
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              minLength={12}
              maxLength={128}
              required
            />
          </label>
          <p>
            Use 12–128 bytes. Keep your recovery code safe. There is no email
            reset.
          </p>
          <Btn className="primary" disabled={pending}>
            {pending
              ? "Connecting…"
              : mode === "login"
                ? "Sign in to lab"
                : mode === "register"
                  ? "Create account"
                  : "Reset password"}
          </Btn>
          {pending && (
            <p role="status">The cloud service can take a minute to wake up.</p>
          )}
          {message && <p role="alert">{message}</p>}
        </form>
      )}
    </section>
  );
}
function Gateway() {
  const [route, routeSet] = use(page),
    [verified, verify] = use(""),
    [retry, refresh] = use(0),
    [message, msg] = use(""),
    [menu, toggle] = use(false),
    [theme, themeSet] = use(options.theme);
  const external = ["home", "docs", "download"].includes(route);
  const token = sessionStorage.getItem("session");
  function signOut() {
    clearSession();
    cancel();
    verify("");
    msg("");
    refresh((i) => i + 1);
  }
  effect(() => {
    function change() {
      routeSet(page());
      toggle(false);
      window.scrollTo(0, 0);
    }
    addEventListener("hashchange", change);
    addEventListener("signedout", signOut);
    return () => {
      removeEventListener("hashchange", change);
      removeEventListener("signedout", signOut);
    };
  }, []);
  effect(() => {
    document.documentElement.dataset.theme = theme;
    prefs({ theme });
  }, [theme]);
  effect(() => {
    if (external || !token) return;
    let alive = true;
    async function check() {
      try {
        const a = await remote("/v1/session", undefined, undefined, 90000);
        if (alive && sessionStorage.getItem("session") === token) {
          sessionStorage.setItem("uid", String(a.id));
          sessionStorage.setItem("email", a.email);
          verify(token!);
          msg("");
        }
      } catch (e) {
        if (alive) {
          verify("");
          msg(error(e));
        }
      }
    }
    check();
    const t = setInterval(check, 300000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [external, token, retry]);
  function accept(a: any) {
    sessionStorage.setItem("session", a.token);
    msg("");
    refresh((i) => i + 1);
  }
  if (!external && token && verified === token) return <App key={verified} />;
  const enter = () => go("lab");
  return (
    <>
      <nav>
        <Brand />
        <div className={"links " + (menu ? "shown" : "")}>
          <a href="#docs">Documentation</a>
          <a href="#import">Test code</a>
          <a href="#download">Desktop</a>
          <a href="./CHRONOS-Quickstart.pdf" target="_blank" rel="noreferrer">
            PDF guide <ArrowUpRight size={14} />
          </a>
        </div>
        <div className="actions">
          <Btn
            className="bare"
            title="Toggle theme"
            icon={theme === "dark" ? Sun : Moon}
            onClick={() => themeSet(theme === "dark" ? "light" : "dark")}
          />
          <Btn className="primary" onClick={enter}>
            {token ? "Open lab" : "Sign in"}
            <ArrowUpRight size={16} />
          </Btn>
          <Btn
            className="mobile"
            icon={Menu}
            title="Menu"
            onClick={() => toggle(!menu)}
          />
        </div>
      </nav>
      {route === "home" ? (
        <Landing enter={enter} />
      ) : route === "docs" ? (
        <Docs
          locked={!token}
          demos={[1]}
          demo={(i: number) => {
            sessionStorage.setItem("example", String(i));
            enter();
          }}
        />
      ) : route === "download" ? (
        <DownloadPage />
      ) : token ? (
        <section className="section gate">
          <h2>{message ? "Session check failed" : "Checking session…"}</h2>
          <p>{message || "Allow a minute for the cloud service to start."}</p>
          {message && (
            <Btn
              onClick={() => {
                msg("");
                refresh((i) => i + 1);
              }}
            >
              Retry
            </Btn>
          )}
          <Btn onClick={signOut}>Back to sign in</Btn>
        </section>
      ) : (
        <SignIn accept={accept} />
      )}
      <footer>
        <Brand />
        <span>Engine v{version}</span>
        <a href="#docs">Documentation</a>
        <a href="#download">Windows</a>
        <a href={repo}>Private repository ↗</a>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  native ? <App /> : <Gateway />,
);
