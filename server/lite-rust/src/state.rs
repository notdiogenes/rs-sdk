use serde_json::{json, Value};
use std::collections::{BTreeMap, VecDeque};
use std::path::Path;
use std::sync::Arc;

#[path = "character_projection.rs"]
mod character_projection;
use character_projection::CharacterTelemetry;
pub(crate) use character_projection::{appearance_identity, decode_g37, unpack_chat};

#[cfg_attr(test, derive(Default))]
pub struct InterfaceDefs(Vec<u32>);
impl InterfaceDefs {
    pub fn load(cache: &Path) -> Result<Self, String> {
        let data =
            std::fs::read(cache.join("ifdefs.bin")).map_err(|e| format!("ifdefs.bin: {e}"))?;
        if data.is_empty() || data.len() % 4 != 0 {
            return Err("invalid interface capacity table".into());
        }
        Ok(Self(
            data.chunks_exact(4)
                .map(|part| u32::from_be_bytes(part.try_into().unwrap()))
                .collect(),
        ))
    }
    fn exists(&self, id: u16) -> bool {
        self.0.get(usize::from(id)).is_some_and(|&n| n != u32::MAX)
    }
    fn slots(&self, id: u16) -> usize {
        self.0
            .get(usize::from(id))
            .copied()
            .filter(|&n| n != u32::MAX)
            .unwrap_or(0) as usize
    }
}

#[derive(Default)]
pub(crate) struct InterfaceState {
    pub(crate) dialog_revision: u64,
    pub(crate) colour: Option<u32>,
    pub(crate) text: Option<String>,
    pub(crate) hidden: Option<bool>,
    pub(crate) position: Option<(i16, i16)>,
    pub(crate) model: Option<(u8, u16)>,
    pub(crate) animation: Option<i16>,
}

pub struct Ui {
    pub(crate) instance: u64,
    pub(crate) component_revision: u64,
    pub(crate) defs: Arc<InterfaceDefs>,
    pub(crate) overrides: BTreeMap<u16, InterfaceState>,
    pub(crate) icons: [i32; 14],
    pub(crate) active_icon: u8,
    pub(crate) main: i32,
    pub(crate) side: i32,
    pub(crate) chat: i32,
    pub(crate) overlay: i32,
    pub(crate) tutorial: i32,
    pub(crate) dialog_input: bool,
    pub(crate) dialog_generation: u64,
    pub(crate) resumed_pause: bool,
}
impl Ui {
    fn new(defs: Arc<InterfaceDefs>) -> Self {
        static NEXT_INSTANCE: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1);
        Self {
            component_revision: 0,
            instance: NEXT_INSTANCE.fetch_add(1, std::sync::atomic::Ordering::Relaxed),
            defs,
            overrides: Default::default(),
            icons: [-1; 14],
            active_icon: 0,
            main: -1,
            side: -1,
            chat: -1,
            overlay: -1,
            tutorial: -1,
            dialog_input: false,
            dialog_generation: 0,
            resumed_pause: false,
        }
    }
    fn apply(&mut self, id: u16, update: impl FnOnce(&mut InterfaceState)) {
        if self.defs.exists(id) {
            self.component_revision += 1;
            update(self.overrides.entry(id).or_default());
        }
    }
    fn modal(&mut self, main: i32, side: i32, chat: i32) {
        self.dialog_generation += 1;
        self.resumed_pause = false;
        self.main = main;
        self.side = side;
        self.chat = chat;
        self.dialog_input = false;
    }
    pub fn summary(&self) -> Value {
        json!({"main":self.main,"side":self.side,"chat":self.chat,"overlay":self.overlay,"tutorial":self.tutorial,
               "icons":self.icons,"activeIcon":self.active_icon,"dialogInput":self.dialog_input,
               "updatedComponents":self.overrides.len(),"textComponents":self.overrides.values().filter(|c|c.text.is_some()).count(),
               "colourComponents":self.overrides.values().filter(|c|c.colour.is_some()).count()})
    }
}

#[derive(Clone, Copy, Default)]
struct Slot {
    obj_plus_one: u16,
    count: i32,
}

#[derive(Clone, Copy, Default)]
struct Skill {
    xp: i32,
    base: u8,
    effective: u8,
}

