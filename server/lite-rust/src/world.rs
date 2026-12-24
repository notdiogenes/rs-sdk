// RS289 build-area collision and per-account entity and zone updates.
// Static loc/terrain data is the stock Lite client's LOC1 version 2 cache.
use crate::catalog::{AnimationCatalog, Sequence};
use std::{
    collections::{BTreeMap, BTreeSet},
    fs,
    path::Path,
    sync::Arc,
};

#[path = "collision_updates.rs"]
mod collision_updates;
use collision_updates::{add_mask, Overlaps};
#[path = "nearby.rs"]
pub(crate) mod nearby;
#[path = "route_actions.rs"]
mod route_actions;

const SIZE: i32 = 104;
const CELLS: usize = (4 * SIZE * SIZE) as usize;
const GROUND: u32 = 0x200000;
type Result<T> = std::result::Result<T, String>;
type Position = (i32, i32, i32);
type OverlayKey = (usize, i32, i32, i32);

#[derive(Default)]
struct Layer {
    keys: Vec<u32>,
    values: Vec<u32>,
}
#[cfg_attr(test, derive(Default))]
pub struct SharedWorld {
    reachability: nearby::SharedReachability,
    layers: [Layer; 5],
    defs: Vec<[u8; 5]>,
}

impl SharedWorld {
    pub fn load(dir: &Path) -> Result<Self> {
        let files = fs::read_dir(dir).map_err(|e| e.to_string())?;
        let mut paths: Vec<_> = files
            .filter_map(|p| p.ok().map(|p| p.path()))
            .filter(|p| {
                let name = p.file_name().unwrap_or_default().to_string_lossy();
                name.starts_with("locindex-") && name.ends_with(".bin")
            })
            .collect();
        if paths.len() != 1 {
            return Err(format!(
                "expected one locindex-*.bin in {}, found {}",
                dir.display(),
                paths.len()
            ));
        }
        let bytes = fs::read(paths.pop().unwrap()).map_err(|e| e.to_string())?;
        let mut words = bytes
            .chunks_exact(4)
            .map(|c| u32::from_le_bytes(c.try_into().unwrap()));
        if bytes.len() % 4 != 0 || words.next() != Some(0x4c4f4331) || words.next() != Some(2) {
            return Err("invalid LOC1 index".into());
        }
        let mut layers: [Layer; 5] = Default::default();
        for layer in &mut layers {
            let n = words.next().ok_or("truncated LOC1 header")? as usize;
            if n > words.len() / 2 {
                return Err("truncated LOC1 layer".into());
            }
            layer.keys = words.by_ref().take(n).collect();
            layer.values = words.by_ref().take(n).collect();
            if !layer.keys.is_sorted() {
                return Err("unsorted LOC1 layer".into());
            }
        }
        if words.next().is_some() {
            return Err("trailing LOC1 sections".into());
        }
        let defs = fs::read(dir.join("locdefs.bin")).map_err(|e| format!("locdefs.bin: {e}"))?;
        if defs.is_empty() || defs.len() % 5 != 0 {
            return Err("invalid locdefs.bin".into());
        }
        Ok(Self {
            reachability: Default::default(),
            layers,
            defs: defs
                .chunks_exact(5)
                .map(|s| s.try_into().unwrap())
                .collect(),
        })
    }
    fn at(&self, layer: usize, level: i32, x: i32, z: i32) -> u32 {
        let key = ((level as u32 & 3) << 28) | ((x as u32 & 0x3fff) << 14) | (z as u32 & 0x3fff);
        let l = &self.layers[layer];
        l.keys.binary_search(&key).map(|i| l.values[i]).unwrap_or(0)
    }
}

