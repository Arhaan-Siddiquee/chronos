use super::*;
#[derive(Deserialize)]
pub struct Campaign {
    config: Config,
    total: i32,
}
pub async fn create(State(s): State<App>, h: HeaderMap, Json(j): Json<Campaign>) -> Reply {
    let id = user(&s, &h).await?;
    capacity(&s, &j.config)?;
    if !(1..=12).contains(&j.total) {
        return Err(err(413, "Use 1–12 seeds per cloud batch"));
    }
    let mut t = db(&s)?.begin().await?;
    sqlx::query("select id from users where id=$1 for update")
        .bind(id)
        .execute(&mut *t)
        .await?;
    let jid:i64=sqlx::query_scalar("insert into jobs(owner,config,total) select $1,$2,$3 where (select count(*) from jobs where owner=$1 and created>now()-interval '1 day')<5 and (select coalesce(sum(octet_length(archive)),0) from runs)<250000000 returning id").bind(id).bind(json!(j.config)).bind(j.total).fetch_optional(&mut *t).await?.ok_or(err(429,"Daily campaign or archive quota reached"))?;
    t.commit().await?;
    wake(s);
    Ok(Json(json!({"id":jid})))
}
pub async fn list(State(s): State<App>, h: HeaderMap) -> Reply {
    let rows: Vec<Value> = sqlx::query_scalar(
        "select to_jsonb(j)-'owner'-'config' from jobs j where owner=$1 order by id desc limit 32",
    )
    .bind(user(&s, &h).await?)
    .fetch_all(db(&s)?)
    .await?;
    Ok(Json(json!(rows)))
}
pub async fn status(State(s): State<App>, h: HeaderMap, Path(id): Path<i64>) -> Reply {
    let row:Value=sqlx::query_scalar("select (to_jsonb(j)-'owner')||jsonb_build_object('results',(select coalesce(jsonb_agg(summary order by ordinal),'[]') from runs where job=j.id)) from jobs j where id=$1 and owner=$2").bind(id).bind(user(&s,&h).await?).fetch_one(db(&s)?).await?;
    if row["status"] == "running" || row["status"] == "queued" {
        wake(s)
    }
    Ok(Json(row))
}
pub async fn cancel(State(s): State<App>, h: HeaderMap, Path(id): Path<i64>) -> Reply {
    sqlx::query("update jobs set status='cancelled' where id=$1 and owner=$2 and status in ('running','queued')").bind(id).bind(user(&s,&h).await?).execute(db(&s)?).await?;
    Ok(Json(json!({"ok":true})))
}
pub async fn report(
    State(s): State<App>,
    h: HeaderMap,
    Path((id, ordinal)): Path<(i64, i32)>,
) -> Reply {
    let b:Vec<u8>=sqlx::query_scalar("select archive from runs join jobs on job=jobs.id where job=$1 and ordinal=$2 and owner=$3").bind(id).bind(ordinal).bind(user(&s,&h).await?).fetch_one(db(&s)?).await?;
    let mut data = String::new();
    flate2::read::GzDecoder::new(b.as_slice())
        .take(32000000)
        .read_to_string(&mut data)
        .map_err(|_| err(500, "Decompression failed"))?;
    Ok(Json(
        serde_json::from_str(&data).map_err(|_| err(500, "Archive error"))?,
    ))
}
pub fn wake(s: App) {
    tokio::spawn(async move {
        if let Err(e) = process(s).await {
            eprintln!("campaign queue: {}", e.1)
        }
    });
}
async fn process(s: App) -> Result<()> {
    let p = db(&s)?;
    sqlx::raw_sql("delete from jobs where created<now()-interval '7 days';delete from sessions where expires<now();delete from transfers where expires<now();delete from audit where created<now()-interval '30 days'").execute(p).await?;
    loop {
        let row=sqlx::query("update jobs set status='running', lease=now()+interval '30 seconds' where id=(select id from jobs where status='queued' or (status='running' and lease<now()) order by id for update skip locked limit 1) returning id,config,done").fetch_optional(p).await?;
        let Some(row) = row else { break };
        let id: i64 = row.get("id");
        let done: i32 = row.get("done");
        let v: Value = row.get("config");
        let mut c: Config =
            serde_json::from_value(v).map_err(|_| err(500, "Stored configuration unavailable"))?;
        c.seed = c.seed.wrapping_add(done as u32);
        let r = match compute(s.clone(), c).await {
            Ok(r) => r,
            Err(e) => {
                sqlx::query(
                    "update jobs set status=$1 where id=$2 and status='running' and done=$3",
                )
                .bind(if e.0 == 429 { "queued" } else { "failed" })
                .bind(id)
                .bind(done)
                .execute(p)
                .await?;
                if e.0 == 429 {
                    tokio::time::sleep(Duration::from_millis(400)).await
                }
                continue;
            }
        };
        let mut enc = flate2::write::GzEncoder::new(vec![], flate2::Compression::fast());
        enc.write_all(&serde_json::to_vec(&r).unwrap()).unwrap();
        let bytes = enc.finish().unwrap();
        let mut t = p.begin().await?;
        let changed=sqlx::query("update jobs set done=done+1,status=case when total=done+1 then 'complete' else 'queued' end where id=$1 and done=$2 and status='running'").bind(id).bind(done).execute(&mut *t).await?;
        if changed.rows_affected() > 0 {
            sqlx::query("insert into runs(job,ordinal,seed,events,summary,archive) values($1,$2,$3,$4,$5,$6)").bind(id).bind(done).bind(r.seed as i64).bind(r.events.len() as i32).bind(json!({"seed":r.seed,"metrics":r.metrics,"issues":r.issues,"linear":r.linear,"complete":r.complete,"events":r.events.len()})).bind(bytes).execute(&mut *t).await?;
        }
        t.commit().await?
    }
    Ok(())
}
