//! One OS thread owns each game connection and its private simulation state.
//! The controller never waits for network login, including while closing an account.
use crate::{
    actions,
    catalog::Catalog,
    sdk_state,
    state::{Character, InterfaceDefs},
    wire::{self, Cancellation, GameSocket},
    world::{nearby::RowSources, Scene, SharedWorld},
};
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, VecDeque},
    io::{self, BufRead, Write},
    os::{fd::AsRawFd, unix::net::UnixDatagram},
    path::{Path, PathBuf},
    sync::{
        mpsc::{self, Receiver, SyncSender},
        Arc, Mutex, Weak,
    },
    thread,
    time::{Duration, Instant},
};
type Result<T> = std::result::Result<T, String>;

#[derive(Default)]
struct Output {
    sessions: Mutex<BTreeMap<String, Account>>,
}
impl Output {
    fn write(message: &impl serde::Serialize) -> io::Result<()> {
        // Serialize outside the shared stdout lock.
        let mut bytes = serde_json::to_vec(message)?;
        bytes.push(b'\n');
        let mut stdout = io::stdout().lock();
        stdout.write_all(&bytes)?;
        stdout.flush()
    }
    fn reply(&self, id: Value, result: Result<Value>) {
        let mut message = match result {
            Ok(fields) => fields,
            Err(err) => {
                let code = login_code(&err);
                json!({"ok":false,"error":err,"code":code,"kind":if code==Some(6){"outdated"}else{"error"}})
            }
        };
        if message["ok"].is_null() {
            message["ok"] = true.into();
        }
        message["id"] = id;
        let _ = Self::write(&message);
    }
    fn forget(&self, account: &str, generation: u64) {
        let mut active = self.sessions.lock().unwrap_or_else(|p| p.into_inner());
        if active.get(account).map(|a| a.generation) == Some(generation) {
            active.remove(account);
        }
    }
    fn tick(
        &self,
        account: &str,
        generation: u64,
        current: &Value,
        sources: &RowSources,
        previous: Option<&Value>,
        filter_chat: Vec<usize>,
    ) {
        let guard = self.sessions.lock().unwrap_or_else(|p| p.into_inner());
        if guard.get(account).map(|a| a.generation) != Some(generation) {
            return;
        }
        let mut message = TickFrame::new(account, current, previous, filter_chat);
        static ROWS: std::sync::LazyLock<bool> =
            std::sync::LazyLock::new(|| std::env::var("RS_LITE_ROW_PATCHES").as_deref() == Ok("1"));
        if *ROWS {
            if let Some(old) = previous {
                static PARTIAL: std::sync::LazyLock<bool> = std::sync::LazyLock::new(|| {
                    std::env::var("RS_LITE_PARTIAL_ROWS").as_deref() == Ok("1")
                });
                static PRIVATE: std::sync::LazyLock<bool> = std::sync::LazyLock::new(|| {
                    std::env::var("RS_LITE_COMPACT_V1").as_deref() == Ok("1")
                });
                message.compact(old, sources, *PARTIAL, *PRIVATE);
            }
        }
        let _ = Self::write(&message);
    }
    fn event(&self, account: &str, generation: u64, event: &str, mut fields: Value) {
        let mut active = self.sessions.lock().unwrap_or_else(|p| p.into_inner());
        if active.get(account).map(|a| a.generation) != Some(generation) {
            return;
        }
        if event == "end" {
            active.remove(account);
        }
        fields["event"] = event.into();
        fields["account"] = account.into();
        let _ = Self::write(&fields);
    }
}

// Missing retained fields on incremental projections mean "retain". Omission of
// any other field still means deletion. Keep the command snapshot complete.
const RETAINED: [&str; 14] = [
    "shop",
    "trade",
    "combatStyle",
    "prayers",
    "bank",
    "gameMessages",
    "combatEvents",
    "nearbyLocs",
    "skills",
    "equipment",
    "inventory",
    "nearbyNpcs",
    "nearbyPlayers",
    "groundItems",
];
pub(crate) fn restore_arrays(state: &mut Value, previous: &mut Value) {
    for key in RETAINED {
        if state.get(key).is_none() && previous.get(key).is_some() {
            state[key] = previous[key].take();
        }
    }
}

// A new account generation always begins with a full snapshot. Later frames
// reference only changed values. The gateway adapter reconstructs the same
// complete SDK object and may keep previous snapshots for action observation.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct TickFrame<'a> {
    event: &'static str,
    account: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    state: Option<&'a Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    patch: Option<BTreeMap<&'a str, &'a Value>>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    removed: Vec<&'a str>,
    filter_chat: Vec<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    chat_tail: Option<(usize, &'a [Value])>,
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    rows: BTreeMap<&'static str, Vec<WireRow<'a>>>,
}

#[derive(serde::Serialize)]
#[serde(untagged)]
enum WireRow<'a> {
    Previous(usize),
    Partial(usize, BTreeMap<&'a str, &'a Value>),
    Player(usize, &'a crate::world::nearby::PlayerEdits),
    Changed(&'a Value),
}

// The base is a position in this account's last ordered array. A changed
// schema or identity always gets a full row. Never infer omitted keys.
fn delta<'a>(base: usize, old: &Value, item: &'a Value) -> WireRow<'a> {
    let (Some(a), Some(b)) = (old.as_object(), item.as_object()) else {
        return WireRow::Changed(item);
    };
    if a.len() != b.len() || a.get("id") != b.get("id") || !item["id"].is_u64() {
        return WireRow::Changed(item);
    }
    let mut changes = BTreeMap::new();
    for ((k, v), (key, next)) in a.iter().zip(b) {
        if k != key {
            return WireRow::Changed(item);
        }
        if v != next {
            if !matches!(
                key.as_str(),
                "distance"
                    | "reachable"
                    | "tileX"
                    | "tileZ"
                    | "x"
                    | "z"
                    | "animId"
                    | "targetIndex"
                    | "inCombat"
                    | "spotanimId"
                    | "lastCombatTick"
                    | "hp"
                    | "maxHp"
                    | "healthPercent"
            ) {
                return WireRow::Changed(item);
            }
            changes.insert(key.as_str(), next);
        }
    }
    if changes.is_empty() {
        WireRow::Previous(base)
    } else {
        WireRow::Partial(base, changes)
    }
}