#[derive(Clone)]
pub struct Entity {
    pub x: i32,
    pub z: i32,
    pub kind: i32,
    pub(crate) appearance: Arc<[u8]>,
    pub(crate) animation: Option<(u16, u8)>,
    pub(crate) face_entity: u16,
    face_square: (u16, u16),
    overhead: Vec<u8>,
    packed_chat: Vec<u8>,
    pub(crate) hit: [u8; 4],
    pub(crate) spot: [u8; 6],
    exact: [u8; 9],
    primary_clock: FrameClock,
    spot_clock: FrameClock,
    spot_start: u32,
    pub(crate) combat_until: u32,
    pub(crate) hit_slots: [(u32, u8); 4],
}
impl Default for Entity {
    fn default() -> Self {
        Self {
            x: 0,
            z: 0,
            kind: -1,
            appearance: Arc::default(),
            animation: None,
            face_entity: u16::MAX,
            face_square: (0, 0),
            overhead: Vec::new(),
            packed_chat: Vec::new(),
            hit: [0; 4],
            spot: [255, 255, 0, 0, 0, 0],
            exact: [0; 9],
            primary_clock: Default::default(),
            spot_clock: Default::default(),
            spot_start: 0,
            combat_until: 0,
            hit_slots: [(0, 0); 4],
        }
    }
}
const LOCAL_PLAYER: u16 = 2047;
pub struct Scene {
    shared: Arc<SharedWorld>,
    animations: Arc<AnimationCatalog>,
    previous_tick: Option<std::time::Instant>,
    tick_interval_ms: f64,
    pub base_x: i32,
    pub base_z: i32,
    pub level: i32,
    pub local_x: i32,
    pub local_z: i32,
    zone_x: i32,
    zone_z: i32,
    pub ground: BTreeMap<Position, Vec<(u16, u16)>>,
    overlay: BTreeMap<OverlayKey, u32>,
    collision: Vec<u32>,
    nearby_cache: nearby::ScanCache,
    // First effective value before the next collision read, keyed by world anchor.
    pending_locs: BTreeMap<OverlayKey, u32>,
    overlaps: Overlaps,
    built: bool,
    pub npcs: BTreeMap<u16, Entity>,
    pub players: BTreeMap<u16, Entity>,
    player_appearances: BTreeMap<u16, Arc<[u8]>>,
    updates: Vec<u16>,
    // The same slot number can be present in both tables.
    animated: BTreeSet<(bool, u16)>,
    pub(crate) npc_order: Vec<u16>,
    pub(crate) player_order: Vec<u16>,
    pub(crate) local_entity: Entity,
    pub(crate) pending_chat: Vec<(u8, String, String, bool)>,
    pub(crate) client_cycle: u32,
    pub has_local_player: bool,
    pub(crate) publication: crate::sdk_state::Publication,
}
fn cell(level: i32, x: i32, z: i32) -> usize {
    ((level * SIZE + x) * SIZE + z) as usize
}
fn inside(x: i32, z: i32) -> bool {
    (0..SIZE).contains(&x) && (0..SIZE).contains(&z)
}
const DIRS: [(i32, i32); 8] = [
    (-1, 1),
    (0, 1),
    (1, 1),
    (-1, 0),
    (1, 0),
    (-1, -1),
    (0, -1),
    (1, -1),
];
fn step(e: &mut Entity, dir: u32) {
    let (dx, dz) = DIRS[dir as usize];
    e.x += dx;
    e.z += dz;
}
fn layer(shape: u8) -> usize {
    match shape {
        0..=3 => 0,
        4..=8 => 1,
        22 => 3,
        _ => 2,
    }
}

impl Scene {
    pub fn advance_cycle(&mut self) {
        self.client_cycle = self.client_cycle.saturating_add(1);
        let speed = (420.0 / self.tick_interval_ms).ceil().max(1.0) as i32;
        self.local_entity
            .age(&self.animations, self.client_cycle, speed);
        self.animated.retain(|&(npc, slot)| {
            let table = if npc {
                &mut self.npcs
            } else {
                &mut self.players
            };
            let Some(entity) = table.get_mut(&slot) else {
                return false;
            };
            entity.age(&self.animations, self.client_cycle, speed);
            entity.needs_age()
        });
    }

