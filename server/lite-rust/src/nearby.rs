//! RS289 nearby state as published by BotStateCollector. Scene coordinates are
//! build-area tile indices here; only the SDK output and catalog lookups use
//! world coordinates and definition IDs respectively.
use super::{cell, inside, Scene, SIZE};
use crate::catalog::Catalog;
use crate::state::{appearance_identity, Character};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap, VecDeque};
use std::sync::{Arc, Mutex};

type Tile = (i32, i32);
type Footprint = (i32, i32, i32, i32, i32);
const DEFAULT_RADIUS: i32 = 15;
const COLLISION: u32 = 0x280100;
const N: u32 = 0x02;
const E: u32 = 0x08;
const S: u32 = 0x20;
const W: u32 = 0x80;
const STEPS: [(i32, i32, u32, u8); 8] = [
    (-1, 0, E, 2),
    (1, 0, W, 8),
    (0, -1, N, 1),
    (0, 1, S, 4),
    (-1, -1, 0x0e, 3),
    (1, -1, 0x83, 9),
    (-1, 1, 0x38, 6),
    (1, 1, 0xe0, 12),
];

fn index(x: i32, z: i32) -> usize {
    (x * SIZE + z) as usize
}

pub(crate) fn next_steps(
    flags: &[u32],
    x: i32,
    z: i32,
) -> impl Iterator<Item = (i32, i32, u8)> + '_ {
    STEPS.into_iter().filter_map(move |(dx, dz, mask, back)| {
        let (nx, nz) = (x + dx, z + dz);
        if !inside(nx, nz) || flags[index(nx, nz)] & (mask | COLLISION) != 0 {
            return None;
        }
        if dx != 0 && dz != 0 {
            let across = if dx < 0 { E } else { W };
            let along = if dz < 0 { N } else { S };
            if flags[index(nx, z)] & (across | COLLISION) != 0
                || flags[index(x, nz)] & (along | COLLISION) != 0
            {
                return None;
            }
        }
        Some((nx, nz, back))
    })
}

/// Return the shape, angle, footprint dimensions, and rotated approach block
/// mask expected by tryMoveTo. Wall shapes use the wire shape plus one.
pub(crate) fn loc_footprint(
    shape: i32,
    angle: i32,
    width: i32,
    length: i32,
    force: i32,
) -> Footprint {
    if matches!(shape, 10 | 11 | 22) {
        let (w, h) = if angle & 1 == 0 {
            (width, length)
        } else {
            (length, width)
        };
        let rotated = if angle == 0 {
            force
        } else {
            ((force << angle) & 15) | (force >> (4 - angle))
        };
        (0, 0, w, h, rotated)
    } else {
        (shape + 1, angle, 0, 0, 0)
    }
}

/// CollisionMap.testWall / testWDecor / testLoc, combined with the router's
/// early arrival on the destination tile itself. Coordinates use tile units.
pub(crate) fn arrived(
    flags: &[u32],
    src: Tile,
    dst: Tile,
    shape: i32,
    angle: i32,
    width: i32,
    length: i32,
    force: i32,
) -> bool {
    let ((sx, sz), (x, z)) = (src, dst);
    if !inside(sx, sz) {
        return false;
    }
    if src == dst {
        return true;
    }
    let flag = flags[index(sx, sz)];
    // West, north, east, south of the footprint. Each tile's wall mask faces
    // back toward the destination; the footprint's force bit faces outward.
    const WALL: [u32; 4] = [E, S, W, N];
    const FORCE: [i32; 4] = [8, 1, 2, 4];
    if width > 0 && length > 0 {
        let (max_x, max_z) = (x + width - 1, z + length - 1);
        let in_x = (x..=max_x).contains(&sx);
        let in_z = (z..=max_z).contains(&sz);
        if in_x && in_z {
            return true;
        }
        let faces = [
            sx == x - 1 && in_z,
            sz == max_z + 1 && in_x,
            sx == max_x + 1 && in_z,
            sz == z - 1 && in_x,
        ];
        if (0..4).any(|i| faces[i] && flag & WALL[i] == 0 && force & FORCE[i] == 0) {
            return true;
        }
    }
    let side = match (sx - x, sz - z) {
        (-1, 0) => 0,
        (0, 1) => 1,
        (1, 0) => 2,
        (0, -1) => 3,
        _ => return false,
    };
    let angle = angle as usize & 3;
    let wall_clear = flag & WALL[side] == 0;
    let walk_clear = flag & (WALL[side] | COLLISION) == 0;
    match shape {
        1 => side == angle || (side % 2 != angle % 2 && walk_clear),
        3 => side == angle || side == (angle + 1) % 4 || walk_clear,
        7 | 8 => {
            let a = if shape == 8 { (angle + 2) % 4 } else { angle };
            (side == (a + 2) % 4 || side == (a + 3) % 4) && wall_clear
        }
        9 | 10 => wall_clear,
        _ => false,
    }
}

