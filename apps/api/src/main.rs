use argon2::{password_hash::SaltString, Argon2, PasswordHash, PasswordHasher, PasswordVerifier};
use axum::{
    extract::{DefaultBodyLimit, Path, Query, Request, State},
    http::{header, HeaderMap, StatusCode},
    middleware::{from_fn_with_state, Next},
    response::{
        sse::{Event, Sse},
        IntoResponse, Response,
    },
    routing::{get, post},
    Json, Router,
};
use chronos_engine::{config::*, *};
use rand::rngs::OsRng;
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::{postgres::PgPoolOptions, PgPool, Row};
use std::{
    collections::HashMap,
    env,
    io::{Read, Write},
    sync::Arc,
    time::{Duration, Instant},
};
use tokio::sync::{Mutex, Semaphore};
use tower_http::{compression::CompressionLayer, cors::CorsLayer};
type App = Arc<Services>;
struct Services {
    pool: Option<PgPool>,
    slots: Arc<Semaphore>,
    requests: Mutex<HashMap<String, (Instant, u32)>>,
    events: usize,
    ms: u64,
    bytes: usize,
}
#[derive(Debug)]
struct Error(u16, String);
impl IntoResponse for Error {
    fn into_response(self) -> Response {
        (
            StatusCode::from_u16(self.0).unwrap(),
            Json(json!({"error":self.1})),
        )
            .into_response()
    }
}
impl From<sqlx::Error> for Error {
    fn from(e: sqlx::Error) -> Self {
        if matches!(e, sqlx::Error::RowNotFound) {
            return err(404, "Record unavailable");
        }
        eprintln!(
            "db operation failed: {:?}",
            e.as_database_error().map(|x| x.code())
        );
        err(503, "Database request failed")
    }
}
fn err(code: u16, s: &str) -> Error {
    Error(code, s.into())
}
type Result<T> = std::result::Result<T, Error>;
type Reply = Result<Json<Value>>;
fn db(s: &Services) -> Result<&PgPool> {
    s.pool.as_ref().ok_or(err(
        503,
        "Private cloud storage is offline. Use local projects.",
    ))
}
fn token() -> String {
    use rand::RngCore;
    let mut b = [0; 32];
    OsRng.fill_bytes(&mut b);
    b.iter().map(|x| format!("{x:02x}")).collect()
}
fn hash(s: &str) -> String {
    format!("{:x}", Sha256::digest(s.as_bytes()))
}
fn bearer(h: &HeaderMap) -> Result<String> {
    Ok(hash(
        h.get(header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.strip_prefix("Bearer "))
            .filter(|s| s.len() == 64)
            .ok_or(err(401, "Sign in required"))?,
    ))
}
async fn user(s: &Services, h: &HeaderMap) -> Result<i64> {
    sqlx::query_scalar("select owner from sessions where token=$1 and expires>now()")
        .bind(bearer(h)?)
        .fetch_optional(db(s)?)
        .await?
        .ok_or(err(401, "Session expired"))
}
fn busy() -> Error {
    err(429, "Capacity reached. Retry later or use local execution.")
}
async fn guard(State(s): State<App>, req: Request, next: Next) -> Response {
    let key = req
        .headers()
        .get("x-forwarded-for")
        .and_then(|x| x.to_str().ok())
        .unwrap_or("local")
        .rsplit(',')
        .next()
        .unwrap()
        .trim()
        .to_string();
    let auth = req.uri().path().contains("/auth/");
    {
        let mut m = s.requests.lock().await;
        m.retain(|_, v| v.0.elapsed().as_secs() < 60);
        if m.len() >= 4096 {
            return busy().into_response();
        }
        for (k, max) in [
            ("total".to_string(), 480),
            (format!("{key}/{auth}"), if auth { 12 } else { 90 }),
        ] {
            let v = m.entry(k).or_insert((Instant::now(), 0));
            v.1 += 1;
            if v.1 > max {
                return busy().into_response();
            }
        }
    }
    let path = req.uri().path().to_owned();
    let now = Instant::now();
    let mut response = next.run(req).await;
    response
        .headers_mut()
        .insert(header::CACHE_CONTROL, "no-store".parse().unwrap());
    response
        .headers_mut()
        .insert("x-content-type-options", "nosniff".parse().unwrap());
    eprintln!(
        "{}",
        json!({"route":path,"status":response.status().as_u16(),"ms":now.elapsed().as_millis()})
    );
    response
}
#[derive(Deserialize)]
struct Account {
    email: String,
    password: String,
    recovery: Option<String>,
}
async fn account(State(s): State<App>, Path(mode): Path<String>, Json(a): Json<Account>) -> Reply {
    let pool = db(&s)?;
    let email = a.email.trim().to_lowercase();
    if email.len() > 200
        || !email
            .split_once('@')
            .is_some_and(|(n, d)| !n.is_empty() && d.contains('.') && !d.contains('@'))
        || email.chars().any(char::is_whitespace)
        || !(12..=128).contains(&a.password.len())
    {
        return Err(err(
            400,
            "Use a valid email and a password of 12–128 bytes.",
        ));
    }
    let permit = s.slots.clone().try_acquire_owned().map_err(|_| busy())?;
    let existing: Option<(i64, String)> =
        sqlx::query_as("select id,password from users where email=$1")
            .bind(&email)
            .fetch_optional(pool)
            .await?;
    let login = mode == "login";
    let encoded = existing.clone().map(|x| x.1);
    let pass = tokio::task::spawn_blocking(move || {
        let _permit = permit;
        let engine = Argon2::default();
        if login {
            if let Some(ref data) = encoded {
                let p = PasswordHash::new(data).ok()?;
                {
                    return engine
                        .verify_password(a.password.as_bytes(), &p)
                        .ok()
                        .map(|_| String::new());
                }
            }
        }
        engine
            .hash_password(a.password.as_bytes(), &SaltString::generate(&mut OsRng))
            .ok()
            .map(|x| x.to_string())
    })
    .await
    .map_err(|_| busy())?
    .ok_or(err(401, "Invalid credentials"))?;
    let mut t = pool.begin().await?;
    let recovery = token();
    let id:i64=match mode.as_str(){
 "register"=>sqlx::query_scalar("insert into users(email,password,recovery) values($1,$2,$3) on conflict do nothing returning id").bind(&email).bind(pass).bind(hash(&recovery)).fetch_optional(&mut *t).await?.ok_or(err(409,"Unable to register that address"))?,
 "login"=>existing.ok_or(err(401,"Invalid credentials"))?.0,
 "recover"=>{let id:i64=sqlx::query_scalar("update users set password=$1,recovery=$2 where email=$3 and recovery=$4 returning id").bind(pass).bind(hash(&recovery)).bind(&email).bind(hash(&a.recovery.unwrap_or_default())).fetch_optional(&mut *t).await?.ok_or(err(401,"Invalid recovery code"))?;sqlx::query("delete from sessions where owner=$1").bind(id).execute(&mut *t).await?;id},
 _=>return Err(err(404,"Unknown authentication action"))};
    let session = token();
    sqlx::query("insert into sessions values($1,$2,now()+interval '24 hours')")
        .bind(hash(&session))
        .bind(id)
        .execute(&mut *t)
        .await?;
    sqlx::query("insert into audit(owner,action) values($1,$2)")
        .bind(id)
        .bind(mode)
        .execute(&mut *t)
        .await?;
    t.commit().await?;
    Ok(Json(
        json!({"token":session,"email":email,"recovery":(!login).then_some(recovery)}),
    ))
}
async fn session(State(s): State<App>, h: HeaderMap) -> Reply {
    let uid = user(&s, &h).await?;
    let email: String = sqlx::query_scalar("select email from users where id=$1")
        .bind(uid)
        .fetch_one(db(&s)?)
        .await?;
    Ok(Json(json!({"email":email, "id":uid})))
}
async fn logout(State(s): State<App>, h: HeaderMap) -> Reply {
    sqlx::query("delete from sessions where token=$1")
        .bind(bearer(&h)?)
        .execute(db(&s)?)
        .await?;
    Ok(Json(json!({"ok":true})))
}
#[derive(Deserialize)]
struct Project {
    name: String,
    config: Config,
    engine: String,
    progress: u32,
}
fn validate(c: &Config) -> Result<()> {
    c.validate().map_err(|e| Error(422, e))
}
fn valid_project(p: &Project) -> Result<()> {
    validate(&p.config)?;
    if p.name.trim().is_empty() || p.name.len() > 96 || p.engine != VERSION || p.progress > 500000 {
        return Err(err(422, "Invalid title, progress or engine version"));
    }
    Ok(())
}
async fn save(State(s): State<App>, h: HeaderMap, Json(p): Json<Project>) -> Reply {
    let uid = user(&s, &h).await?;
    valid_project(&p)?;
    let mut t = db(&s)?.begin().await?;
    sqlx::query("select id from users where id=$1 for update")
        .bind(uid)
        .execute(&mut *t)
        .await?;
    let id:i64=sqlx::query_scalar("insert into projects(owner,name,config,engine,progress) select $1,$2,$3,$4,$5 where (select count(*) from projects where owner=$1 and name<>$2)<32 on conflict(owner,name) do update set config=$3,engine=$4,progress=$5,updated=now() returning id").bind(uid).bind(p.name).bind(json!(p.config)).bind(VERSION).bind(p.progress as i32).fetch_optional(&mut *t).await?.ok_or(err(429,"Project quota reached"))?;
    t.commit().await?;
    Ok(Json(json!({"id":id})))
}
#[derive(Deserialize)]
struct Page {
    offset: Option<u32>,
}
async fn list(State(s): State<App>, h: HeaderMap, Query(p): Query<Page>) -> Reply {
    let rows:Vec<Value>=sqlx::query_scalar("select to_jsonb(p)-'owner'-'config' from projects p where owner=$1 order by updated desc limit 32 offset $2").bind(user(&s,&h).await?).bind(p.offset.unwrap_or(0) as i64).fetch_all(db(&s)?).await?;
    Ok(Json(json!(rows)))
}
async fn load(State(s): State<App>, h: HeaderMap, Path(id): Path<i64>) -> Reply {
    Ok(Json(
        sqlx::query_scalar("select to_jsonb(p)-'owner' from projects p where id=$1 and owner=$2")
            .bind(id)
            .bind(user(&s, &h).await?)
            .fetch_one(db(&s)?)
            .await?,
    ))
}
async fn delete_project(State(s): State<App>, h: HeaderMap, Path(id): Path<i64>) -> Reply {
    sqlx::query("delete from projects where id=$1 and owner=$2")
        .bind(id)
        .bind(user(&s, &h).await?)
        .execute(db(&s)?)
        .await?;
    Ok(Json(json!({"ok":true})))
}
async fn transfer(State(s): State<App>, h: HeaderMap, Json(p): Json<Project>) -> Reply {
    let uid = user(&s, &h).await?;
    valid_project(&p)?;
    let key = token();
    sqlx::query("insert into transfers values($1,$2,$3,now()+interval '5 minutes')")
        .bind(hash(&key))
        .bind(uid)
        .bind(json!({"config":p.config,"progress":p.progress,"name":p.name,"engine":VERSION}))
        .execute(db(&s)?)
        .await?;
    Ok(Json(json!({"uri":format!("chronos://open/{key}")})))
}
async fn redeem(State(s): State<App>, Json(body): Json<Value>) -> Reply {
    let key = body["token"]
        .as_str()
        .ok_or(err(400, "Transfer code required"))?;
    Ok(Json(
        sqlx::query_scalar(
            "delete from transfers where token=$1 and expires>now() returning project",
        )
        .bind(hash(key))
        .fetch_one(db(&s)?)
        .await?,
    ))
}
fn capacity(s: &Services, c: &Config) -> Result<()> {
    validate(c)?;
    if c.nodes > 15
        || c.actions.len() > 128
        || c.duration > 20000
        || c.initial.len() > 32
        || c.links.len() > 225
        || estimate(c) > s.events * 2
    {
        return Err(err(413,"Cloud budget exceeded. Reduce nodes or duration, split the workload, export or open in Desktop."));
    }
    Ok(())
}
fn estimate(c: &Config) -> usize {
    let n = c.nodes;
    ((c.duration / c.heartbeat) as usize * (2 * n - 1) + c.actions.len() * (4 * n - 3) + n * 3) * 11
        / 10
}
async fn compute(s: App, c: Config) -> Result<Report> {
    capacity(&s, &c)?;
    let permit = s.slots.clone().try_acquire_owned().map_err(|_| busy())?;
    tokio::task::spawn_blocking(move || {
        let _permit = permit;
        let now = Instant::now();
        Simulation::new(c)?.run(&mut Memory, s.events, s.bytes, || {
            now.elapsed().as_millis() >= s.ms as u128
        })
    })
    .await
    .map_err(|_| busy())?
    .map_err(|e: String| Error(422, e))
}
async fn run(State(s): State<App>, h: HeaderMap, Json(c): Json<Config>) -> Result<Json<Report>> {
    user(&s, &h).await?;
    Ok(Json(compute(s, c).await?))
}
async fn stream(
    State(s): State<App>,
    h: HeaderMap,
    Json(c): Json<Config>,
) -> Result<impl IntoResponse> {
    user(&s, &h).await?;
    capacity(&s, &c)?;
    let permit = s.slots.clone().try_acquire_owned().map_err(|_| busy())?;
    let (tx, rx) =
        tokio::sync::mpsc::channel::<std::result::Result<Event, std::convert::Infallible>>(8);
    tokio::task::spawn_blocking(move || {
        let _permit = permit;
        let now = Instant::now();
        let mut sim = Simulation::new(c).unwrap();
        let mut cursor = 0;
        let mut stop = false;
        let mut used = 0;
        while !stop
            && cursor < s.events
            && used < s.bytes / 4
            && now.elapsed().as_millis() < s.ms as u128
        {
            for _ in 0..32.min(s.events - cursor) {
                if !matches!(sim.step(&mut Memory), Ok(true)) {
                    stop = true;
                    break;
                }
            }
            let chunk = serde_json::to_string(&sim.events[cursor..]).unwrap();
            used += chunk.len();
            if tx
                .try_send(Ok(Event::default().event("trace").data(chunk)))
                .is_err()
            {
                return;
            }
            cursor = sim.events.len()
        }
        let _ = tx.try_send(Ok(Event::default().event("end").data(if stop {
            "complete"
        } else {
            "limited"
        })));
    });
    Ok(Sse::new(tokio_stream::wrappers::ReceiverStream::new(rx)))
}
async fn health(State(s): State<App>) -> Json<Value> {
    Json(
        json!({"engine":VERSION,"database":s.pool.is_some(),"maxEvents":s.events,"maxMillis":s.ms,"memory":s.bytes,"freeSlots":s.slots.available_permits(),"maxNodes":15,"duration":20000,"maxActions":128}),
    )
}
async fn admin(State(s): State<App>, h: HeaderMap) -> Reply {
    let pool = db(&s)?;
    let uid = user(&s, &h).await?;
    let admin: bool = sqlx::query_scalar("select admin from users where id=$1")
        .bind(uid)
        .fetch_one(pool)
        .await?;
    if !admin {
        return Err(err(403, "Administrator role required"));
    }
    Ok(Json(sqlx::query_scalar("select jsonb_build_object('users',(select count(*) from users),'projects',(select count(*) from projects),'runs',(select count(*) from runs),'bytes',pg_database_size(current_database()))").fetch_one(pool).await?))
}
mod jobs;
fn setting(name: &str, default: usize) -> usize {
    env::var(name)
        .ok()
        .and_then(|x| x.parse().ok())
        .unwrap_or(default)
}
#[tokio::main]
async fn main() {
    let pool = if let Ok(url) = env::var("DATABASE_URL") {
        let p = PgPoolOptions::new()
            .max_connections(4)
            .acquire_timeout(Duration::from_secs(10))
            .connect(&url)
            .await
            .expect("database connection failed");
        sqlx::raw_sql(include_str!("../schema.sql"))
            .execute(&p)
            .await
            .expect("schema migration failed");
        Some(p)
    } else {
        None
    };
    let s = Arc::new(Services {
        pool,
        slots: Arc::new(Semaphore::new(setting("CONCURRENCY", 2))),
        requests: Mutex::new(HashMap::new()),
        events: setting("MAX_EVENTS", 18000),
        ms: setting("MAX_MS", 2500) as u64,
        bytes: setting("TRACE_MIB", 48) << 20,
    });
    let origins=env::var("ORIGINS").unwrap_or_else(|_|"https://chronos-raft-lab.onrender.com,https://chronos-raft-lab.divinejelly32768.chatgpt.site,http://tauri.localhost,https://tauri.localhost,tauri://localhost".into());
    let cors = CorsLayer::new()
        .allow_origin(
            origins
                .split(',')
                .map(|x| x.trim().parse().unwrap())
                .collect::<Vec<_>>(),
        )
        .allow_headers([header::CONTENT_TYPE, header::AUTHORIZATION])
        .allow_methods([
            axum::http::Method::GET,
            axum::http::Method::POST,
            axum::http::Method::DELETE,
        ]);
    let api = Router::new()
        .route("/auth/{mode}", post(account))
        .route("/session", get(session))
        .route("/logout", post(logout))
        .route("/admin", get(admin))
        .route("/projects", post(save).get(list))
        .route("/projects/{id}", get(load).delete(delete_project))
        .route("/transfer", post(transfer))
        .route("/redeem", post(redeem))
        .route("/run", post(run))
        .route("/stream", post(stream))
        .route("/jobs", post(jobs::create).get(jobs::list))
        .route("/jobs/{id}", get(jobs::status).delete(jobs::cancel))
        .route("/jobs/{id}/{ordinal}", get(jobs::report))
        .layer(DefaultBodyLimit::max(262144))
        .layer(from_fn_with_state(s.clone(), guard));
    let app = Router::new()
        .route("/healthz", get(health))
        .nest("/v1", api)
        .layer(CompressionLayer::new())
        .layer(cors)
        .with_state(s.clone());
    let addr = format!("0.0.0.0:{}", setting("PORT", 8080));
    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    if s.pool.is_some() {
        jobs::wake(s)
    }
    axum::serve(listener, app).await.unwrap()
}
