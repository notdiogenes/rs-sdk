use crate::lane as rsmod;
// The planner thread owns the v3 view of collision. Walking uses the original world.
use crate::Reply;
use ::rsmod::rsmod::CollisionType;
use flate2::read::GzDecoder;
use serde::Deserialize;
use serde_json::{json, Value as V};
use std::collections::{HashMap as Map, VecDeque};
use std::{
    io::Read,
    time::{Duration, Instant},
};
use tokio::sync::oneshot;
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct C(i32, i32, i32);
fn n(v: &V) -> i32 {
    v.as_i64().unwrap_or_default() as i32
}
fn at(v: &V) -> C {
    C(n(&v["level"]), n(&v["x"]), n(&v["z"]))
}
fn arr(v: &V) -> &[V] {
    v.as_array().map(|a| a.as_slice()).unwrap_or(&[])
}
fn has(v: &V, x: &V) -> bool {
    arr(v).contains(x)
}
fn coins(v: &V) -> i64 {
    v.as_i64().unwrap_or(0).max(0)
}
fn probe(p: &V, probes: &[V]) -> bool {
    p["action"]["probeAdmission"] == true && probes.contains(&p["id"])
}
fn charge(p: &V, balance: i64, probes: &[V]) -> i64 {
    if probe(p, probes) {
        0
    } else if p["req"]["coinFare"] == "shilo-cart" {
        (balance / 20).clamp(10, 200)
    } else {
        coins(&p["req"]["coins"])
    }
}
fn coins_before(p: &V, downstream: i64, probes: &[V]) -> i64 {
    if probe(p, probes) {
        return downstream;
    }
    if p["req"]["coinFare"] != "shilo-cart" {
        return downstream.saturating_add(coins(&p["req"]["coins"]));
    }
    let (mut lo, mut hi) = (downstream, downstream.saturating_add(200));
    while lo < hi {
        let mid = lo + (hi - lo) / 2;
        if mid - charge(p, mid, probes) >= downstream {
            hi = mid;
        } else {
            lo = mid + 1;
        }
    }
    lo
}
pub fn route_coins(plan: &V, probes: &[V]) -> i64 {
    arr(plan).iter().rev().fold(0, |needed, leg| {
        if let Some(p) = leg.get("portal") {
            coins_before(p, needed, probes)
        } else {
            needed
        }
    })
}
fn dist(a: C, b: C) -> i32 {
    (a.1 - b.1).abs().max((a.2 - b.2).abs())
}
// The relocated Zanaris and cosmic altar share surface-range coordinates,
// but a walk cannot cross the boundary. Only portal legs can enter or leave.
fn in_zanaris(c: C) -> bool {
    (2368..2496).contains(&c.1) && (4352..4480).contains(&c.2)
}
fn lower(a: C, b: C) -> i32 {
    if a.0 == b.0 && (a.2 >= 6400) == (b.2 >= 6400) && in_zanaris(a) == in_zanaris(b) {
        dist(a, b)
    } else {
        0
    }
}
fn walkable(c: C) -> bool {
    unsafe { !rsmod::isFlagged(c.1, c.2, c.0, 2359552) }
}
#[derive(Deserialize)]
struct Edge {
    p: V,
    key: String,
    input: Vec<u16>,
    output: Vec<u16>,
    dims: V,
    force: u8,
    transport: bool,
}
#[derive(Deserialize)]
struct Data {
    edges: Vec<Edge>,
    teles: Vec<V>,
    mask: Vec<(i32, i32, i32, u32, u32)>,
    fill: Vec<(i32, i32)>,
    #[serde(default)]
    sight: Vec<(i32, i32, i32, u32)>,
    objects: V,
    staff: V,
}
impl Data {
    // Each planner has an independent copy-on-write snapshot. Install the toolkit
    // collision differences once, without ever modifying the walking worker.
    fn install(&mut self) {
        unsafe {
            for &(x, z) in &self.fill {
                rsmod::deallocateIfPresent(x, z, 0);
            }
            for &(l, x, z, _, f) in &self.mask {
                rsmod::__set(x, z, l, f);
            }
            // These are the final v3 flags, not raw closed-door flags.
            // Release the one-time overlay immediately after applying it.
            for (l, x, z, f) in std::mem::take(&mut self.sight) {
                rsmod::__set(x, z, l, f);
            }
        }
    }
}
fn inflate(bytes: &[u8]) -> std::io::Result<Vec<u8>> {
    let mut out = Vec::new();
    GzDecoder::new(bytes).read_to_end(&mut out)?;
    Ok(out)
}
pub struct Planner {
    data: Data,
    zones: Map<(i32, i32, i32), usize>,
    comp: Vec<u8>,
    cache: Map<String, Vec<u8>>,
    cache_bytes: usize,
}
impl Planner {
    pub fn new() -> Result<Self, crate::AppError> {
        let mut data: Data =
            serde_json::from_reader(GzDecoder::new(&include_bytes!("../data/graph.gz")[..]))?;
        let comp = inflate(include_bytes!("../data/components.gz"))?;
        let keys = inflate(include_bytes!("../data/zones.gz"))?;
        if keys.len() % 12 != 0 || comp.len() != keys.len() / 12 * 128 {
            return Err("wrong navigation index size".into());
        }
        data.install();
        let zones = keys
            .chunks_exact(12)
            .enumerate()
            .map(|(i, b)| {
                let read = |k: usize| i32::from_le_bytes(b[k..k + 4].try_into().unwrap());
                ((read(0), read(4) >> 3, read(8) >> 3), i * 64)
            })
            .collect();
        Ok(Self {
            data,
            zones,
            comp,
            cache: Map::new(),
            cache_bytes: 0,
        })
    }
    fn label(&self, c: C) -> u16 {
        if let Some(base) = self.zones.get(&(c.0, c.1 >> 3, c.2 >> 3)) {
            let i = 2 * (base + ((c.1 as usize & 7) * 8) + (c.2 as usize & 7));
            u16::from_le_bytes([self.comp[i], self.comp[i + 1]])
        } else {
            0
        }
    }
    fn near(&self, c: C) -> Vec<u16> {
        let mut v = vec![];
        for x in -1..=1 {
            for z in -1..=1 {
                let a = self.label(C(c.0, c.1 + x, c.2 + z));
                if a > 0 && !v.contains(&a) {
                    v.push(a)
                }
            }
        }
        v
    }
    // Match solveToolkitRoute's NPC branch before checking graph/travel options.
    // The original walking worker must never be used for this v3 collision view.
    pub fn npc_stand(&self, q: &V) -> Option<V> {
        let (a, b, o) = (at(&q["from"]), at(&q["to"]), &q["opts"]);
        let size = o["npcSize"].as_u64().filter(|size| (1..=64).contains(size))? as u8;
        if a.0 != b.0 {
            return None;
        }
        let coord = |C(l, x, z)| json!({"level":l,"x":x,"z":z});
        if let Some(range) = o.get("npcRange") {
            let range = range.as_i64().filter(|r| (1..=10).contains(r))? as i32;
            let distance = (b.1 - a.1).max(b.2 - a.2)
                .max(a.1 - b.1 - i32::from(size) + 1)
                .max(a.2 - b.2 - i32::from(size) + 1);
            if distance > 0 && distance <= range
                && unsafe { rsmod::npcSight(a.0, a.1, a.2, b.1, b.2, size) } {
                return Some(coord(a));
            }
            if range > 2 {
                return None;
            }
        }
        let reached = |c: C| unsafe {
            rsmod::reached(c.0, c.1, c.2, b.1, b.2, size, size, 1, 0, -2, 0)
        };
        if reached(a) {
            return Some(coord(a));
        }
        let path = unsafe {
            rsmod::findLongPath(a.0, a.1, a.2, b.1, b.2, 1, size, size, 0, -2,
                true, 0, 500, CollisionType::NORMAL)
        };
        let packed = *path.last()?;
        let stand = C((packed >> 28) as i32, ((packed >> 14) & 16383) as i32, (packed & 16383) as i32);
        reached(stand).then(|| coord(stand))
    }
    pub fn solve(&mut self, q: &V, client: &oneshot::Sender<Reply>) -> Result<V, Failure> {
        let (a, b) = (at(&q["from"]), at(&q["to"]));
        let mut opts = q["opts"].clone();
        // Only a nearby admission is eligible for the no-cash probe, never
        // a future entrance reached after a different transport or teleport.
        if opts["transports"].is_object() {
            let balance = coins(&opts["transports"]["coins"]);
            let probes: Vec<_> = self.data.edges.iter().filter(|e| {
                e.transport && e.p["action"]["kind"] == "npc" &&
                    e.p["action"]["probeAdmission"] == true &&
                    coins(&e.p["req"]["coins"]) > balance &&
                    at(&e.p).0 == a.0 && dist(at(&e.p), a) <= 8
            }).map(|e| e.p["id"].clone()).collect();
            opts["transports"]["admissionProbes"] = json!(probes);
        }
        let o = &opts;
        if o["graph"] != "v3" || o["maxPortals"].as_u64().is_some_and(|n| n > 64) {
            return Err(Failure::Compatibility);
        }
        let start = Instant::now();
        let budget = o["maxMs"]
            .as_u64()
            .filter(|&t| t > 0)
            .map(Duration::from_millis);
        let grid = std::cell::Cell::new(false);
        let key = json!([q["from"], q["to"], o]).to_string();
        let cached = o["cache"] != false;
        if cached {
            if let Some(p) = self.cache.get(&key) {
                return Ok(serde_json::from_slice(p).expect("previously encoded plan"));
            }
        }

        let inside = b.0 == 0 && (3115..=3117).contains(&b.1) && (3450..=3453).contains(&b.2);
        let edges: Vec<_> = self
            .data
            .edges
            .iter()
            .filter(|e| {
                (inside || at(&e.p) != C(0, 3116, 9852))
                    && !arr(&o["deniedPortals"]).iter().any(|v| v == &e.key)
                    && (!e.transport || self.usable(&e.p, &o["transports"]))
            })
            .collect();
        let mut adj: Map<u16, Vec<u16>> = Map::new();
        for e in &edges {
            for &s in &e.input {
                adj.entry(s).or_default().extend(e.output.iter().copied())
            }
        }
        let ctx = Search {
            p: self,
            start,
            budget,
            client,
            grid: &grid,
            edges,
            adj,
            max: o["maxPortals"].as_i64().unwrap_or(3) as i32,
            range: o["maxWalk"].as_i64().unwrap_or(700) as i32,
            coins: o["transports"].is_object().then(|| coins(&o["transports"]["coins"])),
            probes: arr(&o["transports"]["admissionProbes"]),
        };
        let answer = json!(ctx.choose(a, b, o));
        if grid.get() {
            return Err(Failure::Compatibility);
        }
        if ctx.cancelled() {
            return if answer.is_null() {
                Err(Failure::Deadline)
            } else {
                Ok(answer)
            };
        }
        if cached && self.cache.len() < 20000 {
            // Capability sets vary by account. Bound both keys and serialized plans.
            let bytes = serde_json::to_vec(&answer).expect("JSON plan");
            let size = key.len() + bytes.len();
            if self.cache_bytes + size <= 8 * 1024 * 1024 {
                self.cache_bytes += size;
                self.cache.insert(key, bytes);
            }
        }
        Ok(answer)
    }
    fn usable(&self, p: &V, c: &V) -> bool {
        let r = &p["req"];
        if c.is_null() || has(&c["deny"], &p["id"]) {
            return false;
        }
        for k in ["items", "quests", "worn"] {
            if arr(&r[k]).iter().any(|v| !has(&c[k], v)) {
                return false;
            }
        }
        if (coins(&r["coins"]) > coins(&c["coins"]) && !probe(p, arr(&c["admissionProbes"])))
            || (r["axe"] == true && c["hasAxe"] != true)
            || (r["wilderness"] == true && c["wilderness"] != true)
            || (r["members"] == true && c["members"] == false)
        {
            return false;
        }
        if let Some(stats) = r["stats"].as_object() {
            for (k, v) in stats {
                if n(&c["stats"][k]) < n(v) {
                    return false;
                }
            }
        }
        if arr(&r["questsStarted"])
            .iter()
            .any(|v| !has(&c["questsStarted"], v) && !has(&c["quests"], v))
        {
            return false;
        }
        if r["anyItems"].is_array() && !arr(&r["anyItems"]).iter().any(|v| has(&c["items"], v)) {
            return false;
        }
        let obj = &self.data.objects;
        if r["banned"] == "entrana"
            && arr(&c["items"])
                .iter()
                .chain(arr(&c["worn"]))
                .any(|v| has(&obj["entranaBanned"], v))
        {
            return false;
        }
        r["slash"] != true
            || c["canSlash"].as_bool().unwrap_or_else(|| {
                has(&c["items"], &json!(946))
                    || arr(&c["worn"]).iter().any(|v| has(&obj["slash"], v))
            })
    }
    fn cast(&self, t: &V, c: &V, C(l, x, z): C) -> bool {
        if c.is_null()
            || has(&c["deny"], &t["id"])
            || (!c["only"].is_null() && !has(&c["only"], &t["id"]))
            || (t["members"] == true && c["members"] == false)
            || (z >= 6400 && c["fromUnderground"] == false)
        {
            return false;
        }
        if (l == 0 && (3333..=3388).contains(&x) && (3206..=3258).contains(&z))
            || ((3053..=3156).contains(&x) && (3056..=3136).contains(&z))
            || ((3072..=3118).contains(&x) && (9492..=9535).contains(&z))
        {
            return false;
        }
        if (2944..=3391).contains(&x) {
            let w = if (3520..=6399).contains(&z) {
                (z - 3520) / 8 + 1
            } else if l == 0 && (9920..=12799).contains(&z) {
                (z - 9920) / 8 + 1
            } else {
                0
            };
            if w > n(&t["maxWildy"]) {
                return false;
            }
        }
        let count = |v: &V| n(&c["inv"][v.to_string()]);
        if t["kind"] == "item" {
            return arr(&t["items"]).iter().any(|v| count(v) > 0);
        }
        if n(&c["magicLevel"]) < n(&t["magicLevel"]) {
            return false;
        }
        if let Some(k) = t["quest"].as_str() {
            if c["quests"][k] != true {
                return false;
            }
        }
        arr(&t["runes"]).iter().all(|r| {
            count(&r["obj"]) >= n(&r["count"])
                || arr(&c["worn"])
                    .iter()
                    .any(|i| has(&self.data.staff[i.to_string()], &r["obj"]))
        })
    }
}
pub enum Failure {
    Compatibility,
    Deadline,
}
struct Search<'a> {
    start: Instant,
    budget: Option<Duration>,
    client: &'a oneshot::Sender<Reply>,
    grid: &'a std::cell::Cell<bool>,
    p: &'a Planner,
    edges: Vec<&'a Edge>,
    adj: Map<u16, Vec<u16>>,
    max: i32,
    range: i32,
    coins: Option<i64>,
    probes: &'a [V],
}
type Plan = Vec<V>;
fn point(c: C) -> V {
    json!({"x":c.1,"z":c.2})
}
fn cost(plan: &Plan) -> i32 {
    plan.iter()
        .map(|l| {
            arr(&l["waypoints"])
                .windows(2)
                .map(|q| dist(at(&q[0]), at(&q[1])))
                .sum::<i32>()
                + if l.get("portal").is_some() {
                    5
                } else if l.get("teleport").is_some() {
                    15
                } else {
                    0
                }
        })
        .sum()
}
impl<'a> Search<'a> {
    fn with_funds(&self, balance: Option<i64>, probes: &'a [V]) -> Self {
        let edges: Vec<_> = self.edges.iter().copied().filter(|e| {
            !e.transport || balance.is_none_or(|n| {
                coins(&e.p["req"]["coins"]) <= n || probe(&e.p, probes)
            })
        }).collect();
        let mut adj: Map<u16, Vec<u16>> = Map::new();
        for e in &edges {
            for &s in &e.input {
                adj.entry(s).or_default().extend(e.output.iter().copied());
            }
        }
        Self {
            start: self.start, budget: self.budget, client: self.client, grid: self.grid,
            p: self.p, edges, adj, max: self.max, range: self.range,
            coins: balance, probes,
        }
    }
    fn cancelled(&self) -> bool {
        self.client.is_closed() || self.budget.is_some_and(|d| self.start.elapsed() > d)
    }
    fn approach(&self, a: C, mut b: C, e: Option<&Edge>) -> Option<V> {
        if self.cancelled() || in_zanaris(a) != in_zanaris(b) {
            return None;
        }
        let (mut w, mut h, mut angle, mut shape, mut force) = (1, 1, 0, -1, 0);
        let mut radius = 1;
        if let Some(e) = e {
            if e.p["stand"].is_object() {
                b = at(&e.p["stand"]);
                b.0 = a.0;
                radius = 0
            } else {
                w = n(&e.dims["w"]) as u8;
                h = n(&e.dims["l"]) as u8;
                shape = e.p["shape"].as_i64().unwrap_or(10) as i8;
                angle = n(&e.p["angle"]) as u8;
                force = e.force;
            }
        }
        let good = |c: C| {
            if shape < 0 {
                dist(c, b) <= radius
            } else {
                unsafe { rsmod::reached(a.0, c.1, c.2, b.1, b.2, w, h, 1, angle, shape, force) }
            }
        };
        let mut wp = vec![point(a)];
        if !good(a) {
            let raw = unsafe {
                rsmod::findLongPath(
                    a.0,
                    a.1,
                    a.2,
                    b.1,
                    b.2,
                    1,
                    w,
                    h,
                    angle,
                    shape,
                    true,
                    force,
                    600,
                    CollisionType::NORMAL,
                )
            };
            let unpack = |u: u32| C(a.0, ((u >> 14) & 16383) as i32, (u & 16383) as i32);
            if !raw.last().is_some_and(|&v| good(unpack(v))) {
                // Preserve the weighted grid fallback for journeys outside the
                // native BFS window. Replay the entire search with the stock solver.
                if e.is_none() && (a.2 >= 6400) == (b.2 >= 6400) && dist(a, b) > 1023 {
                    self.grid.set(true);
                }
                return None;
            }
            wp.extend(raw.into_iter().map(|u| point(unpack(u))));
        }
        Some(json!({"waypoints":wp}))
    }
    fn hops(&self, a: C, limit: i32) -> Map<u16, i32> {
        let mut d = Map::new();
        let c = self.p.label(a);
        let start = if c != 0 && walkable(a) {
            vec![c]
        } else {
            self.p.near(a)
        };
        let mut q = VecDeque::from(start);
        for &x in &q {
            d.insert(x, 0);
        }
        while let Some(s) = q.pop_front() {
            let k = d[&s] + 1;
            if k > limit {
                continue;
            }
            if let Some(near) = self.adj.get(&s) {
                for &v in near {
                    if let std::collections::hash_map::Entry::Vacant(e) = d.entry(v) {
                        e.insert(k);
                        q.push_back(v)
                    }
                }
            }
        }
        d
    }
    fn walk(&self, a: C, b: C) -> Option<Plan> {
        if self.cancelled() {
            return None;
        }
        let d = self.hops(a, self.max);
        let start = minimum(&d, &self.p.near(b))?.max(1);
        (start..=self.max).find_map(|k| self.plan(a, b, k, None, &d, &mut vec![], 0))
    }
    fn plan(
        &self,
        a: C,
        b: C,
        k: i32,
        op: Option<&Edge>,
        d: &Map<u16, i32>,
        used: &mut Vec<(i32, i32, i32, i32)>,
        downstream: i64,
    ) -> Option<Plan> {
        if self.cancelled() || self.coins.is_some_and(|c| downstream > c) {
            return None;
        }
        let last = |s: C| {
            self.approach(s, b, op).or_else(|| {
                if op.is_some_and(|e| e.p["stand"].is_null()) {
                    self.approach(s, b, None)
                } else {
                    None
                }
            })
        };
        if a.0 == b.0 {
            if let Some(w) = last(a) {
                return Some(vec![w]);
            }
        }
        if k == 0 {
            return None;
        }
        let targets = op.map_or_else(|| self.p.near(b), |e| e.input.clone());
        let mut cand = vec![];
        for &e in &self.edges {
            let end = at(&e.p["dest"]);
            if end.0 != b.0
                || dist(end, b) > self.range
                || !e.output.iter().any(|c| targets.contains(c))
            {
                continue;
            }
            if !minimum(d, &e.input).is_some_and(|m| m < k) {
                continue;
            }
            let loc = at(&e.p);
            let key = (loc.1, loc.2, end.1, end.2);
            if !used.contains(&key) {
                cand.push((e, loc, end, key));
            }
        }
        cand.sort_by_key(|(e, _, end, _)| (e.p["trust"] == "estimate", dist(*end, b)));
        for (e, loc, end, key) in cand {
            if self.cancelled() {
                return None;
            }
            let required = coins_before(&e.p, downstream, self.probes);
            if self.coins.is_some_and(|c| required > c) {
                continue;
            }
            let Some(w) = last(end) else { continue };
            if a.0 == loc.0 && dist(a, loc) <= self.range {
                if let Some(mut f) = self.approach(a, loc, Some(e)) {
                    f["portal"] = e.p.clone();
                    return Some(vec![f, w]);
                }
            }
            if a.0 != loc.0 || k > 1 {
                used.push(key);
                let result = self.plan(a, loc, k - 1, Some(e), d, used, required);
                used.pop();
                if let Some(mut f) = result {
                    f.last_mut().unwrap()["portal"] = e.p.clone();
                    f.push(w);
                    return Some(f);
                }
            }
        }
        None
    }
    fn best(&self, a: C, b: C, o: &V) -> Option<Plan> {
        let mut best = self.walk(a, b);
        let tele = if matches!(
            std::env::var("NAV_TELEPORTS")
                .unwrap_or_default()
                .to_ascii_lowercase()
                .as_str(),
            "0" | "off" | "false"
        ) {
            &V::Null
        } else {
            &o["teleports"]
        };
        let tc = tele["costTiles"].as_i64().unwrap_or(15) as i32;
        let mut bound = best.as_ref().map_or(i32::MAX, cost)
            - tele["minSaveTiles"].as_i64().unwrap_or(10) as i32;
        let mut options: Vec<_> = self
            .p
            .data
            .teles
            .iter()
            .filter(|r| self.p.cast(&r["t"], tele, a))
            .map(|r| (r, at(&r["t"]["landing"])))
            .collect();
        options.sort_by_key(|(_, c)| lower(*c, b));
        for (r, c) in options.into_iter().take(4) {
            if self.cancelled() || tc + lower(c, b) >= bound {
                break;
            }
            if let Some(mut rest) = self.with_funds(self.coins, &[]).walk(c, b) {
                let v = tc + cost(&rest);
                if v < bound {
                    bound = v;
                    rest.insert(0, json!({"waypoints":[point(a)],"teleport":r["leg"]}));
                    best = Some(rest)
                }
            }
        }
        if o["travel"] == false {
            return best;
        }
        bound = best.as_ref().map_or(i32::MAX, cost) - 10;
        let mut fast = vec![];
        for &e in &self.edges {
            if e.p["travel"] != true {
                continue;
            }
            let (x, z) = (at(&e.p), at(&e.p["dest"]));
            let tc = e.p["cost"].as_i64().unwrap_or(20) as i32;
            let lb = lower(a, x) + tc + lower(z, b);
            if self.cancelled() || lb >= bound {
                continue;
            }
            if let (Some(u), Some(v)) = (
                minimum(&self.hops(a, 6), &e.input),
                minimum(&self.hops(z, 6), &self.p.near(b)),
            ) {
                fast.push((lb + 5 * (u + v), tc, e, x, z, u))
            }
        }
        fast.sort_by_key(|f| f.0);
        for (lb, tc, e, x, z, u) in fast.into_iter().take(4) {
            if self.cancelled() || lb >= bound {
                break;
            }
            let direct = if a.0 == x.0 && (a.2 >= 6400) == (x.2 >= 6400) {
                self.approach(a, x, Some(e)).map(|v| vec![v])
            } else {
                None
            };
            let Some(mut pre) = direct.or_else(|| {
                (u.max(1)..=self.max.min(6)).find_map(|k| {
                    self.plan(
                        a,
                        x,
                        k,
                        Some(e),
                        &self.hops(a, k),
                        &mut vec![(x.1, x.2, z.1, z.2)],
                        coins_before(&e.p, 0, self.probes),
                    )
                })
            }) else {
                continue;
            };
            pre.last_mut().unwrap()["portal"] = e.p.clone();
            let remaining = self.coins.map(|balance| {
                pre.iter().fold(balance, |left, leg| {
                    leg.get("portal").map_or(left, |p| left - charge(p, left, self.probes))
                })
            });
            if remaining.is_some_and(|left| left < 0) {
                continue;
            }
            if let Some(rest) = self.with_funds(remaining, &[]).walk(z, b) {
                let v = cost(&pre) + tc - 5 + cost(&rest);
                if v < bound {
                    bound = v;
                    pre.extend(rest);
                    best = Some(pre)
                }
            }
        }
        best
    }
    fn choose(&self, a: C, b: C, o: &V) -> Option<Plan> {
        let direct = self.best(a, b, o)?;
        let face = |c: C| unsafe { rsmod::reached(b.0, c.1, c.2, b.1, b.2, 1, 1, 1, 0, 10, 0) };
        let last = |p: &Plan| at(arr(&p.last().unwrap()["waypoints"]).last().unwrap());
        if walkable(b) || face(last(&direct)) {
            return Some(direct);
        }
        let alt = [(1, 0), (-1, 0), (0, 1), (0, -1)]
            .into_iter()
            .map(|(x, z)| C(b.0, b.1 + x, b.2 + z))
            .filter(|c| walkable(*c) && face(*c))
            .filter_map(|c| self.best(a, c, o))
            .filter(|p| face(last(p)))
            .min_by_key(cost);
        alt.or(Some(direct))
    }
}
fn minimum(d: &Map<u16, i32>, goals: &[u16]) -> Option<i32> {
    goals.iter().filter_map(|g| d.get(g).copied()).min()
}