// Compare the inputs that affect rendered entities, including timers that can
// expire without a packet. Preserve slot order for equal-distance ties.
#[derive(PartialEq)]
struct EntityKey {
    slot: u16,
    kind: i32,
    x: i32,
    z: i32,
    target: i32,
    anim: i32,
    spot: i32,
    health: Option<[u8; 4]>,
    combat_tick: Option<u32>,
    appearance: Arc<[u8]>,
}

impl EntityKey {
    fn new(slot: u16, entity: &super::Entity, cycle: u32, npc: Option<&Character>) -> Self {
        Self {
            slot,
            kind: entity.kind,
            x: entity.x,
            z: entity.z,
            target: entity.target(),
            anim: entity.anim(),
            spot: entity.spotanim(),
            health: (entity.combat_until > cycle).then_some(entity.hit),
            combat_tick: npc.and_then(|c| c.npc_combat_tick(slot)),
            appearance: if npc.is_none() {
                entity.appearance.clone()
            } else {
                Arc::default()
            },
        }
    }
}

// Reuse the previous snapshot's owned JSON, without a second per-session
// copy. Only take the array when replacing it. TickFrame then publishes
// the new order, with prior positions for the rows moved verbatim.
fn reusable_rows(
    previous: Option<&mut Value>,
    field: &str,
    old: &[EntityKey],
    new: &[EntityKey],
    positions: &mut HashMap<u16, usize>,
) -> HashMap<u16, Value> {
    // Move only the rows that will be reused. The wire encoder can still
    // compare changed entities with their original slots before the tick ends.
    let Some(Value::Array(rows)) = previous.and_then(|p| p.get_mut(field)) else {
        return HashMap::new();
    };
    if new.is_empty() {
        return HashMap::new();
    }
    let by_slot: HashMap<_, _> = old.iter().map(|key| (key.slot, key)).collect();
    let unchanged: std::collections::HashSet<_> = new
        .iter()
        .filter(|key| by_slot.get(&key.slot).copied() == Some(*key))
        .map(|key| key.slot)
        .collect();
    let mut result = HashMap::with_capacity(unchanged.len());
    for (i, row) in rows.iter_mut().enumerate() {
        let Some(slot) = row["index"].as_u64().and_then(|v| u16::try_from(v).ok()) else {
            continue;
        };
        if unchanged.contains(&slot) {
            positions.insert(slot, i);
            result.insert(slot, row.take());
        }
    }
    result
}

// Motion and hit updates do not require decoding a player's name, gear or
// level again. Keep ownership in the current snapshot, even with a legacy
// reader that needs the entire changed row.
pub(crate) type PlayerEdits = BTreeMap<&'static str, Value>;

fn combat_target(target: i32) -> (&'static str, i32) {
    match target {
        i if i < 0 => ("none", -1),
        i if i >= 32768 => ("player", i - 32768),
        i => ("npc", i),
    }
}

impl EntityKey {
    fn player_changes(&self, old: &Self, scene: &Scene, reach: Option<&Reach>) -> PlayerEdits {
        let mut changes = BTreeMap::new();
        if self.anim != old.anim {
            changes.insert("animId", self.anim.into());
        }
        if self.spot != old.spot {
            changes.insert("spotanimId", self.spot.into());
        }
        if self.health != old.health || self.target != old.target {
            let target = |k: &Self| combat_target(if k.health.is_some() { k.target } else { -1 });
            let (kind, id) = target(self);
            let (before, prior) = target(old);
            if kind != before {
                changes.insert("combatTargetType", kind.into());
            }
            if id != prior {
                changes.insert("combatTargetIndex", id.into());
            }
            if self.health.is_some() != old.health.is_some() {
                changes.insert("inCombat", self.health.is_some().into());
            }
            let hp = self.health.filter(|h| h[3] > 0);
            let was = old.health.filter(|h| h[3] > 0);
            for (field, i) in [("hp", 2), ("maxHp", 3)] {
                if hp.map(|h| h[i]) != was.map(|h| h[i]) {
                    changes.insert(field, hp.map(|h| h[i]).into());
                }
            }
        }
        if self.x != old.x || self.z != old.z {
            let (x, z) = (self.x - scene.base_x, self.z - scene.base_z);
            changes.insert("x", self.x.into());
            changes.insert("z", self.z.into());
            changes.insert(
                "distance",
                (x - scene.local_x)
                    .abs()
                    .max((z - scene.local_z).abs())
                    .into(),
            );
            if let Some(probe) = reach {
                changes.insert("reachable", probe.can_reach(x, z, (0, 0, 1, 1, 0)).into());
            }
        }
        changes
    }
}

// Reachability from A is identical to reachability from B if A can reach B
// and B can get back to A on the same map. Check the return edge explicitly:
// collision can be directional. A two-step return handles running.
fn can_reuse(flags: &[u32], visited: &[bool], old: Tile, new: Tile) -> bool {
    let (x, z) = new;
    if !visited[index(x, z)] || (old.0 - x).abs().max((old.1 - z).abs()) > 2 {
        return false;
    }
    next_steps(flags, x, z).any(|(nx, nz, _)| {
        (nx, nz) == old || next_steps(flags, nx, nz).any(|(tx, tz, _)| (tx, tz) == old)
    })
}