impl<'a> TickFrame<'a> {
    // References always address the preceding account snapshot in wire order.
    // Arrays are represented in their NEW order, so removals cost nothing.
    fn compact(&mut self, old: &Value, sources: &'a RowSources, partial: bool, private: bool) {
        let Some(patch) = self.patch.as_mut() else {
            return;
        };
        if private && sources.chat_keep > 0 {
            if let Some(Value::Array(messages)) = patch.get("gameMessages").copied() {
                self.chat_tail = Some((sources.chat_keep, &messages[sources.chat_keep..]));
                patch.remove("gameMessages");
            }
        }
        for field in ["nearbyNpcs", "nearbyPlayers", "nearbyLocs", "groundItems"] {
            let Some(Value::Array(items)) = patch.get(field).copied() else {
                continue;
            };
            if items.is_empty() {
                continue;
            }
            let mut wire = Vec::with_capacity(items.len());
            if matches!(field, "nearbyNpcs" | "nearbyPlayers") {
                let refs = if field == "nearbyNpcs" {
                    &sources.npcs
                } else {
                    &sources.players
                };
                let prior = old.get(field).and_then(Value::as_array);
                let mut slots = std::collections::HashMap::new();
                if partial && field == "nearbyNpcs" {
                    for (i, row) in prior.into_iter().flatten().enumerate() {
                        if let Some(slot) = row["index"].as_u64() {
                            slots
                                .entry(slot)
                                .and_modify(|v| *v = None)
                                .or_insert(Some((i, row)));
                        }
                    }
                }
                let players =
                    private && field == "nearbyPlayers" && !sources.player_edits.is_empty();
                if refs.is_empty() && slots.is_empty() && !players {
                    continue;
                }
                for item in items {
                    let slot = item["index"].as_u64();
                    let index = slot.and_then(|n| u16::try_from(n).ok());
                    if players {
                        if let Some((base, edits)) =
                            index.and_then(|n| sources.player_edits.get(&n))
                        {
                            wire.push(WireRow::Player(*base, edits));
                            continue;
                        }
                    }
                    let position = index.and_then(|slot| refs.get(&slot)).copied();
                    wire.push(if let Some(i) = position {
                        WireRow::Previous(i)
                    } else if let Some((i, row)) =
                        slot.and_then(|n| slots.get(&n).copied().flatten())
                    {
                        delta(i, row, item)
                    } else {
                        WireRow::Changed(item)
                    });
                }
            } else {
                let Some(previous) = old.get(field).and_then(Value::as_array) else {
                    continue;
                };
                // A tile can carry several items or layers. Ambiguous matches
                // may only reuse a completely identical row.
                let key = |v: &Value| (v["x"].as_i64(), v["z"].as_i64(), v["id"].as_i64());
                let mut by_tile = std::collections::HashMap::with_capacity(previous.len());
                for (i, v) in previous.iter().enumerate() {
                    by_tile
                        .entry(key(v))
                        .and_modify(|v| *v = (i, false))
                        .or_insert((i, true));
                }
                for (i, item) in items.iter().enumerate() {
                    let row = if previous.get(i) == Some(item) {
                        WireRow::Previous(i)
                    } else if let Some((j, unique)) = by_tile.get(&key(item)).copied() {
                        if partial && unique && field == "nearbyLocs" {
                            delta(j, &previous[j], item)
                        } else if previous[j] == *item {
                            WireRow::Previous(j)
                        } else {
                            WireRow::Changed(item)
                        }
                    } else {
                        WireRow::Changed(item)
                    };
                    wire.push(row);
                }
            }
            if wire.iter().any(|r| !matches!(r, WireRow::Changed(_))) {
                patch.remove(field);
                self.rows.insert(field, wire);
            }
        }
    }

    fn new(
        account: &'a str,
        state: &'a Value,
        previous: Option<&'a Value>,
        filter_chat: Vec<usize>,
    ) -> Self {
        let mut frame = Self {
            event: "tick",
            account,
            state: Some(state),
            patch: None,
            rows: BTreeMap::new(),
            chat_tail: None,
            removed: vec![],
            filter_chat,
        };
        if let (Some(before), Some(after)) =
            (previous.and_then(Value::as_object), state.as_object())
        {
            frame.patch = Some(
                after
                    .iter()
                    .filter(|(k, v)| k.as_str() == "tick" || before.get(*k) != Some(*v))
                    .map(|(key, value)| (key.as_str(), value))
                    .collect(),
            );
            frame.removed = before
                .keys()
                .filter(|key| !after.contains_key(*key) && !RETAINED.contains(&key.as_str()))
                .map(String::as_str)
                .collect();
            frame.state = None;
        }
        frame
    }
}

// Independently reconstruct what a receiver sees during the stock client replay.
#[cfg(test)]
pub(crate) fn replay_tick(
    decoded: &mut Value,
    current: &Value,
    prior: Option<&Value>,
    sources: &RowSources,
) {
    let mut frame = TickFrame::new("replay", current, prior, vec![]);
    if let Some(old) = prior {
        frame.compact(old, sources, true, true);
    }
    let packet: Value = serde_json::from_slice(&serde_json::to_vec(&frame).unwrap()).unwrap();
    apply_replay(decoded, &packet);
}