    pub fn new(shared: Arc<SharedWorld>, animations: Arc<AnimationCatalog>) -> Self {
        Self {
            shared,
            animations,
            previous_tick: None,
            tick_interval_ms: 420.0,
            base_x: 0,
            base_z: 0,
            level: 0,
            local_x: 0,
            local_z: 0,
            zone_x: 0,
            zone_z: 0,
            ground: Default::default(),
            overlay: Default::default(),
            collision: Vec::new(),
            nearby_cache: Default::default(),
            pending_locs: BTreeMap::new(),
            overlaps: BTreeMap::new(),
            built: false,
            npcs: Default::default(),
            players: Default::default(),
            player_appearances: Default::default(),
            updates: Vec::new(),
            animated: BTreeSet::new(),
            npc_order: Vec::new(),
            player_order: Vec::new(),
            local_entity: Entity::default(),
            pending_chat: Vec::new(),
            client_cycle: 0,
            has_local_player: true,
            publication: Default::default(),
        }
    }
    fn rebuild(&mut self, cx: i32, cz: i32) {
        let (bx, bz) = ((cx - 6) * 8, (cz - 6) * 8);
        if (bx, bz) == (self.base_x, self.base_z) && self.built {
            return;
        }
        self.local_x -= bx - self.base_x;
        self.local_z -= bz - self.base_z;
        self.base_x = bx;
        self.base_z = bz;
        self.ground.retain(|&(_, x, z), _| inside(x - bx, z - bz));
        self.overlay
            .retain(|&(_, _, x, z), _| inside(x - bx, z - bz));
        self.built = true;
        self.build_collision();
    }
    fn build_collision(&mut self) {
        self.collision.resize(CELLS, 0);
        self.collision.fill(0);
        self.overlaps.clear();
        self.pending_locs.clear();
        for level in 0..4 {
            for x in 0..SIZE {
                self.collision[cell(level, x, 0)] = 0xffffff;
                self.collision[cell(level, x, SIZE - 1)] = 0xffffff;
                self.collision[cell(level, 0, x)] = 0xffffff;
                self.collision[cell(level, SIZE - 1, x)] = 0xffffff;
            }
        }
        for x in 0..SIZE {
            for z in 0..SIZE {
                let (wx, wz) = (self.base_x + x, self.base_z + z);
                let bridge = (self.shared.at(4, 1, wx, wz) & 2 != 0) as i32;
                for level in bridge..4 {
                    let out = level - bridge;
                    if self.shared.at(4, level, wx, wz) & 1 != 0 {
                        add_mask(
                            &mut self.collision,
                            &mut self.overlaps,
                            cell(out, x, z),
                            GROUND,
                        );
                    }
                    if x == 0 || z == 0 || x == SIZE - 1 || z == SIZE - 1 {
                        continue;
                    }
                    for l in 0..4 {
                        let v = self
                            .overlay
                            .get(&(l, level, wx, wz))
                            .copied()
                            .unwrap_or_else(|| self.shared.at(l, level, wx, wz));
                        if v == 0 {
                            continue;
                        }
                        if let Some(&d) = self.shared.defs.get((v >> 7) as usize) {
                            loc_masks(out, x, z, (v >> 2) & 31, v & 3, d, |i, mask| {
                                add_mask(&mut self.collision, &mut self.overlaps, i, mask)
                            });
                        }
                    }
                }
            }
        }
        self.nearby_cache.invalidate();
    }
    pub fn walk_to_world(&mut self, x: i32, z: i32, running: bool) -> Option<Vec<u8>> {
        if !self.built {
            return None;
        }
        self.flush_collision();
        let offset = cell(self.level, 0, 0);
        crate::movement::gameclick(
            &self.collision[offset..offset + (SIZE * SIZE) as usize],
            (self.local_x, self.local_z),
            (x - self.base_x, z - self.base_z),
            (self.base_x, self.base_z),
            running,
        )
    }
    #[cfg(test)]
    fn collision_hash(&mut self) -> u32 {
        self.flush_collision();
        let mut h = 0x811c9dc5u32;
        for v in &self.collision {
            for b in v.to_le_bytes() {
                h = (h ^ u32::from(b)).wrapping_mul(0x01000193);
            }
        }
        h
    }
    pub fn packet(&mut self, op: u8, body: &[u8], self_slot: i32) -> Result<bool> {
        let mut b = Bytes(body);
        match op {
            201 => {
                self.local_entity.animation = None;
                for e in self.players.values_mut().chain(self.npcs.values_mut()) {
                    e.animation = None;
                }
            }
            219 => {
                let x = b.u16()?;
                let z = b.u16()?;
                self.rebuild(x as i32, z as i32);
            }
            188 | 65 => {
                self.entities(op == 65, body)?;
                if op == 188 {
                    let now = std::time::Instant::now();
                    if let Some(previous) = self.previous_tick.replace(now) {
                        let ms = now.duration_since(previous).as_secs_f64() * 1000.0;
                        self.tick_interval_ms = self.tick_interval_ms * 0.8 + ms * 0.2;
                    }
                }
                return Ok(true);
            }
            155 | 144 | 112 => {
                self.zone_x = b.u8()? as i32;
                self.zone_z = b.u8()? as i32;
                let (zx, zz) = (self.base_x + self.zone_x, self.base_z + self.zone_z);
                if op == 144 {
                    self.nearby_cache.ground_changed();
                    self.ground.retain(|&(l, x, z), _| {
                        l != self.level || !(zx..zx + 8).contains(&x) || !(zz..zz + 8).contains(&z)
                    });
                    self.overlay.retain(|&key, value| {
                        let (_, l, x, z) = key;
                        if l == self.level && (zx..zx + 8).contains(&x) && (zz..zz + 8).contains(&z)
                        {
                            self.pending_locs.entry(key).or_insert(*value);
                            return false;
                        }
                        true
                    });
                } else if op == 112 {
                    while !b.0.is_empty() {
                        let next = b.u8()?;
                        self.zone(next, &mut b, self_slot)?;
                    }
                }
            }
            90 | 194 | 60 | 71 | 117 | 176 | 106 | 233 | 87 | 83 => {
                self.zone(op, &mut b, self_slot)?
            }
            _ => return Ok(false),
        }
        if !b.0.is_empty() {
            return Err(format!(
                "trailing bytes in world packet {op}: {}",
                b.0.len()
            ));
        }
        Ok(true)
    }
    fn zone(&mut self, op: u8, b: &mut Bytes, self_slot: i32) -> Result<()> {
        let pos = b.u8()?;
        let x = self.zone_x + ((pos >> 4) & 7) as i32;
        let z = self.zone_z + (pos & 7) as i32;
        if matches!(op, 60 | 176 | 117 | 71) {
            self.nearby_cache.ground_changed();
        }
        let k = (self.level, self.base_x + x, self.base_z + z);
        let in_area = inside(x, z);
        match op {
            90 | 194 => {
                let info = b.u8()?;
                let sh = info >> 2;
                let value = if op == 90 {
                    (u32::from(b.u16()?) << 7) | u32::from(info)
                } else {
                    0
                };
                if in_area {
                    let key = (layer(sh), k.0, k.1, k.2);
                    // Replayed updates with the same location do not change collision.
                    let old = self
                        .overlay
                        .insert(key, value)
                        .unwrap_or_else(|| self.shared.at(key.0, k.0, k.1, k.2));
                    if old != value {
                        self.pending_locs.entry(key).or_insert(old);
                    }
                }
            }
            60 | 176 => {
                let id = b.u16()?;
                let n = b.u16()?;
                let visible = op == 60 || i32::from(b.u16()?) != self_slot;
                if in_area && visible {
                    self.ground.entry(k).or_default().push((id, n));
                }
            }
            71 => {
                let id = b.u16()? & 0x7fff;
                if let Some(items) = self.ground.get_mut(&k) {
                    if let Some(i) = items.iter().position(|v| v.0 == id) {
                        items.remove(i);
                    }
                    if items.is_empty() {
                        self.ground.remove(&k);
                    }
                }
            }
            117 => {
                let id = b.u16()? & 0x7fff;
                let old = b.u16()?;
                let n = b.u16()?;
                if let Some(item) = self
                    .ground
                    .get_mut(&k)
                    .and_then(|v| v.iter_mut().find(|v| **v == (id, old)))
                {
                    item.1 = n;
                }
            }
            106 => b.skip(3)?,
            233 => b.skip(5)?,
            87 => b.skip(14)?,
            83 => b.skip(13)?,
            _ => return Err(format!("unsupported zone opcode {op}")),
        }
        Ok(())
    }
    fn entities(&mut self, npc: bool, buf: &[u8]) -> Result<()> {
        let mut bits = Bits {
            bytes: buf,
            offset: 0,
        };
        let updates = &mut self.updates;
        updates.clear();
        if !npc && bits.read(1)? == 1 {
            let change = bits.read(2)?;
            if change > 0 {
                self.local_entity.moved(&self.animations);
            }
            match change {
                0 => {}
                op @ (1 | 2) => {
                    for _ in 0..op {
                        let (dx, dz) = DIRS[bits.read(3)? as usize];
                        self.local_x += dx;
                        self.local_z += dz;
                    }
                }
                3 => {
                    self.level = bits.read(2)? as i32;
                    self.local_x = bits.read(7)? as i32;
                    self.local_z = bits.read(7)? as i32;
                    bits.read(1)?;
                }
                _ => unreachable!(),
            }
            if change == 0 || bits.read(1)? != 0 {
                updates.push(LOCAL_PLAYER);
            }
        }
        let (order, ents) = if npc {
            (&mut self.npc_order, &mut self.npcs)
        } else {
            (&mut self.player_order, &mut self.players)
        };
        let count = bits.read(8)? as usize;
        if count > order.len() {
            return Err("server entity count exceeds local table".into());
        }
        // The server can omit appearance when a player returns to view. Keep
        // those bytes for this login even after discarding the visible entity.
        let mut remove_entity = |entities: &mut BTreeMap<u16, Entity>, slot| {
            if let Some(entity) = entities
                .remove(&slot)
                .filter(|entity| !npc && !entity.appearance.is_empty())
            {
                self.player_appearances.insert(slot, entity.appearance);
            }
        };
        for &id in &order[count..] {
            remove_entity(ents, id);
        }
        order.truncate(count);
        // Compact in place so the visible slot order keeps its capacity.
        let mut retained = 0;
        for i in 0..count {
            let id = order[i];
            let e = ents.get_mut(&id).ok_or("missing entity slot")?;
            if bits.read(1)? != 0 {
                match bits.read(2)? {
                    3 => {
                        remove_entity(ents, id);
                        continue;
                    }
                    0 => updates.push(id),
                    n => {
                        e.moved(&self.animations);
                        for _ in 0..n {
                            step(e, bits.read(3)?);
                        }
                        if bits.read(1)? != 0 {
                            updates.push(id);
                        }
                    }
                }
            }
            order[retained] = id;
            retained += 1;
        }
        order.truncate(retained);
        let key_width = if npc { 14 } else { 11 };
        let sentinel = (1 << key_width) - 1;
        while bits.offset + if npc { 21 } else { 10 } < buf.len() * 8 {
            let slot = bits.read(key_width)?;
            if slot == sentinel {
                break;
            }
            let kind = if npc { bits.read(11)? as i32 } else { -1 };
            let dx = bits.signed5()?;
            let dz = bits.signed5()?;
            bits.read(1)?;
            if bits.read(1)? != 0 {
                updates.push(slot as u16);
            }
            let appearance = if npc {
                Arc::default()
            } else {
                self.player_appearances
                    .remove(&(slot as u16))
                    .unwrap_or_default()
            };
            ents.insert(
                slot as u16,
                Entity {
                    x: self.base_x + self.local_x + dx,
                    z: self.base_z + self.local_z + dz,
                    kind,
                    appearance,
                    ..Entity::default()
                },
            );
            order.push(slot as u16);
        }
        let mut body = Bytes(&buf[bits.offset.div_ceil(8)..]);
        for &slot in updates.iter() {
            let entity = if !npc && slot == LOCAL_PLAYER {
                &mut self.local_entity
            } else {
                ents.get_mut(&slot).ok_or("missing extended entity slot")?
            };
            entity.extended(
                npc,
                &mut body,
                self.client_cycle,
                &self.animations,
                !npc && slot == LOCAL_PLAYER,
                &mut self.pending_chat,
            )?;
            if (npc || slot != LOCAL_PLAYER) && entity.needs_age() {
                self.animated.insert((npc, slot));
            }
        }
        if !body.0.is_empty() {
            return Err("entity payload length mismatch".into());
        }
        Ok(())
    }
}