#[derive(Default)]
pub(crate) struct RowSources {
    pub chat_keep: usize,
    pub npcs: HashMap<u16, usize>,
    pub players: HashMap<u16, usize>,
    pub player_edits: HashMap<u16, (usize, PlayerEdits)>,
}

impl Scene {
    pub(crate) fn row_sources(&self) -> &RowSources {
        &self.nearby_cache.refs
    }
}

struct ReachEntry {
    plane: (i32, i32, i32),
    source: Tile,
    flags: Box<[u32]>,
    visited: Arc<Vec<bool>>,
}

// Shared only within one set of loaded assets. The exact plane comparison
// includes each account's applied object changes. Never share entity rows.
#[derive(Default)]
pub(super) struct SharedReachability(Mutex<VecDeque<ReachEntry>>);

impl SharedReachability {
    fn refresh(&self, cache: &mut ScanCache, plane: (i32, i32, i32), flags: &[u32], source: Tile) {
        const CAPACITY: usize = 16;
        if let Ok(mut entries) = self.0.lock() {
            if let Some(i) = entries.iter().position(|e| {
                e.plane == plane
                    && (e.source == source || can_reuse(flags, &e.visited, e.source, source))
                    && e.flags.as_ref() == flags
            }) {
                let hit = entries.remove(i).unwrap();
                cache.visited = hit.visited.clone();
                entries.push_front(hit);
                return;
            }
        }
        // Do the flood fill outside the shared lock.
        cache.fill(flags, source);
        if let Ok(mut entries) = self.0.lock() {
            entries.truncate(CAPACITY - 1);
            entries.push_front(ReachEntry {
                plane,
                source,
                flags: flags.into(),
                visited: cache.visited.clone(),
            });
        }
    }
}

#[derive(Default)]
pub(super) struct ScanCache {
    origin: Option<(i32, i32, i32, i32, i32)>,
    visited: Arc<Vec<bool>>,
    queue: VecDeque<Tile>,
    locations: Option<(i32, Vec<Value>)>,
    location_vars: (u64, u64),
    published: bool,
    ground_dirty: bool,
    locations_dirty: bool,
    refs: RowSources,
    npc_keys: Vec<EntityKey>,
    player_keys: Vec<EntityKey>,
    scratch_keys: Vec<EntityKey>,
}
impl ScanCache {
    pub(super) fn ground_changed(&mut self) {
        self.ground_dirty = true;
    }
    pub(super) fn locations_changed(&mut self) {
        self.locations = None;
    }
    // Only movement flags on the cached plane can affect next_steps/arrived.
    // Keep projectile flags in the grid for other consumers.
    pub(super) fn movement_changed(&self, i: usize, delta: u32) -> bool {
        self.origin.is_some_and(|(_, _, plane, _, _)| {
            i / (SIZE * SIZE) as usize == plane as usize && delta & (COLLISION | 0xff) != 0
        })
    }
    pub(super) fn invalidate(&mut self) {
        self.published = false;
        self.origin = None;
        self.locations = None;
    }
    fn fill(&mut self, flags: &[u32], src: Tile) {
        if Arc::get_mut(&mut self.visited).is_none() {
            self.visited = Arc::default();
        }
        let visited = Arc::get_mut(&mut self.visited).unwrap();
        visited.resize(flags.len(), false);
        visited.fill(false);
        let queue = &mut self.queue;
        queue.clear();
        visited[index(src.0, src.1)] = true;
        queue.push_back(src);
        while let Some((x, z)) = queue.pop_front() {
            for (nx, nz, _) in next_steps(flags, x, z) {
                let i = index(nx, nz);
                if !visited[i] {
                    visited[i] = true;
                    queue.push_back((nx, nz));
                }
            }
        }
    }
}
struct Reach<'a> {
    flags: &'a [u32],
    visited: &'a [bool],
}
impl Reach<'_> {
    fn can_reach(&self, x: i32, z: i32, rule: Footprint) -> bool {
        let (shape, angle, width, length, force) = rule;
        for sx in (x - 1).max(0)..=(x + width.max(1)).min(SIZE - 1) {
            for sz in (z - 1).max(0)..=(z + length.max(1)).min(SIZE - 1) {
                if self.visited[index(sx, sz)]
                    && arrived(
                        self.flags,
                        (sx, sz),
                        (x, z),
                        shape,
                        angle,
                        width,
                        length,
                        force,
                    )
                {
                    return true;
                }
            }
        }
        false
    }
}

fn text_or_unknown(s: &str) -> &str {
    if s.is_empty() {
        "Unknown"
    } else {
        s
    }
}

fn options<'a>(catalog: &'a Catalog, ids: &[u32; 5]) -> (Vec<&'a str>, Vec<Value>) {
    let mut options = Vec::new();
    let mut with_index = Vec::new();
    for (i, id) in ids.iter().enumerate() {
        let s = catalog.text(*id);
        if !s.is_empty() {
            options.push(s);
            with_index.push(json!({"text":s,"opIndex":i+1}));
        }
    }
    (options, with_index)
}