#[cfg(test)]
fn apply_replay(decoded: &mut Value, packet: &Value) {
    if let Some(full) = packet.get("state") {
        *decoded = full.clone();
        return;
    }
    for (key, value) in packet["patch"].as_object().unwrap() {
        decoded[key] = value.clone();
    }
    if let Some(removed) = packet["removed"].as_array() {
        for key in removed {
            decoded
                .as_object_mut()
                .unwrap()
                .remove(key.as_str().unwrap());
        }
    }
    if let Some(tail) = packet["chatTail"].as_array() {
        let keep = tail[0].as_u64().unwrap() as usize;
        let prior = decoded["gameMessages"].as_array_mut().unwrap();
        prior.drain(..prior.len() - keep);
        prior.extend_from_slice(tail[1].as_array().unwrap());
    }
    if let Some(rows) = packet["rows"].as_object() {
        for (key, entries) in rows {
            decoded[key] = Value::Array(
                entries
                    .as_array()
                    .unwrap()
                    .iter()
                    .map(|v| {
                        if let Some(parts) = v.as_array() {
                            let mut full =
                                decoded[key][parts[0].as_u64().unwrap() as usize].clone();
                            for (k, value) in parts[1].as_object().unwrap() {
                                full[k] = value.clone();
                            }
                            return full;
                        }
                        v.as_u64()
                            .map_or_else(|| v.clone(), |i| decoded[key][i as usize].clone())
                    })
                    .collect(),
            );
        }
    }
}

fn login_code(err: &str) -> Option<u8> {
    err.strip_prefix("game login rejected (")
        .or_else(|| err.strip_prefix("game login hello rejected ("))?
        .strip_suffix(')')?
        .parse()
        .ok()
}

// If a socket or account worker exits with queued commands, their callers
// still receive a terminal response.
struct Reply {
    id: Option<Value>,
    out: Arc<Output>,
}
impl Reply {
    fn opened(mut self, account: &str, generation: u64) -> bool {
        let active = self.out.sessions.lock().unwrap_or_else(|p| p.into_inner());
        let valid = active.get(account).map(|a| a.generation) == Some(generation);
        if let Some(id) = self.id.take() {
            self.out.reply(
                id,
                if valid {
                    Ok(json!({}))
                } else {
                    Err("account login cancelled".into())
                },
            );
        }
        valid
    }
    fn finish(mut self, result: Result<Value>) {
        if let Some(id) = self.id.take() {
            self.out.reply(id, result);
        }
    }
}
impl Drop for Reply {
    fn drop(&mut self) {
        if let Some(id) = self.id.take() {
            self.out.reply(id, Err("account session closed".into()));
        }
    }
}
enum Command {
    State(Reply),
    Action(Value, Reply),
}
struct Account {
    commands: SyncSender<Command>,
    wake: UnixDatagram,
    cancel: Arc<Cancellation>,
    generation: u64,
}
impl Account {
    fn stop(&self) {
        self.cancel.stop();
        let _ = self.wake.send(&[1]);
    }
    fn send(&self, command: Command) {
        match self.commands.try_send(command) {
            Ok(()) => {
                let _ = self.wake.send(&[1]);
            }
            Err(mpsc::TrySendError::Full(command)) => {
                let reply = match command {
                    Command::State(r) | Command::Action(_, r) => r,
                };
                reply.finish(Err("account command queue is full".into()));
            }
            Err(mpsc::TrySendError::Disconnected(_)) => {}
        }
    }
}

struct Assets {
    world: Arc<SharedWorld>,
    interfaces: Arc<InterfaceDefs>,
    catalog: Catalog,
    crc: [u32; 9],
}
type Caches = Arc<Mutex<BTreeMap<(PathBuf, [u32; 9]), Weak<Assets>>>>;
fn read_crc(path: &Path) -> Result<[u32; 9]> {
    let bytes = std::fs::read(path).map_err(|e| format!("cache CRC: {e}"))?;
    if bytes.len() != 40 {
        return Err("invalid game cache CRC table length".into());
    }
    let mut crcs = [0; 9];
    for (out, bytes) in crcs.iter_mut().zip(bytes.chunks_exact(4)) {
        *out = u32::from_be_bytes(bytes.try_into().unwrap());
    }
    let checksum = crcs.iter().fold(1234u32, |current, next| {
        current.wrapping_mul(2).wrapping_add(*next)
    });
    if checksum != u32::from_be_bytes(bytes[36..40].try_into().unwrap()) {
        return Err("invalid game cache CRC table checksum".into());
    }
    Ok(crcs)
}
fn shared_assets(caches: &Caches, dir: &Path) -> Result<Arc<Assets>> {
    let path = dir.canonicalize().map_err(|e| format!("game cache: {e}"))?;
    let crc = read_crc(&path.join("crc"))?;
    let mut caches = caches.lock().map_err(|_| "game cache lock failed")?;
    let key = (path.clone(), crc);
    if let Some(cached) = caches.get(&key).and_then(Weak::upgrade) {
        return Ok(cached);
    }
    caches.retain(|_, v| v.strong_count() > 0);
    let assets = Arc::new(Assets {
        world: Arc::new(SharedWorld::load(&path)?),
        interfaces: Arc::new(InterfaceDefs::load(&path)?),
        catalog: Catalog::load(&path)?,
        crc,
    });
    caches.insert(key, Arc::downgrade(&assets));
    Ok(assets)
}
fn string(value: &Value, key: &str) -> Result<String> {
    value[key]
        .as_str()
        .filter(|v| !v.is_empty())
        .map(str::to_owned)
        .ok_or_else(|| format!("missing {key}"))
}
struct Login {
    username: String,
    password: String,
    url: String,
    cache: PathBuf,
    modulus: String,
    exponent: String,
}
impl Login {
    fn parse(v: &Value) -> Result<Self> {
        let host = string(v, "host")?;
        if host.contains(['@', '?', '#', '/', '\\'])
            || host.chars().any(|c| c.is_control() || c.is_whitespace())
        {
            return Err("expected a game server hostname with optional port".into());
        }
        let secured = v["secured"].as_bool().ok_or("missing secured flag")?;
        let username = string(v, "username")?;
        let password = string(v, "password")?;
        if [&username, &password]
            .iter()
            .any(|s| s.encode_utf16().any(|v| v as u8 == 10))
        {
            return Err("invalid game credential encoding".into());
        }
        Ok(Self {
            username,
            password,
            url: format!("{}://{host}/", if secured { "wss" } else { "ws" }),
            cache: PathBuf::from(string(v, "cacheDir")?),
            modulus: string(v, "modulus")?,
            exponent: string(v, "exponent")?,
        })
    }
}
// Per-account CPU, excluding time spent blocked in poll or on the writer.
#[cfg(target_os = "linux")]
fn thread_ns() -> Option<u64> {
    let mut t = libc::timespec {
        tv_sec: 0,
        tv_nsec: 0,
    };
    // SAFETY: t is a writable timespec and lives across this call.
    if unsafe { libc::clock_gettime(libc::CLOCK_THREAD_CPUTIME_ID, &mut t) } != 0 {
        return None;
    }
    Some(t.tv_sec as u64 * 1_000_000_000 + t.tv_nsec as u64)
}
#[cfg(not(target_os = "linux"))]
fn thread_ns() -> Option<u64> {
    None
}