#[derive(Clone, Default)]
struct FrameClock {
    frame: i32,
    cycle: i32,
    loops: i32,
}
impl FrameClock {
    fn advance(&mut self, seq: &Sequence, speed: i32) -> bool {
        self.cycle = self.cycle.saturating_add(speed);
        while let Some(&delay) = seq.delays.get(self.frame as usize) {
            if self.cycle <= delay {
                return false;
            }
            self.cycle = self.cycle.saturating_sub(delay);
            self.frame += 1;
        }
        true
    }
}
impl Entity {
    fn moved(&mut self, a: &AnimationCatalog) {
        if a.seq(self.anim()).is_some_and(|s| s.abort_move) {
            self.animation = None;
        }
    }
    fn apply_anim(&mut self, a: &AnimationCatalog, id: u16, delay: u8) {
        if id == u16::MAX {
            self.animation = None;
            return;
        }
        let next = a.seq(i32::from(id));
        if self.anim() == i32::from(id) {
            self.primary_clock.loops = 0;
            if next.is_some_and(|s| s.restart == 1) {
                self.animation = Some((id, delay));
                self.primary_clock = FrameClock::default();
            }
        } else if a
            .seq(self.anim())
            .is_none_or(|old| next.is_some_and(|s| s.priority >= old.priority))
        {
            self.animation = Some((id, delay));
            self.primary_clock = FrameClock::default();
        }
    }
    fn needs_age(&self) -> bool {
        self.animation.is_some() || self.spotanim() >= 0
    }
    fn age(&mut self, a: &AnimationCatalog, cycle: u32, speed: i32) {
        let spot = self.spotanim();
        if spot >= 0 && cycle >= self.spot_start {
            let seq = a.spots.get(spot as usize).and_then(|&id| a.seq(id));
            if seq.is_none_or(|s| self.spot_clock.advance(s, speed)) {
                self.spot[0] = 255;
                self.spot[1] = 255;
            }
        }
        if let Some((id, delay)) = self.animation {
            if delay > 0 {
                self.animation = Some((id, delay.saturating_sub(speed.min(255) as u8)));
                return;
            }
            let Some(seq) = a.seq(i32::from(id)) else {
                self.animation = None;
                return;
            };
            if self.primary_clock.advance(seq, speed) {
                self.primary_clock.frame -= seq.loops;
                self.primary_clock.loops += 1;
                if self.primary_clock.loops >= seq.maxloops
                    || !(0..seq.delays.len() as i32).contains(&self.primary_clock.frame)
                {
                    self.animation = None;
                }
            }
        }
    }
    // Animation IDs and hitmarks are exposed in SDK observations.
    pub(crate) fn target(&self) -> i32 {
        if self.face_entity == u16::MAX {
            -1
        } else {
            i32::from(self.face_entity)
        }
    }
    pub(crate) fn anim(&self) -> i32 {
        self.animation.map_or(-1, |(id, _)| i32::from(id))
    }
    pub(crate) fn spotanim(&self) -> i32 {
        let id = u16::from_be_bytes([self.spot[0], self.spot[1]]);
        if id == u16::MAX {
            -1
        } else {
            i32::from(id)
        }
    }
    fn hit_update(&mut self, hit: [u8; 4], cycle: u32) {
        self.combat_until = cycle.saturating_add(400);
        self.hit = hit;
        if let Some(slot) = self.hit_slots.iter_mut().find(|slot| slot.0 <= cycle) {
            *slot = (cycle.saturating_add(70), hit[0]);
        }
    }
    fn extended(
        &mut self,
        npc: bool,
        b: &mut Bytes,
        cycle: u32,
        animations: &AnimationCatalog,
        local: bool,
        chat: &mut Vec<(u8, String, String, bool)>,
    ) -> Result<()> {
        let mut mask = u16::from(b.u8()?);
        if !npc && mask & 0x80 != 0 {
            mask |= u16::from(b.u8()?) << 8;
        }
        if mask & 1 != 0 {
            if npc {
                self.hit_update(b.array()?, cycle);
            } else {
                self.appearance = b.counted()?.into();
            }
        }
        if mask & 2 != 0 {
            let (id, delay) = (b.u16()?, b.u8()?);
            self.apply_anim(animations, id, delay);
        }
        if mask & 4 != 0 {
            self.face_entity = b.u16()?;
        }
        if mask & 8 != 0 {
            self.overhead = b.string()?;
            if !npc && (local || self.overhead.first() == Some(&b'~')) {
                let bytes = self.overhead.strip_prefix(b"~").unwrap_or(&self.overhead);
                let text = bytes.iter().copied().map(char::from).collect();
                let sender = crate::state::appearance_identity(&self.appearance)
                    .map(|a| a.0)
                    .unwrap_or_default();
                chat.push((2, text, sender, false));
            }
        }
        if mask & 0x10 != 0 {
            self.hit_update(b.array()?, cycle);
        }
        if mask & 0x20 != 0 {
            if npc {
                self.kind = i32::from(b.u16()?);
            } else {
                self.face_square = (b.u16()?, b.u16()?);
            }
        }
        if mask & 0x40 != 0 {
            if npc {
                self.spot = b.array()?;
                self.spot_clock = FrameClock::default();
                self.spot_start =
                    cycle + u32::from(u16::from_be_bytes([self.spot[4], self.spot[5]]));
            } else {
                let _colour_effect = b.u16()?;
                let rank = b.u8()?;
                self.packed_chat = b.counted()?;
                if let Some((sender, _)) = crate::state::appearance_identity(&self.appearance) {
                    let kind = if (1..=3).contains(&rank) { 1 } else { 2 };
                    chat.push((
                        kind,
                        crate::state::unpack_chat(&self.packed_chat),
                        sender,
                        true,
                    ));
                }
            }
        }
        if npc {
            if mask & 0x80 != 0 {
                self.face_square = (b.u16()?, b.u16()?);
            }
        } else {
            if mask & 0x100 != 0 {
                self.spot = b.array()?;
                self.spot_clock = FrameClock::default();
                self.spot_start =
                    cycle + u32::from(u16::from_be_bytes([self.spot[4], self.spot[5]]));
            }
            if mask & 0x200 != 0 {
                self.exact = b.array()?;
            }
            if mask & 0x400 != 0 {
                self.hit_update(b.array()?, cycle);
            }
            if mask & !0x7ff != 0 {
                return Err("unsupported player extended mask".into());
            }
        }
        Ok(())
    }
}
struct Bytes<'a>(&'a [u8]);
impl Bytes<'_> {
    fn u8(&mut self) -> Result<u8> {
        let (v, tail) = self.0.split_first().ok_or("short world packet")?;
        self.0 = tail;
        Ok(*v)
    }
    fn u16(&mut self) -> Result<u16> {
        Ok(u16::from_be_bytes([self.u8()?, self.u8()?]))
    }
    fn array<const N: usize>(&mut self) -> Result<[u8; N]> {
        let out = self
            .0
            .get(..N)
            .ok_or("short world packet")?
            .try_into()
            .unwrap();
        self.skip(N)?;
        Ok(out)
    }
    fn counted(&mut self) -> Result<Vec<u8>> {
        let n = usize::from(self.u8()?);
        let out = self.0.get(..n).ok_or("short counted field")?.to_vec();
        self.skip(n)?;
        Ok(out)
    }
    fn string(&mut self) -> Result<Vec<u8>> {
        let n = self
            .0
            .iter()
            .position(|&b| b == 10)
            .ok_or("missing entity text terminator")?;
        let s = self.0[..n].to_vec();
        self.skip(n + 1)?;
        Ok(s)
    }
    fn skip(&mut self, n: usize) -> Result<()> {
        self.0 = self.0.get(n..).ok_or("short world packet")?;
        Ok(())
    }
}
struct Bits<'a> {
    bytes: &'a [u8],
    offset: usize,
}
impl Bits<'_> {
    fn read(&mut self, n: usize) -> Result<u32> {
        if self.offset + n > self.bytes.len() * 8 {
            return Err("short entity bit stream".into());
        }
        let mut v = 0;
        for _ in 0..n {
            v = (v << 1) | ((self.bytes[self.offset / 8] >> (7 - self.offset % 8)) & 1) as u32;
            self.offset += 1;
        }
        Ok(v)
    }
    fn signed5(&mut self) -> Result<i32> {
        let v = self.read(5)? as i32;
        Ok(if v >= 16 { v - 32 } else { v })
    }
}
fn loc_masks(
    l: i32,
    x: i32,
    z: i32,
    shape: u32,
    angle: u32,
    def: [u8; 5],
    mut emit: impl FnMut(usize, u32),
) {
    let [w, h, walk, range, active] = def;
    if walk == 0 {
        return;
    }
    if shape == 22 {
        if active != 0 {
            emit(cell(l, x, z), GROUND);
        }
        return;
    }
    if shape >= 9 {
        let (w, h) = if angle % 2 == 0 {
            (w as i32, h as i32)
        } else {
            (h as i32, w as i32)
        };
        let mask = 0x100 | if range != 0 { 0x20000 } else { 0 };
        for xx in x..(x + w).min(SIZE) {
            for zz in z..(z + h).min(SIZE) {
                emit(cell(l, xx, zz), mask);
            }
        }
        return;
    }
    if shape > 3 {
        return;
    }
    // Outward directions N,E,S,W and diagonals have opposite flags four positions apart.
    let cardinal = [(-1, 0, 0x80u32), (0, 1, 0x02), (1, 0, 0x08), (0, -1, 0x20)];
    let diagonal = [
        (-1, 1, 0x01u32),
        (1, 1, 0x04),
        (1, -1, 0x10),
        (-1, -1, 0x40),
    ];
    let steps = if shape == 2 { 2 } else { 1 };
    let directions = if shape == 1 || shape == 3 {
        &diagonal
    } else {
        &cardinal
    };
    for a in angle..angle + steps {
        let (dx, dz, f) = directions[(a % 4) as usize];
        let (_, _, back) = directions[((a + 2) % 4) as usize];
        let flag = |v: u32| if range == 0 { v } else { v | (v << 9) };
        emit(cell(l, x, z), flag(f));
        emit(cell(l, x + dx, z + dz), flag(back));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn returning_players_keep_their_appearance_until_the_server_updates_it() {
        const SLOT: u16 = 42;
        let encode = |fields: &[(usize, u16)]| {
            let mut packet = Vec::new();
            let mut offset = 0;
            for &(width, value) in fields {
                for bit in (0..width).rev() {
                    if offset % 8 == 0 {
                        packet.push(0);
                    }
                    packet[offset / 8] |= ((value >> bit) as u8 & 1) << (7 - offset % 8);
                    offset += 1;
                }
            }
            packet
        };
        let enter = |name: Option<u64>| {
            // No local change or previously visible players. The new player is on our tile.
            let mut packet = encode(&[
                (1, 0),
                (8, 0),
                (11, SLOT),
                (5, 0),
                (5, 0),
                (1, 0),
                (1, 1),
                (11, 2047),
            ]);
            packet.push(if name.is_some() { 0x21 } else { 0x20 });
            if let Some(name) = name {
                packet.push(44);
                packet.extend([0; 33]); // Gender, head icons, kits, colors and animations.
                packet.extend(name.to_be_bytes());
                packet.extend([42, 0, 0]);
            }
            packet.extend([0; 4]); // Face coordinates, present on both new-visibility packets.
            packet
        };
        let leave = encode(&[(1, 0), (8, 1), (1, 1), (2, 3)]);
        let reset_visibility = encode(&[(1, 0), (8, 0)]);
        let world = Arc::new(SharedWorld {
            reachability: Default::default(),
            layers: Default::default(),
            defs: Vec::new(),
        });
        let mut scene = Scene::new(world.clone(), Arc::default());
        let identity = |s: &Scene| crate::state::appearance_identity(&s.players[&SLOT].appearance);

        scene.packet(188, &enter(Some(1)), -1).unwrap();
        assert_eq!(identity(&scene), Some(("A".into(), 42)));
        scene.packet(188, &leave, -1).unwrap();
        assert!(scene.player_order.is_empty());
        assert!(!scene.players.contains_key(&SLOT));
        scene.packet(188, &enter(None), -1).unwrap();
        assert_eq!(identity(&scene), Some(("A".into(), 42)));
        scene.packet(188, &reset_visibility, -1).unwrap();
        scene.packet(188, &enter(Some(2)), -1).unwrap();
        assert_eq!(identity(&scene), Some(("B".into(), 42)));
        scene.packet(188, &reset_visibility, -1).unwrap();
        scene.packet(188, &enter(None), -1).unwrap();
        assert_eq!(identity(&scene), Some(("B".into(), 42)));

        let mut new_login = Scene::new(world, Arc::default());
        new_login.packet(188, &enter(None), -1).unwrap();
        assert_eq!(identity(&new_login), None);
    }

    #[test]
    fn only_active_slots_advance_and_delayed_spots_expire() {
        let mut scene = Scene::new(Arc::default(), Arc::default());
        scene.players.insert(7, Entity::default());
        scene.player_order.push(7);
        // Local player unchanged, one player with extended update, sentinel.
        let mut packet = vec![0, 0xcf, 0xfe];
        // 1 + 8 + 1 + 2 + 11 bits followed by a delayed spot animation.
        packet.extend([0x80, 1, 0, 1, 0, 0, 0, 2]);
        scene.entities(false, &packet).unwrap();
        assert!(scene.animated.contains(&(false, 7)));
        scene.advance_cycle();
        assert_eq!(scene.players[&7].spotanim(), 1);
        scene.advance_cycle();
        assert_eq!(scene.players[&7].spotanim(), -1);
        assert!(scene.animated.is_empty());
        scene.entities(false, &packet).unwrap();
        scene.entities(false, &[0, 0]).unwrap();
        scene.advance_cycle();
        assert!(scene.animated.is_empty());
        assert_eq!(scene.client_cycle, 3);
    }

    #[test]
    fn sequences_respect_priority_duplicate_modes_and_expire_on_client_cycles() {
        let sequence = |priority, restart, loops, maxloops| Sequence {
            delays: vec![2, 1],
            priority,
            restart,
            loops,
            maxloops,
            abort_move: false,
        };
        let animations = AnimationCatalog {
            sequences: vec![sequence(5, 1, -1, 1), sequence(3, 2, 1, 2)],
            spots: vec![0],
        };
        let mut actor = Entity::default();
        actor.apply_anim(&animations, 0, 1);
        actor.apply_anim(&animations, 1, 0);
        assert_eq!(actor.anim(), 0);
        actor.age(&animations, 1, 1);
        actor.age(&animations, 2, 2);
        actor.apply_anim(&animations, 0, 0);
        actor.age(&animations, 3, 2);
        assert_eq!(actor.primary_clock.frame, 0);
        actor.age(&animations, 4, 1);
        assert_eq!(actor.primary_clock.frame, 1);
        actor.age(&animations, 5, 1);
        assert_eq!(actor.anim(), -1);
        actor.apply_anim(&animations, 1, 0);
        actor.age(&animations, 6, 4);
        assert_eq!(actor.primary_clock.loops, 1);
        actor.apply_anim(&animations, 1, 0);
        assert_eq!(actor.primary_clock.loops, 0);
        actor.spot = [0; 6];
        actor.spot_start = 9;
        actor.age(&animations, 8, 20);
        assert_eq!(actor.spotanim(), 0);
        actor.age(&animations, 9, 4);
        assert_eq!(actor.spotanim(), -1);
    }

    #[test]
    fn sessions_share_static_locations_and_isolate_mutations() {
        let shared = Arc::new(SharedWorld {
            reachability: Default::default(),
            layers: Default::default(),
            defs: vec![[1, 1, 0, 0, 0], [1, 2, 1, 1, 0]],
        });
        let mut a = Scene::new(shared.clone(), Arc::default());
        let mut b = Scene::new(shared, Arc::default());
        for s in [&mut a, &mut b] {
            s.packet(219, &[0x01, 0x92, 0x01, 0x92], -1).unwrap();
            s.packet(155, &[48, 48], -1).unwrap();
        }
        assert!(Arc::ptr_eq(&a.shared, &b.shared));
        let original = b.collision_hash();
        a.packet(60, &[0x01, 0, 23, 0, 2], -1).unwrap();
        a.packet(90, &[0x01, 10 << 2, 0, 1], -1).unwrap();
        assert_eq!(a.ground[&(0, 3216, 3217)], vec![(23, 2)]);
        assert!(b.ground.is_empty());
        assert_ne!(a.collision_hash(), original);
        assert_eq!(b.collision_hash(), original);
        a.packet(144, &[48, 48], -1).unwrap();
        assert!(a.ground.is_empty());
        assert_eq!(a.collision_hash(), original);
    }
}