fn rock_name(id: usize) -> Option<&'static str> {
    Some(match id {
        2090 | 2091 | 3042 => "Rocks copper ore",
        2094 | 2095 | 3043 => "Rocks tin ore",
        2092 | 2093 => "Rocks iron ore",
        2096 | 2097 => "Rocks coal ore",
        2098 | 2099 => "Rocks gold ore",
        2100 | 2101 => "Rocks silver ore",
        2102 | 2103 => "Rocks mithril ore",
        2104 | 2105 => "Rocks adamantite ore",
        2106 | 2107 => "Rocks runite ore",
        2108 | 2109 => "Rocks clay ore",
        2110 => "Rocks blurite ore",
        2111 => "Rocks gem ore",
        2491 => "Rocks rune essence ore",
        _ => return None,
    })
}

fn worn_weapon(appearance: &[u8]) -> Option<u16> {
    let mut encoded = appearance.get(2..)?.iter().copied();
    for part in 0..=3 {
        let byte = encoded.next()?;
        let code = if byte == 0 {
            0
        } else {
            u16::from_be_bytes([byte, encoded.next()?])
        };
        if part == 0 && code == u16::MAX {
            return None;
        }
        if part == 3 {
            return code.checked_sub(512);
        }
    }
    None
}

fn sort_by_distance(items: &mut [Value]) {
    items.sort_by_cached_key(|item| item["distance"].as_i64().unwrap_or(0));
}

impl Scene {
    fn loc_value(&self, layer: usize, x: i32, z: i32) -> u32 {
        self.overlay
            .get(&(layer, self.level, x, z))
            .copied()
            .unwrap_or_else(|| self.shared.at(layer, self.level, x, z))
    }
    /// Resolve on the first matching scene layer (wall, wall decor, ground,
    /// ground decor), just like LiteClient.locSceneInfo. A stale click falls
    /// back to the definition's unrotated rectangular approach.
    pub(crate) fn loc_route_rule(
        &self,
        x: i32,
        z: i32,
        id: i32,
        catalog: Option<&Catalog>,
    ) -> Option<Footprint> {
        let (shape, angle) = (0..4)
            .map(|layer| self.loc_value(layer, x, z))
            .find(|&value| value != 0 && (value >> 7) as i32 == id)
            .map_or((10, 0), |value| {
                (((value >> 2) & 31) as i32, (value & 3) as i32)
            });
        let id = usize::try_from(id).ok()?;
        if let Some(def) = catalog.and_then(|cat| cat.locations.get(id)) {
            Some(loc_footprint(
                shape,
                angle,
                def.width,
                def.length,
                def.forceapproach,
            ))
        } else {
            let &[w, h, _, _, _] = self.shared.defs.get(id)?;
            Some(loc_footprint(shape, angle, i32::from(w), i32::from(h), 0))
        }
    }
    fn collect_npcs(
        &self,
        catalog: &Catalog,
        character: &Character,
        mut retained: HashMap<u16, Value>,
        reach: Option<&Reach>,
    ) -> Vec<Value> {
        let mut result = Vec::with_capacity(self.npc_order.len());
        let (px, pz) = (self.local_x * 128 + 64, self.local_z * 128 + 64);
        for slot in &self.npc_order {
            if let Some(row) = retained.remove(slot) {
                result.push(row);
                continue;
            }
            let Some(entity) = self.npcs.get(slot) else {
                continue;
            };
            let Some((visible_id, def)) = catalog.visible_npc(character, entity.kind) else {
                continue;
            };
            let (sx, sz) = (entity.x - self.base_x, entity.z - self.base_z);
            let (fx, fz) = (sx * 128 + def.size * 64, sz * 128 + def.size * 64);
            if !(0..=SIZE * 128).contains(&fx) || !(0..=SIZE * 128).contains(&fz) {
                continue;
            }
            let (op, op_index) = options(catalog, &def.actions);
            let target = entity.target();
            let recently_hit = entity.combat_until > self.client_cycle;
            let known = recently_hit && entity.hit[3] > 0;
            let hp = known.then_some(entity.hit[2]);
            let max_hp = known.then_some(entity.hit[3]);
            let percent = hp
                .zip(max_hp)
                .map(|(h, max)| ((f64::from(h) / f64::from(max)) * 100.).round() as u32);
            let mut npc = json!({"kind":"npc","id":visible_id,"index":slot,
                "name":text_or_unknown(catalog.text(def.name)),"combatLevel":def.level,
                "x":self.base_x+(fx>>7),"z":self.base_z+(fz>>7),"tileX":entity.x,"tileZ":entity.z,
                "size":def.size,"distance":(fx-px).abs().max((fz-pz).abs())>>7,
                "hp":hp,"maxHp":max_hp,"healthPercent":percent,"targetIndex":target,"inCombat":target!=-1||recently_hit,
                "lastCombatTick":character.npc_combat_tick(*slot),"animId":entity.anim(),"spotanimId":entity.spotanim(),
                "optionsWithIndex":op_index,"options":op});
            if let Some(probe) = reach {
                let size = def.size.max(1);
                npc["reachable"] = json!(probe.can_reach(sx, sz, (0, 0, size, size, 0)));
            }
            result.push(npc);
        }
        sort_by_distance(&mut result);
        result
    }

