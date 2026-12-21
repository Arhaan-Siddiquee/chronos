#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use chronos_engine::{config::Config, request, Memory, Simulation};
use rusqlite::{params, Connection};
use serde_json::{json, Value};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicU64, AtomicUsize, Ordering},
        Mutex,
    },
};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_notification::NotificationExt;
type Res<T> = Result<T, String>;
static ACTIVE: AtomicUsize = AtomicUsize::new(0);
static CANCEL: AtomicU64 = AtomicU64::new(0);
struct Ticket;
impl Drop for Ticket {
    fn drop(&mut self) {
        ACTIVE.fetch_sub(1, Ordering::SeqCst);
    }
}
struct Db(Mutex<Connection>);
fn error(e: impl ToString) -> String {
    e.to_string()
}
#[tauri::command]
async fn compute(data: String, limit: usize, mem: usize, workers: usize) -> Res<String> {
    let count = std::thread::available_parallelism().map_or(1, |n| n.get());
    let max = workers.clamp(1, count.min(12));
    if ACTIVE.fetch_add(1, Ordering::SeqCst) >= max {
        ACTIVE.fetch_sub(1, Ordering::SeqCst);
        return Err("All local workers in use".into());
    }
    let ticket = Ticket;
    let generation = CANCEL.load(Ordering::SeqCst);
    tauri::async_runtime::spawn_blocking(move || {
        let _ticket = ticket;
        if data.len() > 1048576 {
            return Err("Input exceeds 1 MiB".into());
        }
        let v: Value = serde_json::from_str(&data).map_err(error)?;
        if v["mode"] == "examples" || v["mode"] == "minimize" {
            return request(&data, limit.min(50000));
        }
        let config: Config = serde_json::from_value(v["config"].clone()).map_err(error)?;
        let report = Simulation::new(config)?.run(
            &mut Memory,
            limit.clamp(500, 500000),
            (mem.clamp(32, 2048) << 20) / max,
            || CANCEL.load(Ordering::SeqCst) != generation,
        )?;
        serde_json::to_string(&report).map_err(error)
    })
    .await
    .map_err(error)?
}
#[tauri::command]
fn cancel() {
    CANCEL.fetch_add(1, Ordering::SeqCst);
}
#[tauri::command]
fn store(
    db: tauri::State<Db>,
    key: String,
    body: Option<String>,
    quota: usize,
) -> Res<Option<String>> {
    if key.len() > 180 {
        return Err("Name too long".into());
    }
    let db = db.0.lock().map_err(error)?;
    if let Some(data) = body {
        let used: usize = db
            .query_row(
                "SELECT coalesce(sum(length(cast(body as blob))),0) FROM records WHERE name<>?1",
                [&key],
                |r| r.get(0),
            )
            .map_err(error)?;
        if used + data.len() > quota.clamp(8, 8192) * 1048576 {
            return Err("Storage quota reached. Export and remove older runs.".into());
        }
        db.execute(
            "INSERT OR REPLACE INTO records(name,body,updated) VALUES(?1,?2,unixepoch())",
            params![key, data],
        )
        .map_err(error)?;
        return Ok(None);
    }
    use rusqlite::OptionalExtension;
    db.query_row("SELECT body FROM records WHERE name=?1", [key], |row| {
        row.get(0)
    })
    .optional()
    .map_err(error)
}
fn read_file(path: &Path) -> Res<String> {
    if path.to_string_lossy().starts_with(r"\\")
        || path.extension().and_then(|s| s.to_str()) != Some("chronos")
        || !path.is_file()
        || path.metadata().map_err(error)?.len() > 16777216
    {
        return Err("Select a local .chronos file up to 16 MiB".into());
    }
    fs::read_to_string(path).map_err(error)
}
#[tauri::command]
async fn open_file(app: AppHandle) -> Res<Option<String>> {
    let file = app
        .dialog()
        .file()
        .add_filter("CHRONOS", &["chronos"])
        .blocking_pick_file();
    file.map(|p| read_file(&p.into_path().map_err(error)?))
        .transpose()
}
#[tauri::command]
async fn save_file(app: AppHandle, data: String, report: bool) -> Res<bool> {
    let ext = if report { "json" } else { "chronos" };
    if let Some(p) = app
        .dialog()
        .file()
        .set_file_name(format!("experiment.{ext}"))
        .add_filter("CHRONOS", &[ext])
        .blocking_save_file()
    {
        let path = p.into_path().map_err(error)?;
        if path.extension().and_then(|v| v.to_str()) != Some(ext) {
            return Err("Incorrect file extension".into());
        }
        fs::write(path, data).map_err(error)?;
        Ok(true)
    } else {
        Ok(false)
    }
}
#[tauri::command]
async fn hardware() -> Res<Value> {
    tauri::async_runtime::spawn_blocking(||{
 let mut sys=sysinfo::System::new();sys.refresh_memory();sys.refresh_cpu_usage();
 std::thread::sleep(sysinfo::MINIMUM_CPU_UPDATE_INTERVAL);sys.refresh_cpu_usage();
 let disk=sysinfo::Disks::new_with_refreshed_list();let space=disk.list().iter().map(|d|d.available_space()).sum::<u64>();
 json!({"cores":sys.cpus().len(),"cpu":sys.global_cpu_usage(),"used":sys.used_memory(),"total":sys.total_memory(),"free":space,"workers":ACTIVE.load(Ordering::SeqCst)})
 }).await.map_err(error)
}
#[tauri::command]
fn notify_done(app: AppHandle) -> Res<()> {
    app.notification()
        .builder()
        .title("CHRONOS")
        .body("Campaign finished. Review the recorded results.")
        .show()
        .map_err(error)
}
fn accept(arg: &str) -> Option<Value> {
    if let Some(t) = arg.strip_prefix("chronos://open/") {
        if t.len() == 64 && t.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Some(json!({"token":t}));
        }
        return None;
    }
    let p = PathBuf::from(arg);
    if p.is_absolute() {
        if let Ok(data) = read_file(&p) {
            return Some(json!({"data":data}));
        }
    }
    None
}
#[tauri::command]
fn initial() -> Option<Value> {
    std::env::args().skip(1).find_map(|s| accept(&s))
}
#[tauri::command]
async fn processes(app: AppHandle, config: String) -> Res<String> {
    let c: Config = serde_json::from_str(&config).map_err(error)?;
    c.validate()?;
    if c.nodes > 15 || c.duration > 20000 || c.actions.len() > 128 {
        return Err(
            "Process mode supports up to 15 replicas, 20 seconds and 128 operations.".into(),
        );
    }
    tauri::async_runtime::spawn_blocking(move || {
        let exe = std::env::current_exe()
            .map_err(error)?
            .with_file_name("chronos-cli.exe");
        let root = app
            .path()
            .app_local_data_dir()
            .map_err(error)?
            .join("clusters");
        fs::create_dir_all(&root).map_err(error)?;
        let path = root.join(
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map_err(error)?
                .as_nanos()
                .to_string(),
        );
        fs::create_dir(&path).map_err(error)?;
        let cfg = path.join("input.chronos");
        fs::write(&cfg, config).map_err(error)?;
        let mut cmd = std::process::Command::new(exe);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000);
        }
        let r = cmd
            .arg("local")
            .arg(cfg)
            .arg(path.join("nodes"))
            .output()
            .map_err(error)?;
        if !r.status.success() {
            return Err(String::from_utf8_lossy(&r.stderr).into_owned());
        }
        String::from_utf8(r.stdout).map_err(error)
    })
    .await
    .map_err(error)?
}
fn main() {
    tauri::Builder::default()
 .plugin(tauri_plugin_single_instance::init(|app,args,_|{if let Some(w)=app.get_webview_window("main"){let _=w.set_focus();}for arg in args.iter().skip(1){if let Some(data)=accept(arg){let _=app.emit("incoming",data);}}}))
 .plugin(tauri_plugin_deep_link::init()).plugin(tauri_plugin_dialog::init()).plugin(tauri_plugin_notification::init())
 .setup(|app|{let dir=app.path().app_local_data_dir()?;fs::create_dir_all(&dir)?;let db=Connection::open(dir.join("chronos.sqlite"))?;
 db.execute_batch("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;CREATE TABLE IF NOT EXISTS records(name TEXT PRIMARY KEY,body TEXT NOT NULL,updated INTEGER NOT NULL);")?;
 app.manage(Db(Mutex::new(db)));Ok(())})
 .on_window_event(|window,event|{if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop{paths,..})=event{if let Some(v)=paths.first().and_then(|p|accept(&p.to_string_lossy())){let _=window.emit("incoming",v);}}})
 .invoke_handler(tauri::generate_handler![compute,store,open_file,save_file,hardware,notify_done,cancel,initial,processes])
 .run(tauri::generate_context!()).expect("CHRONOS startup failed")
}