pub struct Character {
    pub pid: i32,
    pub members: u8,
    pub energy: u8,
    pub weight: i16,
    pub varps: BTreeMap<u16, i32>,
    pub(crate) varp_revision: u64,
    stats: [Skill; 25],
    skills_changed: bool,
    pub(crate) offer_revision: u64,
    inventory_changed: bool,
    equipment_changed: bool,
    inventories: BTreeMap<u16, BTreeMap<u16, Slot>>,
    pub chat: VecDeque<String>,
    telemetry: CharacterTelemetry,
    pub ui: Ui,
    ignore_users: Vec<u64>,
    player_ops: [Option<String>; 5],
    player_op_priority: [bool; 5],
    multiway: u8,
    pub map_unsets: u32,
    pub ticks: u32,
}

struct Payload<'a>(&'a [u8]);
impl<'a> Payload<'a> {
    fn take<const N: usize>(&mut self) -> Result<[u8; N], String> {
        let (v, rest) = self.0.split_at_checked(N).ok_or("truncated payload")?;
        self.0 = rest;
        Ok(v.try_into().unwrap())
    }
    fn byte(&mut self) -> Result<u8, String> {
        Ok(self.take::<1>()?[0])
    }
    fn short(&mut self) -> Result<u16, String> {
        Ok(u16::from_be_bytes(self.take()?))
    }
    fn int(&mut self) -> Result<i32, String> {
        Ok(i32::from_be_bytes(self.take()?))
    }
    fn smart(&mut self) -> Result<u16, String> {
        if *self.0.first().ok_or("missing smart")? < 128 {
            Ok(self.byte()? as u16)
        } else {
            Ok(self.short()? - 32768)
        }
    }
    fn slot(&mut self) -> Result<Slot, String> {
        let obj_plus_one = self.short()?;
        let count = self.byte()?;
        Ok(Slot {
            obj_plus_one,
            count: if count == 255 {
                self.int()?
            } else {
                i32::from(count)
            },
        })
    }
    fn text(&mut self) -> Result<String, String> {
        let last = self
            .0
            .iter()
            .position(|x| *x == 10)
            .ok_or("unterminated string")?;
        let text = self.0[..last].iter().copied().map(char::from).collect();
        self.0 = &self.0[last + 1..];
        Ok(text)
    }
}

fn level_for(xp: i32) -> u8 {
    static TABLE: std::sync::LazyLock<Vec<i32>> = std::sync::LazyLock::new(|| {
        let mut accumulated = 0;
        (1..=98)
            .map(|level| {
                accumulated +=
                    (f64::from(level) + 2f64.powf(f64::from(level) / 10.0) * 300.0) as i32;
                accumulated / 4
            })
            .collect()
    });
    1 + TABLE.partition_point(|threshold| xp >= *threshold) as u8
}