    fn collect_players(
        &self,
        catalog: &Catalog,
        keys: &[EntityKey],
        previous: Option<&mut Value>,
        refs: &mut RowSources,
    ) -> Vec<Value> {
        let reach = self.reach();
        let (px, pz) = (self.base_x + self.local_x, self.base_z + self.local_z);
        let mut result = Vec::with_capacity(keys.len());
        let mut prior = HashMap::new();
        if let Some(Value::Array(rows)) = previous.and_then(|p| p.get_mut("nearbyPlayers")) {
            // Use the preceding *sorted* wire positions, never server slot order.
            for (i, row) in rows.iter_mut().enumerate() {
                if let Some(slot) = row["index"].as_u64().and_then(|v| u16::try_from(v).ok()) {
                    prior.insert(slot, (i, row));
                }
            }
        }
        let old_keys: HashMap<_, _> = self
            .nearby_cache
            .player_keys
            .iter()
            .map(|k| (k.slot, k))
            .collect();
        for key in keys {
            let slot = key.slot;
            if let (Some((i, row)), Some(old)) = (prior.remove(&slot), old_keys.get(&slot)) {
                if old.appearance == key.appearance {
                    let edits = key.player_changes(old, self, reach.as_ref());
                    if edits.is_empty() {
                        refs.players.insert(slot, i);
                    } else {
                        for (&name, value) in &edits {
                            row[name] = value.clone();
                        }
                        refs.player_edits.insert(slot, (i, edits));
                    }
                    result.push(row.take());
                    continue;
                }
            }
            let Some(player) = self.players.get(&slot) else {
                continue;
            };
            let Some((name, level)) = appearance_identity(&player.appearance) else {
                continue;
            };
            if name.is_empty() {
                continue;
            }
            let in_combat = player.combat_until > self.client_cycle;
            let target = if in_combat { player.target() } else { -1 };
            let (kind, id) = combat_target(target);
            let weapon = worn_weapon(&player.appearance);
            let weapon_name = weapon.map_or("Unarmed", |id| {
                catalog
                    .items
                    .get(id as usize)
                    .map_or("Unknown", |item| text_or_unknown(catalog.text(item.name)))
            });
            let health_known = in_combat && player.hit[3] > 0;
            let mut item = json!({"kind":"player","index":slot,"name":name,"combatLevel":level,
                "x":player.x,"z":player.z,"distance":(player.x-px).abs().max((player.z-pz).abs()),
                "combatTargetType":kind,"combatTargetIndex":id,"inCombat":in_combat,
                "animId":player.anim(),"spotanimId":player.spotanim(),"weaponId":weapon,"weaponName":weapon_name,
                "headicons":player.appearance.get(1).copied().unwrap_or(0),"hp":health_known.then_some(player.hit[2]),
                "maxHp":health_known.then_some(player.hit[3])});
            if let Some(probe) = &reach {
                item["reachable"] = json!(probe.can_reach(
                    player.x - self.base_x,
                    player.z - self.base_z,
                    (0, 0, 1, 1, 0)
                ));
            }
            result.push(item);
        }
        sort_by_distance(&mut result);
        result
    }

    fn collect_locs(
        &self,
        character: &Character,
        catalog: &Catalog,
        radius: i32,
        reach: Option<&Reach>,
    ) -> Vec<Value> {
        let mut result = Vec::new();
        if !self.built || radius < 0 {
            return result;
        }
        for x in self.local_x.saturating_sub(radius).max(0)
            ..=self.local_x.saturating_add(radius).min(SIZE - 1)
        {
            for z in self.local_z.saturating_sub(radius).max(0)
                ..=self.local_z.saturating_add(radius).min(SIZE - 1)
            {
                let (wx, wz) = (self.base_x + x, self.base_z + z);
                let distance = (self.local_x - x).abs().max((self.local_z - z).abs());
                let tiles = [
                    self.loc_value(0, wx, wz),
                    self.loc_value(1, wx, wz),
                    self.loc_value(2, wx, wz),
                    self.loc_value(3, wx, wz),
                ];
                for layer in [2, 0, 1, 3] {
                    let value = tiles[layer];
                    if value == 0 {
                        continue;
                    }
                    let id = (value >> 7) as usize;
                    let Some(def) = catalog.locations.get(id) else {
                        continue;
                    };
                    // Keep the map id and collision geometry for routing and clicks.
                    let visible = if def.multiloc.is_empty() {
                        def
                    } else {
                        let Some(form) = catalog
                            .variant(character, def.multivarbit, def.multivarp, &def.multiloc)
                            .and_then(|index| catalog.locations.get(index))
                        else {
                            continue;
                        };
                        form
                    };
                    let name = catalog.text(visible.name);
                    if name.is_empty() {
                        continue;
                    }
                    let name = if layer == 2 {
                        rock_name(id).unwrap_or(name)
                    } else {
                        name
                    };
                    let (op, op_index) = options(catalog, &visible.actions);
                    let mut loc = json!({"id":id,"name":name,"x":wx,"z":wz,"level":self.level,"distance":distance,
                        "optionsWithIndex":op_index,"options":op});
                    if let Some(probe) = reach {
                        // If the same ID occupies two layers, locSceneInfo
                        // always takes the first in wall/decor/ground/gdecor order.
                        let info = tiles
                            .iter()
                            .copied()
                            .find(|v| *v != 0 && (*v >> 7) as usize == id)
                            .unwrap_or(value);
                        let rule = loc_footprint(
                            ((info >> 2) & 31) as i32,
                            (info & 3) as i32,
                            def.width,
                            def.length,
                            def.forceapproach,
                        );
                        loc["reachable"] = json!(probe.can_reach(x, z, rule));
                    }
                    result.push(loc);
                }
            }
        }
        sort_by_distance(&mut result);
        result
    }