// The supervisor validates the source JSON with prepareToolkitTransportCatalog
// and supplies canonical, versioned portals. Derive labels from this release's
// already warm map and swap only when every row is ready.
impl Planner {
    pub fn current(&self, id: &str, version: &str) -> bool {
        self.data
            .edges
            .iter()
            .any(|e| e.transport && e.key == id && e.p["transportVersion"] == version)
    }
    pub fn install(&mut self, portals: &V) -> Option<()> {
        let mut additions = Vec::new();
        let mut ids = std::collections::HashSet::new();
        for p in portals.as_array()? {
            let id = p["id"].as_str()?;
            if id.is_empty()
                || !ids.insert(id)
                || p["transportVersion"].as_str()?.is_empty()
                || !coordinate(p)
                || !coordinate(&p["dest"])
            {
                return None;
            }
            let dims = &p["dims"];
            let w = u8::try_from(dims["w"].as_u64()?).ok()?;
            let h = u8::try_from(dims["l"].as_u64()?).ok()?;
            let force = u8::try_from(p["forceApproach"].as_u64()?).ok()?;
            let from = at(p);
            let to = at(&p["dest"]);
            let mut input = vec![];
            if let Some(stand) = p.get("stand") {
                let c = self.label(C(from.0, n(&stand["x"]), n(&stand["z"])));
                if c != 0 {
                    input.push(c)
                }
            } else {
                input = self.near(from);
                let m = w.max(h) as i32;
                let angle = n(&p["angle"]) as u8;
                let shape = p["shape"].as_i64().unwrap_or(10) as i8;
                for x in from.1 - 1..=from.1 + m {
                    for z in from.2 - 1..=from.2 + m {
                        let c = self.label(C(from.0, x, z));
                        if c != 0
                            && !input.contains(&c)
                            && unsafe {
                                rsmod::reached(
                                    from.0, x, z, from.1, from.2, w, h, 1, angle, shape, force,
                                )
                            }
                        {
                            input.push(c);
                        }
                    }
                }
            }
            let end = self.label(to);
            let output = if end != 0 && walkable(to) {
                vec![end]
            } else {
                self.near(to)
            };
            additions.push(Edge {
                p: p.clone(),
                key: id.to_owned(),
                input,
                output,
                dims: dims.clone(),
                force,
                transport: true,
            });
        }
        self.data.edges.retain(|e| !e.transport);
        self.data.edges.extend(additions);
        self.cache.clear();
        self.cache_bytes = 0;
        Some(())
    }
}

pub fn coordinate(p: &V) -> bool {
    p["level"].as_u64().is_some_and(|l| l < 4)
        && ["x", "z"]
            .iter()
            .all(|k| p[k].as_u64().is_some_and(|v| v < 16384))
}