// Non-overlapping stages of publishing a game tick. The native CPU clock
// and monotonic elapsed time are separate even when the writer is blocked.
#[derive(Clone, Copy, Default)]
pub(crate) struct DurationPair {
    cpu_ns: u64,
    wall_ns: u64,
}

#[derive(Clone, Copy)]
pub(crate) enum Stage {
    Character,
    Collision,
    Locations,
    Entities,
    Other,
    Output,
}

#[derive(Default)]
pub(crate) struct ProjectionClock {
    previous: Option<(u64, Instant)>,
    stages: [DurationPair; 6],
    failed: bool,
}

impl ProjectionClock {
    pub(crate) fn start(&mut self) {
        self.previous = thread_ns().map(|cpu| (cpu, Instant::now()));
        self.failed |= self.previous.is_none();
    }

    pub(crate) fn finish(&mut self, stage: Stage) -> Option<u64> {
        let previous = self.previous;
        self.start();
        let (start, wall) = previous?;
        let (end, now) = self.previous?;
        let cost = &mut self.stages[stage as usize];
        cost.cpu_ns += end.saturating_sub(start);
        cost.wall_ns += now.duration_since(wall).as_nanos() as u64;
        Some(end)
    }

    fn report(&self) -> Value {
        if self.failed {
            return Value::Null;
        }
        let mut out = json!({});
        for (label, cost) in [
            "character",
            "collision",
            "locations",
            "entities",
            "other",
            "output",
        ]
        .into_iter()
        .zip(self.stages)
        {
            out[label] =
                json!({"cpuMs":cost.cpu_ns as f64 / 1e6, "wallMs":cost.wall_ns as f64 / 1e6});
        }
        out
    }
}

#[derive(Default)]
struct Work {
    clock: ProjectionClock,
    packets: u64,
    skipped: u64,
    reads: u64,
    state_ns: u64,
    max_state_ns: u64,
    max_state_tick: u32,
}

#[test]
#[cfg(target_os = "linux")]
fn projection_timer_partitions_cpu_and_resets() {
    let mut clock = ProjectionClock::default();
    clock.start();
    let first = clock.previous.unwrap().0;
    for stage in [
        Stage::Character,
        Stage::Collision,
        Stage::Locations,
        Stage::Entities,
    ] {
        clock.finish(stage);
    }
    let end = clock.finish(Stage::Other).unwrap();
    clock.finish(Stage::Output);
    let report = clock.report();
    assert_eq!(report.as_object().unwrap().len(), 6);
    assert_eq!(
        clock.stages[..5].iter().map(|p| p.cpu_ns).sum::<u64>(),
        end - first
    );
    assert!(report["output"]["wallMs"].is_number());
    let _ = std::mem::take(&mut clock);
    assert_eq!(clock.stages.iter().map(|p| p.wall_ns).sum::<u64>(), 0);
}

fn check_input(poll_result: i32, socket_events: i16) -> bool {
    poll_result < 0 || socket_events != 0
}