impl Character {
    pub fn new(defs: Arc<InterfaceDefs>) -> Self {
        Self {
            pid: -1,
            members: 0,
            energy: 0,
            weight: 0,
            varps: BTreeMap::new(),
            varp_revision: 0,
            stats: [Skill::default(); 25],
            skills_changed: true,
            offer_revision: 0,
            inventory_changed: true,
            equipment_changed: true,
            inventories: BTreeMap::new(),
            chat: VecDeque::with_capacity(100),
            telemetry: CharacterTelemetry::default(),
            ui: Ui::new(defs),
            ignore_users: Vec::new(),
            player_ops: Default::default(),
            player_op_priority: [false; 5],
            multiway: 0,
            map_unsets: 0,
            ticks: 0,
        }
    }
    pub fn handle(&mut self, opcode: u8, bytes: &[u8]) -> Result<bool, String> {
        let mut p = Payload(bytes);
        // Full, partial and clear inventory messages all begin with the component.
        if matches!(opcode, 107 | 76 | 28) && bytes.len() >= 2 {
            match u16::from_be_bytes([bytes[0], bytes[1]]) {
                3214 => self.inventory_changed = true,
                1688 => self.equipment_changed = true,
                5382 => self.telemetry.bank_key = None,
                3415 | 3416 | 3542 | 3538 | 3532 | 3539 | 3900 | 3823 => self.offer_revision += 1,
                _ => {}
            }
        }
        match opcode {
            120 => {
                self.pid = i32::from(p.short()?);
                self.members = p.byte()?;
            }
            195 => self.energy = p.byte()?,
            46 => self.weight = p.short()? as i16,
            154 => {
                let index = p.byte()? as usize;
                let xp = p.int()?;
                let effective = p.byte()?;
                let skill = self.stats.get_mut(index).ok_or("stat outside table")?;
                self.skills_changed = true;
                *skill = Skill {
                    xp,
                    base: level_for(xp),
                    effective,
                };
            }
            75 => {
                let id = p.short()?;
                self.varps.insert(id, i32::from(p.byte()? as i8));
                self.varp_revision += 1;
            }
            97 => {
                let id = p.short()?;
                self.varps.insert(id, p.int()?);
                self.varp_revision += 1;
            }
            172 => {} // No local varp edits in these interactions.
            107 => {
                let component = p.short()?;
                let count = p.short()?;
                let capacity = self.ui.defs.slots(component);
                if capacity == 0 {
                    return Ok(true);
                }
                let inv = self.inventories.entry(component).or_default();
                inv.clear();
                for slot in 0..count {
                    let item = p.slot()?;
                    if (slot as usize) < capacity && item.obj_plus_one != 0 {
                        inv.insert(slot, item);
                    }
                }
            }
            76 => {
                let component = p.short()?;
                let capacity = self.ui.defs.slots(component);
                if capacity == 0 {
                    return Ok(true);
                }
                let inv = self.inventories.entry(component).or_default();
                while !p.0.is_empty() {
                    let slot = p.smart()?;
                    let item = p.slot()?;
                    if slot as usize >= capacity {
                        continue;
                    }
                    if item.obj_plus_one == 0 {
                        inv.remove(&slot);
                    } else {
                        inv.insert(slot, item);
                    }
                }
            }
            28 => {
                let component = p.short()?;
                if let Some(inv) = self.inventories.get_mut(&component) {
                    inv.clear();
                }
            }
            196 => {
                let text = p.text()?;
                let sender = text.split(':').next().unwrap_or("").to_owned();
                if text.ends_with(":tradereq:") {
                    self.add_chat(4, "wishes to trade with you.".into(), sender);
                } else if text.ends_with(":duelreq:") {
                    self.add_chat(8, "wishes to duel with you.".into(), sender);
                } else {
                    self.add_chat(0, text, String::new());
                }
            }
            243 | 255 => {
                let sender = decode_g37(u64::from_be_bytes(p.take()?));
                let kind = if opcode == 243 {
                    let _message_id = p.int()?;
                    match p.byte()? {
                        1..=3 => 7,
                        _ => 3,
                    }
                } else {
                    2
                };
                self.add_wire_chat(kind, unpack_chat(p.0), sender, true);
                p.0 = &[];
            }
            81 => self.ui.modal(-1, -1, i32::from(p.short()?)),
            55 => self
                .ui
                .modal(i32::from(p.short()?), i32::from(p.short()?), -1),
            119 => self.ui.modal(i32::from(p.short()?), -1, -1),
            252 => self.ui.modal(-1, i32::from(p.short()?), -1),
            23 => self.ui.modal(-1, -1, -1),
            127 => self.ui.overlay = i32::from(p.short()? as i16),
            12 => self.ui.tutorial = i32::from(p.short()? as i16),
            35 => self.ui.dialog_input = true,
            189 => self.ui.active_icon = p.byte()?,
            63 => {
                let id = p.short()?;
                let icon = p.byte()? as usize;
                let target = self.ui.icons.get_mut(icon).ok_or("invalid side icon")?;
                *target = if id == u16::MAX { -1 } else { i32::from(id) };
            }
            160 => {
                let id = p.short()?;
                let c = u32::from(p.short()?);
                let rgb = ((c >> 10 & 31) << 19) | ((c >> 5 & 31) << 11) | ((c & 31) << 3);
                self.ui.apply(id, |w| w.colour = Some(rgb));
            }
            59 => {
                let id = p.short()?;
                let text = p.text()?;
                self.ui.apply(id, |w| {
                    if w.text.as_deref() != Some(&text) {
                        w.dialog_revision += 1;
                        w.text = Some(text);
                    }
                });
            }
            138 => {
                let id = p.short()?;
                let hidden = p.byte()? == 1;
                self.ui.apply(id, |w| {
                    if w.hidden != Some(hidden) {
                        w.dialog_revision += 1;
                        w.hidden = Some(hidden);
                    }
                });
            }
            79 => {
                let id = p.short()?;
                let pos = (p.short()? as i16, p.short()? as i16);
                self.ui.apply(id, |w| w.position = Some(pos));
            }
            222 | 244 => {
                let id = p.short()?;
                let asset = p.short()?;
                self.ui.apply(id, |w| {
                    w.model = Some((if opcode == 222 { 1 } else { 2 }, asset))
                });
            }
            211 => {
                let id = p.short()?;
                let seq = p.short()? as i16;
                self.ui.apply(id, |w| w.animation = Some(seq));
            }
            247 => self.multiway = p.byte()?,
            21 => {
                let i = p.byte()?;
                let priority = p.byte()? == 0;
                let action = p.text()?;
                if (1..=5).contains(&i) {
                    self.player_ops[usize::from(i) - 1] =
                        (!action.eq_ignore_ascii_case("null")).then_some(action);
                    self.player_op_priority[usize::from(i) - 1] = priority;
                }
            }
            47 => {
                let mut users = Vec::new();
                while !p.0.is_empty() {
                    users.push(u64::from_be_bytes(p.take()?));
                }
                self.ignore_users = users;
            }
            164 => self.map_unsets += 1,
            _ => return Ok(false),
        }
        if !p.0.is_empty() {
            return Err(format!("{} trailing bytes for opcode {opcode}", p.0.len()));
        }
        Ok(true)
    }
    pub fn inventory(&self, component: u16) -> Vec<Value> {
        self.inventories
            .get(&component)
            .into_iter()
            .flat_map(|inv| inv.iter())
            .map(|(slot, s)| json!([slot, s.obj_plus_one - 1, s.count]))
            .collect()
    }
    pub fn inventory_id(&self, component: u16, slot: u16) -> Option<u16> {
        self.inventories
            .get(&component)?
            .get(&slot)?
            .obj_plus_one
            .checked_sub(1)
    }
    pub fn skill(&self, id: usize) -> (i32, u8, u8) {
        let s = self.stats[id];
        (s.xp, s.base, s.effective)
    }
}

