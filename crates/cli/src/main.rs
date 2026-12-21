use chronos_engine::{config::*, raft::*, *};
use serde_json::{json, Value};
use std::{
    fs::{self, OpenOptions},
    io::{self, BufRead, BufReader, Write},
    path::PathBuf,
    process::{Child, ChildStdout, Command, Stdio},
};
fn checksum(b: &[u8]) -> u32 {
    b.iter()
        .fold(2166136261u32, |a, v| (a ^ *v as u32).wrapping_mul(16777619))
}
fn worker(dir: PathBuf, id: usize) -> Result<(), Box<dyn std::error::Error>> {
    let path = dir.join(format!("node-{id}.wal"));
    let mut input = io::stdin().lock().lines();
    let c: Config = serde_json::from_str(&input.next().ok_or("configuration")??)?;
    let mut n = Node::new(id, &c);
    n.deadline = Simulation::new(c.clone())?.nodes[id].deadline;
    if path.exists() {
        for line in BufReader::new(fs::File::open(&path)?).lines() {
            let line = line?;
            let Some((sum, record)) = line.split_once(' ') else {
                break;
            };
            if sum.parse::<u32>()? != checksum(record.as_bytes()) {
                return Err("WAL integrity check failed".into());
            }
            n.disk = serde_json::from_str(record)?;
        }
    }
    let mut wal = OpenOptions::new()
        .create(true)
        .write(true)
        .append(true)
        .open(path)?;
    for line in input {
        let (at, timeout, from, m): (u64, u64, usize, Msg) = serde_json::from_str(&line?)?;
        let before = n.disk.clone();
        let effects = n.handle(&c, at, timeout, from, m);
        if n.disk != before {
            let b = serde_json::to_string(&n.disk)?;
            writeln!(wal, "{} {}", checksum(b.as_bytes()), b)?;
            wal.sync_data()?;
            if before.base.index != n.disk.base.index {
                let snapshot = dir.join(format!("node-{id}.snap"));
                let tmp = snapshot.with_extension("tmp");
                {
                    let mut handle = fs::File::create(&tmp)?;
                    handle.write_all(b.as_bytes())?;
                    handle.sync_all()?;
                }
                fs::rename(tmp, snapshot)?;
            }
        }
        println!("{}", serde_json::to_string(&(&n, effects))?);
    }
    Ok(())
}
struct Children {
    dir: PathBuf,
    nodes: std::collections::BTreeMap<usize, (Child, BufReader<ChildStdout>)>,
}
impl Drop for Children {
    fn drop(&mut self) {
        for (p, _) in self.nodes.values_mut() {
            let _ = p.kill();
            let _ = p.wait();
        }
    }
}
impl Adapter for Children {
    fn dispatch(
        &mut self,
        n: &mut Node,
        c: &Config,
        at: u64,
        timeout: u64,
        from: usize,
        m: Msg,
    ) -> Result<Vec<Effect>, String> {
        let action = || -> Result<Vec<Effect>, Box<dyn std::error::Error>> {
            let id = n.id;
            let crash = matches!(&m,Msg::Fault(a) if a.op=="crash");
            if !n.up && !matches!(&m,Msg::Fault(a) if a.op=="restart") {
                return Ok(n.handle(c, at, timeout, from, m));
            }
            if !self.nodes.contains_key(&id) {
                let mut command = Command::new(std::env::current_exe()?);
                #[cfg(windows)]
                {
                    use std::os::windows::process::CommandExt;
                    command.creation_flags(0x08000000);
                }
                let mut p = command
                    .arg("_worker")
                    .arg(&self.dir)
                    .arg(id.to_string())
                    .stdin(Stdio::piped())
                    .stdout(Stdio::piped())
                    .spawn()?;
                let stdout = BufReader::new(p.stdout.take().unwrap());
                writeln!(p.stdin.as_mut().unwrap(), "{}", serde_json::to_string(c)?)?;
                self.nodes.insert(id, (p, stdout));
            }
            let (p, reader) = self.nodes.get_mut(&id).unwrap();
            writeln!(
                p.stdin.as_mut().unwrap(),
                "{}",
                json!([at, timeout, from, m])
            )?;
            let mut line = String::new();
            reader.read_line(&mut line)?;
            let (next, out): (Node, Vec<Effect>) = serde_json::from_str(&line)?;
            *n = next;
            if crash {
                p.kill()?;
                p.wait()?;
                self.nodes.remove(&id);
            }
            Ok(out)
        };
        action().map_err(|e| e.to_string())
    }
}
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<_> = std::env::args().collect();
    let mode = args.get(1).map(String::as_str).unwrap_or("help");
    if mode == "_worker" {
        return worker(args[2].clone().into(), args[3].parse()?);
    }
    if mode == "examples" {
        println!("{}", json!(examples()));
        return Ok(());
    }
    if mode == "help" {
        println!("chronos examples | run | check | local | minimize | bench <file.chronos or scenario 1–12> [iterations or fresh local directory]");
        return Ok(());
    }
    let arg = args.get(2).ok_or("missing scenario")?;
    let cfg: Config = if let Ok(n) = arg.parse::<usize>() {
        serde_json::from_value(
            examples()
                .get(n.wrapping_sub(1))
                .ok_or("invalid scenario")?["config"]
                .clone(),
        )?
    } else {
        let v: Value = serde_json::from_slice(&fs::read(arg)?)?;
        if v.get("engine").is_some() && v["engine"] != VERSION {
            return Err("Incompatible engine version".into());
        }
        serde_json::from_value(v.get("config").unwrap_or(&v).clone())?
    };
    cfg.validate()?;
    match mode {
        "local" => {
            let dir = PathBuf::from(args.get(3).ok_or("supply a new directory for local WALs")?);
            fs::create_dir(&dir)?;
            let mut adapter = Children {
                dir,
                nodes: Default::default(),
            };
            println!(
                "{}",
                serde_json::to_string(&Simulation::new(cfg)?.run(
                    &mut adapter,
                    100000,
                    128 << 20,
                    || false
                )?)?
            )
        }
        "run" | "check" => {
            let r = simulate(cfg, 100000)?;
            println!("{}", serde_json::to_string(&r)?);
            if mode == "check" && (!r.issues.is_empty() || !r.complete || r.linear != "passed") {
                std::process::exit(2)
            }
        }
        "minimize" => println!("{}", minimize(cfg, 50000)?),
        "bench" => {
            let count: usize = args.get(3).map(|s| s.parse()).transpose()?.unwrap_or(100);
            let start = std::time::Instant::now();
            let mut total = 0;
            let mut size = 0;
            let mut issues = 0;
            for i in 0..count {
                let mut c = cfg.clone();
                c.seed = c.seed.wrapping_add(i as u32);
                let r = simulate(c, 100000)?;
                total += r.events.len();
                size += serde_json::to_vec(&r)?.len();
                issues += usize::from(!r.issues.is_empty())
            }
            let elapsed = start.elapsed().as_secs_f64();
            println!(
                "{}",
                json!({"runs":count,"events":total,"failures":issues,"bytes":size,"elapsedSec":elapsed,"eventsPerSecond":total as f64/elapsed})
            )
        }
        _ => return Err("unknown command".into()),
    }
    Ok(())
}