    fn collect_ground(&self, catalog: &Catalog, radius: i32, reach: Option<&Reach>) -> Vec<Value> {
        let mut result = Vec::new();
        if !self.built {
            return result;
        }
        let (px, pz) = (self.base_x + self.local_x, self.base_z + self.local_z);
        // A BTreeMap of (level,x,z) iterates stacks in the collector's X-then-Z order.
        for (&(level, x, z), stack) in &self.ground {
            let distance = (px - x).abs().max((pz - z).abs());
            if level != self.level || distance > radius {
                continue;
            }
            let reachable = reach
                .map(|probe| probe.can_reach(x - self.base_x, z - self.base_z, (0, 0, 0, 0, 0)));
            for &(id, count) in stack {
                let name = catalog
                    .items
                    .get(usize::from(id))
                    .map_or("Unknown", |d| text_or_unknown(catalog.text(d.name)));
                let mut item = json!({"id":id,"name":name,"count":count.max(1),"x":x,"z":z,"distance":distance});
                if let Some(reachable) = reachable {
                    item["reachable"] = json!(reachable);
                }
                result.push(item);
            }
        }
        sort_by_distance(&mut result);
        result
    }

    fn refresh_for_scan(&mut self) {
        self.flush_collision();
        if !self.built || !inside(self.local_x, self.local_z) {
            self.nearby_cache.invalidate();
            return;
        }
        let origin = (
            self.base_x,
            self.base_z,
            self.level,
            self.local_x,
            self.local_z,
        );
        if self.nearby_cache.origin != Some(origin) {
            let n = (SIZE * SIZE) as usize;
            let offset = cell(self.level, 0, 0);
            let flags = &self.collision[offset..offset + n];
            let position = (self.local_x, self.local_z);
            let reuse = self
                .nearby_cache
                .origin
                .is_some_and(|(bx, bz, level, x, z)| {
                    (bx, bz, level) == (self.base_x, self.base_z, self.level)
                        && can_reuse(flags, &self.nearby_cache.visited, (x, z), position)
                });
            if !reuse {
                self.shared.reachability.refresh(
                    &mut self.nearby_cache,
                    (self.base_x, self.base_z, self.level),
                    flags,
                    position,
                );
            }
            self.nearby_cache.published = false;
            self.nearby_cache.locations = None;
            self.nearby_cache.origin = Some(origin);
        }
    }

