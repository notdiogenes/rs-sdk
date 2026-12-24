use super::{
    planner::{coordinate, Failure, Planner},
    *,
};
use std::time::{SystemTime, UNIX_EPOCH};
use crate::planner::route_coins;
fn millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

fn handle(planner: &mut Planner, job: &Job) -> Option<Reply> {
    let q: Value = serde_json::from_slice(&job.body).ok()?;
    let ok = |v| json_response(StatusCode::OK, v);
    match job.kind {
        Kind::Install => {
            planner.install(&q)?;
            return Some(ok(json!({"ok":true})));
        }
        Kind::Validate => {
            let id = q["id"].as_str()?;
            let version = q["version"].as_str()?;
            if id.is_empty() || version.is_empty() {
                return None;
            }
            return Some(ok(json!({"current":planner.current(id,version)})));
        }
        Kind::Plan => {}
        Kind::Walk => return None,
    }
    let id = q["id"].as_i64()?;
    if !coordinate(&q["from"]) || !coordinate(&q["to"]) || !q["opts"].is_object() {
        return None;
    }
    let start = millis();
    let wait = start.saturating_sub(q["queuedAt"].as_u64()?);
    let mut result = if start >= q["queueDeadline"].as_u64()? {
        json!({"id":id,"plan":null,"reason":"route_search_unavailable","error":"The shared toolkit planner queue timed out."})
    } else if q["opts"].get("npcSize").is_some() {
        let mut result = json!({"id":id,"plan":null});
        if let Some(stand) = planner.npc_stand(&q) {
            result["npcStand"] = stand;
        }
        result
    } else {
        match planner.solve(&q, &job.reply) {
            Ok(plan) => {
                let mut result = json!({"id":id,"plan":plan});
                let caps = &q["opts"]["transports"];
                let balance = caps["coins"].as_i64().unwrap_or(0).max(0);
                let remaining = q["opts"]["maxMs"].as_u64().filter(|&n| n > 0)
                    .map(|budget| budget.saturating_sub(millis().saturating_sub(start)));
                if result["plan"].is_null() && caps.is_object() && balance < 100_000
                    && remaining.is_none_or(|n| n > 0) && !job.reply.is_closed() {
                    let mut alternative = q.clone();
                    alternative["opts"]["cache"] = json!(false);
                    alternative["opts"]["transports"]["coins"] = json!(100_000);
                    if let Some(ms) = remaining {
                        alternative["opts"]["maxMs"] = json!(ms);
                    }
                    match planner.solve(&alternative, &job.reply) {
                        Ok(plan) if !plan.is_null() => {
                            let needed = route_coins(&plan, &[]);
                            if needed > balance {
                                result["reason"] = json!("insufficient_transport_funds");
                                result["error"] = json!(format!("No affordable route found: a route requires {needed} gp, but the backpack has {balance} gp."));
                            }
                        }
                        Err(Failure::Compatibility) => {
                            return Some(json_response(StatusCode::UNPROCESSABLE_ENTITY, json!({"fallback":true})));
                        }
                        _ => {}
                    }
                }
                result
            },
            Err(Failure::Deadline) => {
                json!({"id":id,"plan":null,"reason":"search_budget_exhausted","error":"Toolkit route search reached its time limit."})
            }
            Err(Failure::Compatibility) => {
                return Some(json_response(
                    StatusCode::UNPROCESSABLE_ENTITY,
                    json!({"fallback":true}),
                ))
            }
        }
    };
    result["shared"] =
        json!({"pid":std::process::id(),"queueMs":wait,"searchMs":millis().saturating_sub(start)});
    result["hotTransportCatalog"] = json!(true);
    Some(ok(result))
}

// The single owner of the global rsmod world calls this before draining its
// walking queue. Only the snapshot crosses threads, never a mutable reference.
pub(super) fn spawn() -> Result<Sender, String> {
    let snapshot = unsafe { rsmod::shared_snapshot() };
    let (tx, mut queue) = mpsc::channel::<Job>(64);
    let (ready, wait) = std::sync::mpsc::sync_channel(1);
    std::thread::Builder::new()
        .name("toolkit".into())
        .spawn(move || {
            lane::init(snapshot);
            let mut p = match Planner::new() {
                Ok(p) => p,
                Err(e) => {
                    let _ = ready.send(Err(e.to_string()));
                    return;
                }
            };
            if ready.send(Ok(())).is_err() {
                return;
            }
            while let Some(job) = queue.blocking_recv() {
                if job.reply.is_closed() {
                    continue;
                }
                let response =
                    std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| handle(&mut p, &job)));
                let _ = job.reply.send(match response {
                    Ok(v) => v.unwrap_or_else(invalid_query),
                    Err(_) => unavailable(),
                });
            }
        })
        .map_err(|e| e.to_string())?;
    wait.recv().map_err(|e| e.to_string())??;
    Ok(tx)
}