struct Session {
    account: String,
    username: String,
    generation: u64,
    out: Arc<Output>,
    assets: Arc<Assets>,
    character: Character,
    scene: Scene,
    socket: GameSocket,
    pending: actions::ActionState,
    count_request: Option<(i32, Instant, Value, Reply)>,
    work: Work,
    cpu_sample: Option<(Instant, u64, u32)>,
    last_state: Option<Value>,
    bank_synced: bool,
    last_packet: Instant,
    dispatch_errors: VecDeque<Instant>,
}
struct End {
    reason: &'static str,
    detail: String,
}
impl End {
    fn new(reason: &'static str, detail: impl Into<String>) -> Self {
        Self {
            reason,
            detail: detail.into(),
        }
    }
}
impl Session {
    fn pump(&mut self) -> std::result::Result<bool, End> {
        for _ in 0..64 {
            self.work.reads += 1;
            let Some(batch) = self
                .socket
                .try_read_batch()
                .map_err(|e| End::new("disconnected", e))?
            else {
                return Ok(false);
            };
            self.last_packet = Instant::now();
            self.work.packets += batch.len() as u64;
            for (op, body) in batch {
                if op == 121 {
                    return Err(End::new("logged-out", "game server logged out the account"));
                }
                let result = self
                    .scene
                    .packet(op, &body, self.character.pid)
                    .and_then(|handled| {
                        if handled {
                            Ok(true)
                        } else {
                            self.character.handle(op, &body)
                        }
                    });
                if result.is_err() {
                    let now = Instant::now();
                    while self
                        .dispatch_errors
                        .front()
                        .is_some_and(|x| now.duration_since(*x) > Duration::from_secs(10))
                    {
                        self.dispatch_errors.pop_front();
                    }
                    self.dispatch_errors.push_back(now);
                    if self.dispatch_errors.len() >= 20 {
                        return Err(End::new(
                            "error",
                            format!("repeated game packet decode errors, last opcode {op}"),
                        ));
                    }
                    continue;
                }
                for (kind, text, sender, filter) in self.scene.pending_chat.drain(..) {
                    self.character.add_wire_chat(kind, text, sender, filter);
                }
                if matches!(op, 28 | 76 | 107) && body.starts_with(&5382u16.to_be_bytes()) {
                    if op == 28 {
                        self.bank_synced = false;
                    } else {
                        if op == 107 {
                            self.bank_synced = true;
                        }
                        if self.bank_synced {
                            let items =
                                sdk_state::bank_items(&self.character, &self.assets.catalog);
                            self.out.event(
                                &self.account,
                                self.generation,
                                "bank",
                                json!({"items":items}),
                            );
                        }
                    }
                }
                if op == 188 {
                    self.character.ticks = self.character.ticks.saturating_add(1);
                    let tick = self.character.ticks;
                    self.work.clock.start();
                    let begin = self.work.clock.previous.map(|p| p.0);
                    let mut state = sdk_state::collect(
                        &mut self.character,
                        &mut self.scene,
                        &self.assets.catalog,
                        &self.username,
                        tick,
                        self.last_state.as_mut(),
                        &mut self.work.clock,
                    );
                    if let (Some(a), Some(b)) = (begin, self.work.clock.finish(Stage::Other)) {
                        let cost = b.saturating_sub(a);
                        self.work.state_ns += cost;
                        if cost > self.work.max_state_ns {
                            self.work.max_state_ns = cost;
                            self.work.max_state_tick = tick;
                        }
                    }
                    self.out.tick(
                        &self.account,
                        self.generation,
                        &state,
                        self.scene.row_sources(),
                        self.last_state.as_ref(),
                        self.character.filter_chat_indices(),
                    );
                    self.work.clock.finish(Stage::Output);
                    if let Some(previous) = self.last_state.as_mut() {
                        restore_arrays(&mut state, previous);
                    }
                    self.last_state = Some(state);
                    if tick == 1 || tick % 5 == 0 {
                        if let Some(ns) = thread_ns() {
                            let work = std::mem::take(&mut self.work);
                            let now = Instant::now();
                            if let Some((start, previous, first)) =
                                self.cpu_sample.replace((now, ns, tick))
                            {
                                let elapsed = now.duration_since(start).as_secs_f64() * 1000.;
                                let used = ns.saturating_sub(previous) as f64 / 1e6;
                                let ticks = tick.saturating_sub(first);
                                if elapsed > 0. && ticks > 0 {
                                    let measured_at = std::time::SystemTime::now()
                                        .duration_since(std::time::UNIX_EPOCH)
                                        .ok()
                                        .map(|v| v.as_millis() as u64);
                                    self.out.event(&self.account,self.generation,"profile",
                                        json!({"ticks":ticks,"intervalMs":elapsed,"cpuPercent":100.*used/elapsed,"cpuMsPerTick":used/ticks as f64,
                                            "packets":work.packets,"readAttempts":work.reads,"skippedReads":work.skipped,
                                            "stateCpuMs":work.state_ns as f64/1e6,"peakStateMs":work.max_state_ns as f64/1e6,
                                            "peakStateTick":work.max_state_tick, "stages":work.clock.report(),
                                            "measuredAt":measured_at, "endTick":tick}));
                                }
                            }
                        }
                    }
                }
            }
        }
        Ok(true)
    }
    fn execute(&mut self, action: Value) -> Result<Value> {
        let outcome = actions::execute(
            &action,
            &mut self.character,
            &mut self.scene,
            Some(&self.assets.catalog),
            &mut self.pending,
        );
        for (op, body) in outcome.packets {
            self.socket.send(op, &body)?;
        }
        self.socket.flush()?;
        Ok(outcome.result)
    }
    fn action_request(&mut self, action: Value, reply: Reply) {
        if self.count_request.is_some() {
            reply.finish(Ok(json!({"result":{"success":false,"reason":"busy","message":"Waiting for the current numeric input."}})));
            return;
        }
        match self.execute(action) {
            Err(err) => reply.finish(Err(err)),
            Ok(mut result) => {
                let amount = result
                    .as_object_mut()
                    .and_then(|obj| obj.remove("awaitCount"))
                    .and_then(|v| v.as_i64())
                    .and_then(|n| i32::try_from(n).ok());
                if let Some(amount) = amount {
                    self.count_request = Some((
                        amount,
                        Instant::now() + Duration::from_secs(3),
                        result,
                        reply,
                    ));
                } else {
                    reply.finish(Ok(json!({"result":result})));
                }
            }
        }
    }
    fn resume_count_prompt(&mut self) -> Result<()> {
        let Some((_, deadline, _, _)) = self.count_request.as_ref() else {
            return Ok(());
        };
        if !self.character.ui.dialog_input && Instant::now() < *deadline {
            return Ok(());
        }
        let (amount, _, result, reply) = self.count_request.take().unwrap();
        if !self.character.ui.dialog_input {
            reply.finish(Ok(json!({"result":{"success":false,"reason":"no_dialog","message":"Numeric input dialog did not open."}})));
            return Ok(());
        }
        if let Err(err) = self
            .socket
            .send(180, &amount.to_be_bytes())
            .and_then(|_| self.socket.flush())
        {
            reply.finish(Err(err.clone()));
            return Err(err);
        }
        self.character.ui.dialog_input = false;
        reply.finish(Ok(json!({"result":result})));
        Ok(())
    }
    fn serve(
        &mut self,
        rx: Receiver<Command>,
        wake: UnixDatagram,
        cancel: &Cancellation,
    ) -> std::result::Result<(), End> {
        let mut keepalive = Instant::now() + Duration::from_secs(1);
        let mut cycle = Instant::now() + Duration::from_millis(20);
        let mut transport_sample = Instant::now();
        let mut was_quiet = false;
        // Drain bytes buffered at login. A timer-only wake has no new input.
        let mut readable = true;
        loop {
            cancel.check().map_err(|e| End::new("stopped", e))?;
            let busy = readable && self.pump()?;
            self.resume_count_prompt()
                .map_err(|e| End::new("disconnected", e))?;
            let now = Instant::now();
            let packet_age = now.saturating_duration_since(self.last_packet);
            let quiet = packet_age >= Duration::from_secs(10);
            if quiet != was_quiet || now >= transport_sample {
                if quiet {
                    self.socket
                        .ping()
                        .map_err(|e| End::new("disconnected", e))?;
                }
                self.out.event(
                    &self.account,
                    self.generation,
                    "transport",
                    json!({
                        "packetAgeMs": packet_age.as_millis(),
                        "binaryAgeMs": self.socket.last_binary.map(|at| at.elapsed().as_millis()),
                        "pongAgeMs": self.socket.last_pong.map(|at| at.elapsed().as_millis()),
                    }),
                );
                was_quiet = quiet;
                transport_sample = now + Duration::from_secs(if quiet { 5 } else { 15 });
            }
            if now >= cycle {
                self.scene.advance_cycle();
                cycle = now + Duration::from_millis(20);
            }
            if now >= keepalive {
                self.socket
                    .send(181, &[])
                    .map_err(|e| End::new("error", e))?;
                keepalive = now + Duration::from_secs(1);
            }
            while let Ok(cmd) = rx.try_recv() {
                match cmd {
                    Command::State(reply) => reply.finish(Ok(json!({"state":&self.last_state}))),
                    Command::Action(action, reply) => self.action_request(action, reply),
                }
            }
            self.socket
                .flush()
                .map_err(|e| End::new("disconnected", e))?;
            if busy {
                // The batch limit may leave decoded input inside tungstenite.
                readable = true;
                continue;
            }
            let mut fds = [
                libc::pollfd {
                    fd: wake.as_raw_fd(),
                    events: libc::POLLIN,
                    revents: 0,
                },
                libc::pollfd {
                    fd: self.socket.readable_fd(),
                    events: libc::POLLIN
                        | if self.socket.needs_write() {
                            libc::POLLOUT
                        } else {
                            0
                        },
                    revents: 0,
                },
            ];
            let timeout = cycle
                .min(keepalive)
                .saturating_duration_since(Instant::now())
                .as_millis() as i32
                + 1;
            // Both descriptors and the stack array stay alive until poll returns.
            let count = unsafe { libc::poll(fds.as_mut_ptr(), fds.len() as libc::nfds_t, timeout) };
            if count < 0 {
                let e = io::Error::last_os_error();
                if e.kind() != io::ErrorKind::Interrupted {
                    return Err(End::new("error", e.to_string()));
                }
            }
            // Handle errors, hangups and TLS write readiness as well as input.
            readable = check_input(count, fds[1].revents);
            if !readable {
                self.work.skipped += 1;
            }
            if fds[0].revents != 0 {
                let _ = wake.recv(&mut [0; 1]);
            }
        }
    }
}