    fn reach(&self) -> Option<Reach<'_>> {
        self.nearby_cache.origin?;
        let n = (SIZE * SIZE) as usize;
        let offset = cell(self.level, 0, 0);
        Some(Reach {
            flags: &self.collision[offset..offset + n],
            visited: &self.nearby_cache.visited,
        })
    }

    fn refresh_locations(&mut self, character: &Character, catalog: &Catalog, radius: i32) {
        let vars = (character.ui.instance, character.varp_revision);
        if self.nearby_cache.location_vars != vars {
            self.nearby_cache.locations_changed();
            self.nearby_cache.location_vars = vars;
        }
        if self
            .nearby_cache
            .locations
            .as_ref()
            .is_some_and(|(r, _)| *r == radius)
        {
            return;
        }
        let rows = self.collect_locs(character, catalog, radius, self.reach().as_ref());
        self.nearby_cache.locations = Some((radius, rows));
        // Scans can change the radius between ticks, even without player movement.
        self.nearby_cache.locations_dirty = true;
    }

    pub(crate) fn nearby(
        &mut self,
        catalog: &Catalog,
        mut previous: Option<&mut Value>,
        character: &Character,
        clock: &mut crate::runtime::ProjectionClock,
    ) -> Value {
        use crate::runtime::Stage;
        self.refresh_for_scan();
        clock.finish(Stage::Collision);
        self.refresh_locations(character, catalog, DEFAULT_RADIUS);
        clock.finish(Stage::Locations);
        self.nearby_cache.refs.chat_keep = character.chat_keep();
        self.nearby_cache.refs.npcs.clear();
        self.nearby_cache.refs.players.clear();
        self.nearby_cache.refs.player_edits.clear();
        let reuse = previous.is_some() && self.nearby_cache.published;
        self.nearby_cache.published = true;
        let mut keys = std::mem::take(&mut self.nearby_cache.scratch_keys);
        keys.extend(self.npc_order.iter().filter_map(|slot| {
            self.npcs.get(slot).and_then(|e| {
                let (id, _) = catalog.visible_npc(character, e.kind)?;
                let mut key = EntityKey::new(*slot, e, self.client_cycle, Some(character));
                key.kind = id as i32;
                Some(key)
            })
        }));
        let mut out = Value::Object(Default::default());
        if !reuse || keys != self.nearby_cache.npc_keys {
            let retained = if reuse {
                reusable_rows(
                    previous.as_deref_mut(),
                    "nearbyNpcs",
                    &self.nearby_cache.npc_keys,
                    &keys,
                    &mut self.nearby_cache.refs.npcs,
                )
            } else {
                HashMap::new()
            };
            out["nearbyNpcs"] = Value::Array(self.collect_npcs(
                catalog,
                character,
                retained,
                self.reach().as_ref(),
            ));
            std::mem::swap(&mut self.nearby_cache.npc_keys, &mut keys);
        }
        keys.clear();
        keys.extend(self.player_order.iter().filter_map(|slot| {
            self.players
                .get(slot)
                .map(|e| EntityKey::new(*slot, e, self.client_cycle, None))
        }));
        if !reuse || keys != self.nearby_cache.player_keys {
            let mut refs = std::mem::take(&mut self.nearby_cache.refs);
            out["nearbyPlayers"] = Value::Array(self.collect_players(
                catalog,
                &keys,
                previous.filter(|_| reuse),
                &mut refs,
            ));
            self.nearby_cache.refs = refs;
            std::mem::swap(&mut self.nearby_cache.player_keys, &mut keys);
        }
        keys.clear();
        self.nearby_cache.scratch_keys = keys;
        clock.finish(Stage::Entities);
        if !reuse || self.nearby_cache.ground_dirty {
            out["groundItems"] =
                Value::Array(self.collect_ground(catalog, DEFAULT_RADIUS, self.reach().as_ref()));
            self.nearby_cache.ground_dirty = false;
        }
        if !reuse || self.nearby_cache.locations_dirty {
            self.nearby_cache.locations_dirty = false;
            let locations = &self.nearby_cache.locations.as_ref().unwrap().1;
            out["nearbyLocs"] = Value::Array(locations.clone());
        }
        out
    }
    pub(crate) fn scan_locs(
        &mut self,
        character: &Character,
        catalog: &Catalog,
        radius: i32,
    ) -> Value {
        self.refresh_for_scan();
        self.refresh_locations(character, catalog, radius);
        Value::Array(self.nearby_cache.locations.as_ref().unwrap().1.clone())
    }
    pub(crate) fn scan_ground(&mut self, catalog: &Catalog, radius: i32) -> Value {
        self.refresh_for_scan();
        Value::Array(self.collect_ground(catalog, radius, self.reach().as_ref()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::world::SharedWorld;

    #[test]
    fn accounts_share_only_compatible_flood_fills() {
        let mut flags = vec![0; (SIZE * SIZE) as usize];
        let (mut a, mut b) = (ScanCache::default(), ScanCache::default());
        let shared = SharedReachability::default();
        let plane = (100, 200, 0);
        shared.refresh(&mut a, plane, &flags, (44, 44));
        shared.refresh(&mut b, plane, &flags, (45, 44));
        assert!(Arc::ptr_eq(&a.visited, &b.visited));
        flags[index(46, 44)] = COLLISION;
        shared.refresh(&mut b, plane, &flags, (44, 44));
        assert!(!Arc::ptr_eq(&a.visited, &b.visited));
        assert!(a.visited[index(46, 44)]);
        assert!(!b.visited[index(46, 44)]);
        flags[index(46, 44)] = 0;
        shared.refresh(&mut b, (100, 200, 1), &flags, (44, 44));
        assert!(!Arc::ptr_eq(&a.visited, &b.visited));
        for i in 1..20 {
            shared.refresh(&mut b, (i, 200, 0), &flags, (44, 44));
        }
        assert_eq!(shared.0.lock().unwrap().len(), 16);
    }

    #[test]
    fn reuse_requires_a_return_path_and_the_old_search_to_include_the_new_tile() {
        let mut flags = vec![0; (SIZE * SIZE) as usize];
        let mut scan = ScanCache::default();
        scan.fill(&flags, (40, 40));
        assert!(can_reuse(&flags, &scan.visited, (40, 40), (42, 41)));
        assert!(!can_reuse(&flags, &scan.visited, (40, 40), (44, 40)));
        flags[index(40, 40)] = COLLISION;
        scan.fill(&flags, (40, 40));
        assert!(scan.visited[index(41, 40)]);
        assert!(!can_reuse(&flags, &scan.visited, (40, 40), (41, 40)));
        flags[index(41, 40)] = COLLISION;
        scan.fill(&flags, (40, 40));
        assert!(!can_reuse(&flags, &scan.visited, (40, 40), (41, 40)));
    }

    #[test]
    fn move_only_unchanged_rows_by_slot_even_when_sorted_order_changes() {
        let entity = super::super::Entity::default();
        let k = |slot| EntityKey::new(slot, &entity, 1, None);
        let mut changed = k(1);
        changed.x += 1;
        let mut prior = json!({"nearbyNpcs":[{"index":3},{"index":2},{"index":1}]});
        let mut positions = HashMap::new();
        let mut rows = reusable_rows(
            Some(&mut prior),
            "nearbyNpcs",
            &[k(1), k(2), k(3)],
            &[k(2), changed, k(4)],
            &mut positions,
        );
        assert_eq!(positions.get(&2), Some(&1));
        assert!(!positions.contains_key(&1));
        assert_eq!(rows.remove(&2), Some(json!({"index":2})));
        assert!(rows.get(&1).is_none());
        assert!(rows.get(&4).is_none());
        // A previously visible slot may now be absent or filtered out.
        assert!(prior["nearbyNpcs"][1].is_null());
        assert_eq!(prior["nearbyNpcs"][2]["index"], 1);
        let mut prior = json!({"nearbyPlayers":[{"index":1}]});
        assert!(reusable_rows(
            Some(&mut prior),
            "nearbyPlayers",
            &[k(1)],
            &[],
            &mut HashMap::new()
        )
        .is_empty());
    }

    #[test]
    fn entity_inputs_track_expiration_appearance_and_animation() {
        let mut e = super::super::Entity::default();
        e.combat_until = 10;
        let key = EntityKey::new(42, &e, 9, None);
        assert!(key != EntityKey::new(42, &e, 10, None));
        assert!(key != EntityKey::new(43, &e, 9, None));
        e.appearance = Arc::from([7]);
        assert!(key != EntityKey::new(42, &e, 9, None));
        e.appearance = Arc::default();
        e.animation = Some((33, 0));
        assert!(key != EntityKey::new(42, &e, 9, None));
    }

    #[test]
    fn scans_refresh_when_the_route_or_collision_changes() {
        let world = Arc::new(SharedWorld {
            reachability: Default::default(),
            layers: Default::default(),
            defs: vec![[1, 1, 0, 0, 0], [1, 1, 1, 1, 0]],
        });
        let mut scene = Scene::new(world, Arc::default());
        scene.packet(219, &[1, 146, 1, 146], -1).unwrap();
        scene.packet(155, &[48, 48], -1).unwrap();
        scene.local_x = 48;
        scene.local_z = 48;
        let reachable = |s: &Scene| s.reach().unwrap().can_reach(48, 49, (0, 0, 0, 0, 0));
        scene.refresh_for_scan();
        assert!(reachable(&scene));
        scene.nearby_cache.locations = Some((6, Vec::new()));

        // Ground stack updates don't alter movement or nearby static locations.
        scene.packet(60, &[1, 0, 23, 0, 2], -1).unwrap();
        scene.refresh_for_scan();
        assert_eq!(scene.nearby_cache.locations.as_ref().unwrap().0, 6);

        scene.packet(90, &[1, 10 << 2, 0, 1], -1).unwrap();
        scene.refresh_for_scan();
        assert!(!reachable(&scene));
        assert!(scene.nearby_cache.locations.is_none());
        scene.packet(144, &[48, 48], -1).unwrap();
        scene.refresh_for_scan();
        assert!(reachable(&scene));

        for refresh in [0, 1, 2] {
            scene.nearby_cache.locations = Some((6, Vec::new()));
            match refresh {
                0 => scene.local_x += 1,
                1 => scene.level += 1,
                _ => {
                    scene.packet(219, &[1, 147, 1, 146], -1).unwrap();
                }
            }
            scene.refresh_for_scan();
            assert!(scene.nearby_cache.locations.is_none());
        }
    }

    #[test]
    fn arrival_predicates_match_the_stock_collision_map() {
        // Fingerprint over CollisionMap.testWall, testWDecor and testLoc for
        // every shape and orientation, varied approach bits and tile flags.
        let mut flags = vec![0; (SIZE * SIZE) as usize];
        let mut hash = 0x811c9dc5u32;
        let mut count = 0;
        for raw in -2..=22 {
            for angle in 0..4 {
                for force in [0, 3, 8, 15] {
                    let (shape, a, w, h, block) = match raw {
                        -2 => (0, 0, 0, 0, 0),
                        -1 => (0, 0, 2, 2, 0),
                        _ => loc_footprint(raw, angle, 2, 3, force),
                    };
                    for x in 49..=53 {
                        for z in 49..=53 {
                            for mask in [0, 255, 0x280100, 128, 32, 8, 2, 0xffffff] {
                                flags[index(x, z)] = mask;
                                let v = u32::from(arrived(
                                    &flags,
                                    (x, z),
                                    (50, 50),
                                    shape,
                                    a,
                                    w,
                                    h,
                                    block,
                                ));
                                count += v;
                                hash = (hash ^ v).wrapping_mul(0x01000193);
                            }
                        }
                    }
                }
            }
        }
        assert_eq!((count, hash), (9_064, 0xb58ea2d5));
    }
}

#[cfg(test)]
#[path = "collision_parity.rs"]
mod collision_parity;