#[test]
fn incremental_style_prayer_trade_and_shop_follow_their_inputs() {
    let mut c = Character::new(Arc::new(InterfaceDefs(vec![5; 4000])));
    let mut scene = crate::world::Scene::new(Arc::default(), Arc::default());
    let cat = crate::catalog::Catalog::default();
    let mut frame = |c: &mut Character, t, prev: Option<&mut Value>| {
        crate::sdk_state::collect(
            c,
            &mut scene,
            &cat,
            "test",
            t,
            prev,
            &mut Default::default(),
        )
    };
    let mut full = frame(&mut c, 1, None);
    let same = frame(&mut c, 2, Some(&mut full));
    for k in ["trade", "shop", "combatStyle", "prayers"] {
        assert!(full.get(k).is_some());
        assert!(same.get(k).is_none());
    }
    c.ui.main = 3323;
    c.varps.insert(43, 1);
    c.handle(154, &[5, 0, 0, 0, 10, 3]).unwrap();
    let mut changed = frame(&mut c, 3, Some(&mut full));
    assert_eq!(changed["trade"]["screen"], "offer");
    assert_eq!(changed["prayers"]["prayerPoints"], 3);
    assert_eq!(changed["combatStyle"]["currentStyle"], 1);
    c.handle(28, &3415u16.to_be_bytes()).unwrap();
    let mut cleared = frame(&mut c, 4, Some(&mut changed));
    assert_eq!(cleared["trade"]["myOffer"], json!([]));
    c.inventories.entry(1688).or_default().insert(
        3,
        Slot {
            obj_plus_one: 2,
            count: 1,
        },
    );
    c.ui.main = 3824;
    let mut shop = frame(&mut c, 5, Some(&mut cleared));
    assert_eq!(shop["combatStyle"]["weaponName"], "Unknown");
    assert_eq!(shop["trade"]["isOpen"], false);
    assert_eq!(shop["shop"]["isOpen"], true);
    c.varps.insert(127, 75);
    let mut prices = frame(&mut c, 6, Some(&mut shop));
    assert_eq!(prices["shop"]["shopConfig"]["buyMultiplier"], 75);
    c.ui.main = -1;
    assert_eq!(frame(&mut c, 7, Some(&mut prices))["shop"]["isOpen"], false);
}