struct Pool {
    out: Arc<Output>,
    caches: Caches,
    generation: u64,
}
impl Pool {
    fn new() -> Self {
        Self {
            out: Default::default(),
            caches: Default::default(),
            generation: 0,
        }
    }
    fn close(&mut self, account: &str) {
        let handle = self
            .out
            .sessions
            .lock()
            .unwrap_or_else(|p| p.into_inner())
            .remove(account);
        if let Some(handle) = handle {
            handle.stop();
            let _ = Output::write(&json!({"event":"end","account":account,"reason":"stopped"}));
        }
    }
    fn open(&mut self, account: String, v: &Value, reply: Reply) {
        if self
            .out
            .sessions
            .lock()
            .unwrap_or_else(|p| p.into_inner())
            .contains_key(&account)
        {
            reply.finish(Err("account already open or opening".into()));
            return;
        }
        let login = match Login::parse(v) {
            Ok(login) => login,
            Err(e) => {
                reply.finish(Err(e));
                return;
            }
        };
        let (wake, control) = match UnixDatagram::pair() {
            Ok(pair) => pair,
            Err(e) => {
                reply.finish(Err(e.to_string()));
                return;
            }
        };
        if let Err(err) = control.set_nonblocking(true) {
            reply.finish(Err(err.to_string()));
            return;
        }
        let (tx, rx) = mpsc::sync_channel(32);
        self.generation += 1;
        let gen = self.generation;
        let out = Arc::clone(&self.out);
        let caches = Arc::clone(&self.caches);
        let name = account.clone();
        let cancel = Arc::new(Cancellation::default());
        let token = Arc::clone(&cancel);
        self.out.sessions.lock().unwrap().insert(
            account.clone(),
            Account {
                commands: tx,
                wake: control,
                cancel,
                generation: gen,
            },
        );
        let guard = Arc::clone(&out);
        let spawn = thread::Builder::new()
            .name(format!("lite-session-{gen}"))
            .spawn(move || {
                let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                    let setup = (|| -> Result<_> {
                        token.check()?;
                        let assets = shared_assets(&caches, &login.cache)?;
                        token.check()?;
                        let mut socket = wire::connect(
                            &login.url,
                            &name,
                            &login.username,
                            &login.password,
                            assets.crc,
                            &login.modulus,
                            &login.exponent,
                            &token,
                        )?;
                        socket.set_polling()?;
                        token.check()?;
                        Ok((assets, socket))
                    })();
                    // Credentials are needed only by the login handshake.
                    let mut login = login;
                    let username = std::mem::take(&mut login.username);
                    drop(login);
                    let (assets, socket) = match setup {
                        Ok(pair) => pair,
                        Err(e) => {
                            guard.forget(&name, gen);
                            reply.finish(Err(e));
                            return None;
                        }
                    };
                    let mut scene = Scene::new(
                        Arc::clone(&assets.world),
                        Arc::clone(&assets.catalog.animations),
                    );
                    scene.has_local_player = true;
                    let mut pending = actions::ActionState::default();
                    pending.username = username.clone();
                    let mut session = Session {
                        account: name.clone(),
                        username,
                        generation: gen,
                        out: Arc::clone(&out),
                        character: Character::new(Arc::clone(&assets.interfaces)),
                        scene,
                        socket,
                        assets,
                        pending,
                        count_request: None,
                        bank_synced: false,
                        work: Work::default(),
                        cpu_sample: None,
                        last_state: None,
                        last_packet: Instant::now(),
                        dispatch_errors: VecDeque::new(),
                    };
                    if !reply.opened(&name, gen) {
                        return None;
                    }
                    let err = session
                        .serve(rx, wake, &token)
                        .err()
                        .unwrap_or_else(|| End::new("stopped", ""));
                    Some(err)
                }));
                token.stop();
                match result {
                    Ok(Some(end)) => guard.event(
                        &name,
                        gen,
                        "end",
                        json!({"reason":end.reason,"detail":end.detail}),
                    ),
                    Err(_) => guard.event(
                        &name,
                        gen,
                        "end",
                        json!({"reason":"error","detail":"account simulation failed"}),
                    ),
                    Ok(None) => guard.forget(&name, gen),
                }
            });
        if spawn.is_err() {
            self.out.forget(&account, gen);
        }
    }
    fn command(&mut self, v: Value) -> bool {
        let id = v["id"].clone();
        let reply = Reply {
            id: Some(id),
            out: Arc::clone(&self.out),
        };
        if !(v["id"].is_u64() || v["id"].is_string()) {
            reply.finish(Err("missing request id".into()));
            return true;
        }
        let op = v["op"].as_str().unwrap_or("");
        if op == "quit" {
            self.stop();
            reply.finish(Ok(json!({})));
            return false;
        }
        let name = match string(&v, "account") {
            Ok(s) if s.len() <= 256 => s,
            _ => {
                reply.finish(Err("invalid account key".into()));
                return true;
            }
        };
        match op {
            "open" => self.open(name, &v, reply),
            "close" => {
                self.close(&name);
                reply.finish(Ok(json!({})));
            }
            "state" | "action" => match self
                .out
                .sessions
                .lock()
                .unwrap_or_else(|p| p.into_inner())
                .get(&name)
            {
                None => reply.finish(Err("account session is closed".into())),
                Some(account) => {
                    if op == "state" {
                        account.send(Command::State(reply))
                    } else if v["action"].is_object() {
                        account.send(Command::Action(v["action"].clone(), reply))
                    } else {
                        reply.finish(Err("missing action object".into()));
                    }
                }
            },
            _ => reply.finish(Err("unknown worker command".into())),
        }
        true
    }
    fn stop(&mut self) {
        let names = self
            .out
            .sessions
            .lock()
            .unwrap_or_else(|p| p.into_inner())
            .keys()
            .cloned()
            .collect::<Vec<_>>();
        for name in names {
            self.close(&name);
        }
    }
}
pub fn run() -> io::Result<()> {
    let mut pool = Pool::new();
    let mut input = io::stdin().lock();
    let mut line = Vec::new();
    const MAX_COMMAND: usize = 1024 * 1024;
    loop {
        use std::io::Read;
        line.clear();
        let n = input
            .by_ref()
            .take(MAX_COMMAND as u64 + 1)
            .read_until(b'\n', &mut line)?;
        if n == 0 {
            break;
        }
        if n > MAX_COMMAND {
            if line.last() != Some(&b'\n') {
                input.skip_until(b'\n')?;
            }
            pool.out.reply(
                Value::Null,
                Err("worker command exceeds maximum size".into()),
            );
            continue;
        }
        match serde_json::from_slice(&line) {
            Ok(v) => {
                if !pool.command(v) {
                    break;
                }
            }
            Err(_) => pool
                .out
                .reply(Value::Null, Err("invalid worker command JSON".into())),
        }
    }
    pool.stop();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn partial_rows_require_matching_identity_and_schema() {
        let old = json!({"tick":1,"nearbyNpcs":[{"index":3,"id":12,"x":2,"hp":10},{"index":4,"id":7,"x":2}],
            "nearbyLocs":[{"x":2,"z":1,"id":1,"distance":2},{"x":5,"z":1,"id":2,"distance":5},{"x":5,"z":1,"id":2,"distance":5}]});
        let current = json!({"tick":2,"nearbyNpcs":[{"index":4,"id":8,"x":1},{"index":3,"id":12,"x":3,"hp":null}],
            "nearbyLocs":[{"x":5,"z":1,"id":2,"distance":6},{"x":2,"z":1,"id":1,"distance":3}]});
        let mut frame = TickFrame::new("test", &current, Some(&old), vec![]);
        let sources = RowSources::default();
        frame.compact(&old, &sources, true, false);
        let packet = serde_json::to_value(frame).unwrap();
        assert_eq!(
            packet["rows"]["nearbyNpcs"][1],
            json!([0,{"x":3,"hp":null}])
        );
        assert_eq!(packet["rows"]["nearbyNpcs"][0], current["nearbyNpcs"][0]);
        assert_eq!(packet["rows"]["nearbyLocs"][1], json!([0,{"distance":3}]));
        assert_eq!(packet["rows"]["nearbyLocs"][0], current["nearbyLocs"][0]);
        let mut decoded = old.clone();
        replay_tick(&mut decoded, &current, Some(&old), &RowSources::default());
        assert_eq!(decoded, current);
        assert!(matches!(
            delta(0, &old["nearbyNpcs"][0], &json!({"index":3,"id":12,"x":3})),
            WireRow::Changed(_)
        ));
    }

    #[test]
    fn ordered_row_patches_preserve_full_command_state() {
        let original = json!({
            "tick":1,"nearbyNpcs":[{"index":2},{"index":3}],
            "nearbyPlayers":[{"index":4}],
            "nearbyLocs":[{"x":1,"z":2,"id":3,"reachable":false},{"x":1,"z":2,"id":3,"reachable":true}],
            "groundItems":[{"x":2,"z":1,"id":4,"count":2},{"id":6}]
        });
        let mut prior = original.clone();
        // Entity reuse takes ownership of the prior arrays.
        prior["nearbyNpcs"].take();
        prior["nearbyPlayers"].take();
        let current = json!({
            "tick":2,"nearbyNpcs":[{"index":3},{"index":2,"animId":6}],
            "nearbyPlayers":[{"index":5},{"index":4}],
            "nearbyLocs":[{"x":1,"z":2,"id":3,"reachable":true}],
            "groundItems":[{"id":6},{"x":2,"z":1,"id":4,"count":3}]
        });
        let mut sources = RowSources::default();
        sources.npcs.insert(3, 1);
        sources.players.insert(4, 0);
        let mut frame = TickFrame::new("p", &current, Some(&prior), vec![]);
        frame.compact(&prior, &sources, false, false);
        let wire = serde_json::to_value(frame).unwrap();
        assert_eq!(wire["rows"].as_object().unwrap().len(), 4);
        let mut decoded = wire["patch"].clone();
        for (key, items) in wire["rows"].as_object().unwrap() {
            decoded[key] = Value::Array(
                items
                    .as_array()
                    .unwrap()
                    .iter()
                    .map(|v| {
                        v.as_u64()
                            .map_or_else(|| v.clone(), |i| original[key][i as usize].clone())
                    })
                    .collect(),
            );
        }
        assert_eq!(decoded, current);
        let mut frame = TickFrame::new("p", &current, Some(&prior), vec![]);
        let empty = RowSources::default();
        frame.compact(&prior, &empty, false, false);
        assert!(frame.patch.unwrap().contains_key("nearbyNpcs"));
    }

    #[test]
    fn timer_and_command_wakes_do_not_require_a_socket_read() {
        assert!(!check_input(0, 0));
        assert!(!check_input(1, 0));
        assert!(check_input(-1, 0));
        for flag in [libc::POLLIN, libc::POLLHUP, libc::POLLERR, libc::POLLOUT] {
            assert!(check_input(1, flag));
        }
    }

    #[test]
    fn full_and_delta_frames_restore_exact_fields() {
        let before =
            json!({"tick":1,"revision":1,"stable":[{"id":1}],"optional":true,"nested":{"a":2}});
        let after =
            json!({"tick":2,"revision":2,"stable":[{"id":1}],"nested":{"a":3},"newValue":null});
        let first = serde_json::to_value(TickFrame::new("peer", &before, None, vec![])).unwrap();
        assert_eq!(first["state"], before);
        assert!(first.get("patch").is_none());
        let changed =
            serde_json::to_value(TickFrame::new("peer", &after, Some(&before), vec![1])).unwrap();
        assert!(changed.get("state").is_none());
        assert!(changed["patch"].get("stable").is_none());
        assert_eq!(changed["filterChat"], json!([1]));
        let mut restored = first["state"].clone();
        let object = restored.as_object_mut().unwrap();
        for name in changed["removed"].as_array().unwrap() {
            object.remove(name.as_str().unwrap());
        }
        object.extend(changed["patch"].as_object().unwrap().clone());
        assert_eq!(restored, after);
    }
    #[test]
    fn incremental_snapshots_keep_unchanged_arrays_and_drop_optional_fields() {
        let mut old = json!({"tick":1,"nearbyLocs":[1],"skills":[2],"old":true});
        let mut next = json!({"tick":2});
        let frame = serde_json::to_value(TickFrame::new("p", &next, Some(&old), vec![])).unwrap();
        assert_eq!(frame["patch"], json!({"tick":2}));
        assert_eq!(frame["removed"], json!(["old"]));
        restore_arrays(&mut next, &mut old);
        assert_eq!(next, json!({"tick":2,"nearbyLocs":[1],"skills":[2]}));
        let mut changed = json!({"tick":3,"nearbyLocs":[],"skills":[3]});
        restore_arrays(&mut changed, &mut next);
        assert_eq!(changed["nearbyLocs"], json!([]));
        assert_eq!(changed["skills"], json!([3]));
    }

    #[test]
    fn parses_login_status_without_echoing_credentials() {
        assert_eq!(login_code("game login rejected (6)"), Some(6));
        assert_eq!(login_code("game login hello rejected (5)"), Some(5));
        assert_eq!(login_code("game peer closed socket"), None);
        let mut input = json!({"host":"host:443","secured":true,"username":"test","password":"example","cacheDir":".","modulus":"11","exponent":"1"});
        assert_eq!(Login::parse(&input).unwrap().url, "wss://host:443/");
        input["host"] = "user:secret@host".into();
        assert_eq!(
            Login::parse(&input).err().unwrap(),
            "expected a game server hostname with optional port"
        );
    }
}

#[cfg(test)]
#[path = "crowd_test.rs"]
mod crowd_test;
