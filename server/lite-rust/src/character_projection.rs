//! Per-account player, chat, combat and inventory publication. Wire slots keep
//! their original indices; ticks and observation IDs are assigned upon collection.
use super::Character;
use crate::{
    catalog::Catalog,
    world::{Entity, Scene},
};
use serde_json::{json, Value};
use std::collections::{BTreeMap, VecDeque};

const SKILLS: [&str; 21] = [
    "Attack",
    "Defence",
    "Strength",
    "Hitpoints",
    "Ranged",
    "Prayer",
    "Magic",
    "Cooking",
    "Woodcutting",
    "Fletching",
    "Fishing",
    "Firemaking",
    "Crafting",
    "Smithing",
    "Mining",
    "Herblore",
    "Agility",
    "Thieving",
    "Slayer",
    "Stat19",
    "Runecraft",
];
const BANK_INVENTORY: u16 = 5382;

pub(crate) fn decode_g37(mut encoded: u64) -> String {
    if encoded >= 37u64.pow(12) || encoded % 37 == 0 {
        return "Invalid Name".into();
    }
    let symbols = b" abcdefghijklmnopqrstuvwxyz0123456789";
    let mut reversed = Vec::with_capacity(12);
    while encoded != 0 {
        reversed.push(symbols[(encoded % 37) as usize]);
        encoded /= 37;
    }
    let mut start = true;
    reversed
        .into_iter()
        .rev()
        .map(|v| {
            let out = if start { v.to_ascii_uppercase() } else { v };
            start = v == b' ';
            char::from(out)
        })
        .collect()
}

pub(crate) fn appearance_identity(bytes: &[u8]) -> Option<(String, u8)> {
    // Layout from ClientPlayer.setAppearance: sex/headicons; 12 variable-kit
    // slots (or transmog); 5 colours, 7 anim IDs, g8 username, g1 combat, g2 skill.
    let mut off = 2;
    for slot in 0..12 {
        let msb = *bytes.get(off)?;
        off += 1;
        if msb != 0 {
            let lsb = *bytes.get(off)?;
            off += 1;
            if slot == 0 && (msb, lsb) == (255, 255) {
                off += 2;
                break;
            }
        }
    }
    off += 5 + 7 * 2;
    let raw = u64::from_be_bytes(bytes.get(off..off + 8)?.try_into().ok()?);
    let combat = *bytes.get(off + 8)?;
    bytes.get(off + 10)?;
    Some((decode_g37(raw), combat))
}

pub(crate) fn unpack_chat(data: &[u8]) -> String {
    const TABLE: &str = " etaoihnsrdlumwcyfgpbvkxjqz0123456789 !?.,:;()-&*\\'@#+=£$%\"[]";
    let chars: Vec<_> = TABLE.chars().collect();
    let mut high = None;
    let mut capitalize = true;
    let mut text = String::new();
    for nibble in data.iter().flat_map(|b| [b >> 4, b & 15]) {
        let index = match high.take() {
            Some(h) => usize::from((h << 4 | nibble) - 195u8),
            None if nibble < 13 => usize::from(nibble),
            None => {
                high = Some(nibble);
                continue;
            }
        };
        let mut ch = chars[index];
        if ch.is_ascii_lowercase() && capitalize {
            ch = ch.to_ascii_uppercase();
            capitalize = false;
        }
        if matches!(ch, '.' | '!' | '?') {
            capitalize = true;
        }
        text.push(ch);
    }
    // WordFilter.format collapses whitespace and trims even with profanity
    // filtering disabled, the stock SDK-facing setting used by this runner.
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

struct ChatMetadata {
    filter: bool,
    kind: u8,
    sender: String,
    first_observed: Option<u32>,
    revision: Option<u32>,
}

#[derive(Default)]
pub(super) struct CharacterTelemetry {
    chat: VecDeque<ChatMetadata>,
    chat_owner: Option<String>,
    chat_dirty: bool,
    chat_keep: usize,
    pub(super) bank_key: Option<(bool, bool)>,
    was_dead: Option<bool>,
    life_id: u32,
    respawns: u32,
    last_death: Option<u32>,
    last_face: Option<u16>,
    face_since: u32,
    player_hit_cycles: [u32; 4],
    npc_hit_cycles: BTreeMap<u16, [u32; 4]>,
    other_hit_cycles: BTreeMap<u16, [u32; 4]>,
    last_player_hit: Option<u32>,
    last_npc_hit: BTreeMap<u16, u32>,
    events: VecDeque<Value>,
}

fn strip_chat_tags(sender: &str) -> String {
    let mut rest = sender;
    let mut cleaned = String::with_capacity(sender.len());
    while let Some(pos) = rest.find('@') {
        cleaned.push_str(&rest[..pos]);
        rest = &rest[pos + 1..];
        let length = rest
            .bytes()
            .take_while(|v| v.is_ascii_alphanumeric() || *v == b'_')
            .count();
        if length > 0 && rest.as_bytes().get(length) == Some(&b'@') {
            rest = &rest[length + 1..];
        } else {
            cleaned.push('@');
        }
    }
    cleaned.push_str(rest);
    cleaned
}

fn face_target(face: u16) -> (&'static str, i32) {
    match face {
        u16::MAX => ("none", -1),
        32768..=65534 => ("player", i32::from(face) - 32768),
        _ => ("npc", i32::from(face)),
    }
}

fn new_hits<'a>(entity: &'a Entity, previous: &'a mut [u32; 4]) -> impl Iterator<Item = u8> + 'a {
    previous
        .iter_mut()
        .zip(&entity.hit_slots)
        .filter_map(|(last, &(cycle, damage))| {
            let changed = cycle > *last;
            *last = cycle;
            changed.then_some(damage)
        })
}

impl CharacterTelemetry {
    fn combat(&mut self, scene: &Scene, tick: u32, revision: u32, publish: bool) -> bool {
        let old_count = self.events.len();
        self.events
            .retain(|event| tick.saturating_sub(event["tick"].as_u64().unwrap_or(0) as u32) < 50);
        let expired = self.events.len() != old_count;
        let face = face_target(scene.local_entity.face_entity);
        for damage in new_hits(&scene.local_entity, &mut self.player_hit_cycles) {
            self.last_player_hit = Some(tick);
            self.events
                .push_back(json!({"tick":tick,"type":"damage_taken","damage":damage,
                "sourceType":if face.0=="player"{"other_player"}else{"npc"},"sourceIndex":face.1,
                "targetType":"player","targetIndex":-1}));
        }
        for &slot in &scene.npc_order {
            let Some(npc) = scene.npcs.get(&slot) else {
                continue;
            };
            for damage in new_hits(npc, self.npc_hit_cycles.entry(slot).or_default()) {
                self.last_npc_hit.insert(slot, tick);
                let own = face == ("npc", slot.into());
                self.events.push_back(
                    json!({"tick":tick,"type":if own{"damage_dealt"}else{"damage_taken"},
                    "damage":damage,"sourceType":if own{"player"}else{"other_player"},
                    "sourceIndex":-1,"targetType":"npc","targetIndex":slot}),
                );
            }
        }
        for &slot in &scene.player_order {
            let Some(other) = scene.players.get(&slot) else {
                continue;
            };
            for damage in new_hits(other, self.other_hit_cycles.entry(slot).or_default()) {
                if face == ("player", slot.into()) {
                    self.events.push_back(json!({"tick":tick,"type":"damage_dealt","damage":damage,
                        "sourceType":"player","sourceIndex":-1,"targetType":"other_player","targetIndex":slot}));
                }
            }
        }
        self.npc_hit_cycles
            .retain(|s, _| scene.npcs.contains_key(s));
        self.other_hit_cycles
            .retain(|s, _| scene.players.contains_key(s));
        self.last_npc_hit.retain(|s, _| scene.npcs.contains_key(s));
        let mut changed = expired || self.events.len() != old_count;
        while self.events.len() > 50 {
            self.events.pop_front();
        }
        if publish {
            for event in &mut self.events {
                if event.get("observationId").is_none() {
                    changed = true;
                    event["observationId"] = revision.into();
                }
            }
        }
        changed
    }
}

impl Character {
    pub(crate) fn add_chat(&mut self, kind: u8, text: String, sender: String) {
        self.add_wire_chat(kind, text, sender, false);
    }
    pub(crate) fn filter_chat_indices(&self) -> Vec<usize> {
        let entries = self
            .chat
            .iter()
            .zip(&self.telemetry.chat)
            .filter(|(s, _)| !s.is_empty())
            .take(50)
            .collect::<Vec<_>>();
        entries
            .into_iter()
            .rev()
            .enumerate()
            .filter_map(|(i, (_, meta))| meta.filter.then_some(i))
            .collect()
    }
    pub(crate) fn add_wire_chat(&mut self, kind: u8, text: String, sender: String, filter: bool) {
        self.telemetry.chat_dirty = true;
        if self.chat.len() == 100 {
            self.chat.pop_back();
            self.telemetry.chat.pop_back();
        }
        self.chat.push_front(text);
        self.telemetry.chat.push_front(ChatMetadata {
            filter,
            kind,
            sender: strip_chat_tags(&sender),
            first_observed: None,
            revision: None,
        });
    }

    pub(crate) fn npc_combat_tick(&self, id: u16) -> Option<u32> {
        self.telemetry.last_npc_hit.get(&id).copied()
    }

    pub(crate) fn chat_keep(&self) -> usize {
        self.telemetry.chat_keep
    }

    fn project_chat(
        &mut self,
        own: &str,
        tick: u32,
        revision: u32,
        publish: bool,
        prior: Option<&mut Vec<Value>>,
    ) -> Vec<Value> {
        // Leave placeholders in the previous array. Shrinking it could
        // make two identical same-tick rows look like a single unchanged row.
        let mut retained = prior.into_iter().flatten().rev();
        let mut messages = Vec::new();
        for (text, meta) in self.chat.iter().zip(self.telemetry.chat.iter_mut()) {
            if text.is_empty() {
                continue;
            }
            if messages.len() == 50 {
                break;
            }
            // The queue is newest-first and only evicts from the back.
            // Already published, non-empty entries are the previous SDK
            // array's suffix in reverse order. Never match on text.
            if meta.revision.is_some() {
                if let Some(row) = retained.next() {
                    messages.push(row.take());
                    self.telemetry.chat_keep += 1;
                    continue;
                }
            }
            let seen = meta.first_observed.get_or_insert(tick);
            if publish {
                meta.revision.get_or_insert(revision);
            }
            let mut row = json!({"type":meta.kind,"text":text,"sender":meta.sender,"tick":*seen,
                "fromSelf":meta.kind==6||(!meta.sender.is_empty() && meta.sender.eq_ignore_ascii_case(own))});
            if let Some(rev) = meta.revision {
                row["observationId"] = rev.into();
            }
            messages.push(row);
        }
        messages.reverse();
        messages
    }

    pub(crate) fn project_inventory(&self, component: u16, catalog: &Catalog) -> Vec<Value> {
        self.inventories
            .get(&component)
            .into_iter()
            .flat_map(|inv| inv.iter())
            .map(|(&slot, s)| {
                let id = s.obj_plus_one - 1;
                let item = catalog.items.get(usize::from(id));
                let name = item
                    .map(|i| catalog.text(i.name))
                    .filter(|s| !s.is_empty())
                    .unwrap_or("Unknown");
                let ops: Vec<_> = item
                    .into_iter()
                    .flat_map(|i| i.inventory.iter().enumerate())
                    .filter_map(|(i, &t)| {
                        let text = catalog.text(t);
                        (!text.is_empty()).then(|| json!({"text":text,"opIndex":i+1}))
                    })
                    .collect();
                json!({"slot":slot,"id":id,"name":name,"count":s.count,"optionsWithIndex":ops})
            })
            .collect()
    }

    pub(crate) fn bank_items(&self, catalog: &Catalog) -> Vec<Value> {
        let mut items = Vec::new();
        for (&slot, entry) in self.inventories.get(&BANK_INVENTORY).into_iter().flatten() {
            let id = entry.obj_plus_one - 1;
            let name = catalog
                .items
                .get(usize::from(id))
                .map(|i| catalog.text(i.name))
                .unwrap_or("");
            items.push(json!({"slot":slot,"id":id,"name":name,"count":entry.count}));
        }
        items
    }
    fn bank_key(&self) -> (bool, bool) {
        let open = self.ui.main == 5292
            || (self.ui.main != -1
                && self
                    .inventories
                    .get(&BANK_INVENTORY)
                    .is_some_and(|i| !i.is_empty()));
        (open, self.varps.get(&115) == Some(&1))
    }
    fn project_bank(&self, catalog: &Catalog, (open, note): (bool, bool)) -> Value {
        let items = if open {
            self.bank_items(catalog)
        } else {
            Vec::new()
        };
        json!({"isOpen":open,"items":items,"noteMode":note})
    }

    fn project_player(
        &mut self,
        scene: &Scene,
        catalog: &Catalog,
        name: &str,
        combat_level: u8,
        tick: u32,
    ) -> Value {
        if !scene.has_local_player {
            return Value::Null;
        }
        let player = &scene.local_entity;
        if self.telemetry.last_face != Some(player.face_entity) {
            self.telemetry.face_since = scene.client_cycle;
            self.telemetry.last_face = Some(player.face_entity);
        }
        let (mut kind, mut index) = face_target(player.face_entity);
        let target = match kind {
            "npc" => scene.npcs.get(&(index as u16)),
            "player" => scene.players.get(&(index as u16)),
            _ => None,
        };
        let can_attack = target
            .and_then(|e| catalog.visible_npc(self, e.kind).map(|(_, n)| n))
            .is_some_and(|n| {
                n.actions
                    .iter()
                    .any(|t| catalog.text(*t).eq_ignore_ascii_case("attack"))
            });
        let telem = &mut self.telemetry;
        if (kind == "npc" && !can_attack)
            || (player.combat_until <= scene.client_cycle
                && scene.client_cycle.saturating_sub(telem.face_since) >= 500
                && target.is_none_or(|e| e.combat_until <= scene.client_cycle))
        {
            (kind, index) = ("none", -1);
        }
        let hp = self.stats[3];
        let dead = hp.base > 0 && hp.effective == 0;
        match telem.was_dead {
            None if !dead => telem.life_id = 1,
            Some(false) if dead => telem.last_death = Some(tick),
            Some(true) if !dead => {
                telem.respawns += 1;
                telem.life_id += 1;
            }
            _ => {}
        }
        telem.was_dead = Some(dead);
        let spot_id = u16::from_be_bytes([player.spot[0], player.spot[1]]);
        json!({"name":name,"combatLevel":combat_level,"hp":hp.effective,"maxHp":hp.base,
            "x":scene.local_x*128+64,"z":scene.local_z*128+64,
            "worldX":scene.base_x+scene.local_x,"worldZ":scene.base_z+scene.local_z,"level":scene.level,
            "runEnergy":self.energy,"runWeight":self.weight,"animId":player.animation.map_or(-1,|p|i32::from(p.0)),
            "spotanimId":if spot_id==u16::MAX{-1}else{i32::from(spot_id)},
            "combat":{"inCombat":kind!="none"||player.combat_until>scene.client_cycle,
                "targetType":kind,"targetIndex":index,"lastDamageTick":telem.last_player_hit.map_or(-1,i64::from)},
            "isDead":dead,"lifeId":telem.life_id,"respawnCount":telem.respawns,"lastDeathTick":telem.last_death})
    }

    pub(crate) fn project_character(
        &mut self,
        scene: &Scene,
        catalog: &Catalog,
        tick: u32,
        revision: u32,
        previous: Option<&mut Value>,
    ) -> Value {
        let incremental = previous.is_some();
        let publish = true;
        let combat_changed = self.telemetry.combat(scene, tick, revision, publish);
        let (name, combat) = appearance_identity(&scene.local_entity.appearance)
            .unwrap_or_else(|| ("Unknown".into(), 0));
        let mut player = self.project_player(scene, catalog, &name, combat, tick);
        if !player.is_null() {
            match self.ui.icons[6] {
                12855 => player["spellbook"] = json!("ancient"),
                1151 => player["spellbook"] = json!("standard"),
                _ => {}
            }
        }
        let mut out = json!({"player":player});
        let bank = self.bank_key();
        if !incremental || self.telemetry.bank_key != Some(bank) {
            out["bank"] = self.project_bank(catalog, bank);
            self.telemetry.bank_key = Some(bank);
        }
        self.telemetry.chat_keep = 0;
        let same_owner = self.telemetry.chat_owner.as_deref() == Some(name.as_str());
        if !incremental || !same_owner || self.telemetry.chat_dirty {
            let prior = previous
                .filter(|_| same_owner)
                .and_then(|p| p.get_mut("gameMessages"))
                .and_then(Value::as_array_mut);
            out["gameMessages"] =
                Value::Array(self.project_chat(&name, tick, revision, publish, prior));
            self.telemetry.chat_dirty = false;
            self.telemetry.chat_owner = Some(name);
        }
        if !incremental || combat_changed {
            out["combatEvents"] = json!(self.telemetry.events);
        }
        if !incremental || self.inventory_changed {
            out["inventory"] = Value::Array(self.project_inventory(3214, catalog));
            self.inventory_changed = false;
        }
        if !incremental || self.equipment_changed {
            out["equipment"] = Value::Array(self.project_inventory(1688, catalog));
            self.equipment_changed = false;
        }
        if !incremental || self.skills_changed {
            out["skills"] = Value::Array(SKILLS.iter().zip(self.stats).map(|(name,s)| {
                json!({"name":name,"level":s.effective,"baseLevel":s.base,"experience":s.xp})
            }).collect());
            self.skills_changed = false;
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::InterfaceDefs;
    use std::sync::Arc;

    #[test]
    fn packed_names_and_appearance_include_variable_kits_and_transmogs() {
        let name = 1371u64; // 'a_b' in RS289 base 37.
        for kits in [
            vec![0; 12],
            [vec![2, 17], vec![0; 11]].concat(),
            vec![255, 255, 0, 5],
        ] {
            let mut bytes = vec![0, 0];
            bytes.extend(kits);
            bytes.extend([0; 19]);
            bytes.extend(name.to_be_bytes());
            bytes.extend([42, 0, 0]);
            assert_eq!(appearance_identity(&bytes), Some(("A B".into(), 42)));
            bytes.pop();
            assert_eq!(appearance_identity(&bytes), None);
        }
        assert_eq!(decode_g37(0), "Invalid Name");
    }

    #[test]
    fn public_and_private_messages_preserve_ring_order_and_observation_lifetime() {
        let mut c = Character::new(Arc::new(InterfaceDefs(vec![])));
        let mut payload = 1371u64.to_be_bytes().to_vec();
        payload.extend([0x61, 0xbb, 0x40]); // "hello"
        c.handle(255, &payload).unwrap();
        c.add_chat(7, "Second".into(), "@cr2@Party Pal".into());
        let first = c.project_chat("A B", 8, 0, false, None);
        assert_eq!(
            first[0],
            json!({"type":2,"text":"Hello","sender":"A B","tick":8,"fromSelf":true})
        );
        assert_eq!(first[1]["sender"], "Party Pal");
        let published = c.project_chat("A B", 9, 1, true, None);
        assert_eq!(published[0]["tick"], 8);
        assert_eq!(published[0]["observationId"], 1);
        for i in 0..105 {
            c.add_chat(0, i.to_string(), String::new());
        }
        let next = c.project_chat("A B", 10, 2, true, None);
        assert_eq!(c.chat.len(), 100);
        assert_eq!(next.len(), 50);
        assert_eq!(next[0]["text"], "55");
        assert_eq!(next.last().unwrap()["text"], "104");
        assert!(next
            .iter()
            .all(|m| m["observationId"] == 2 && m["tick"] == 10));
    }

    #[test]
    fn incremental_frames_preserve_clears_chat_and_same_length_combat_replacement() {
        let mut c = Character::new(Arc::new(InterfaceDefs(vec![])));
        let mut scene = Scene::new(Arc::default(), Arc::default());
        let cat = Catalog::default();
        c.ui.main = 5292;
        scene.local_entity.hit_slots[0] = (1, 3);
        let first = c.project_character(&scene, &cat, 1, 1, None);
        assert_eq!(first["bank"]["isOpen"], true);
        assert_eq!(first["combatEvents"][0]["damage"], 3);
        let next = c.project_character(&scene, &cat, 2, 2, Some(&mut json!({})));
        for field in ["bank", "gameMessages", "combatEvents"] {
            assert!(next.get(field).is_none());
        }
        c.handle(28, &5382u16.to_be_bytes()).unwrap();
        c.add_chat(0, "new".into(), String::new());
        scene.local_entity.hit_slots[0] = (2, 5);
        let changed = c.project_character(&scene, &cat, 51, 3, Some(&mut json!({})));
        assert_eq!(changed["bank"]["items"], json!([]));
        assert_eq!(changed["gameMessages"][0]["text"], "new");
        assert_eq!(changed["combatEvents"][0]["damage"], 5);
        c.ui.main = -1;
        c.varps.insert(115, 1);
        let last = c.project_character(&scene, &cat, 101, 4, Some(&mut json!({})));
        assert_eq!(last["bank"]["isOpen"], false);
        assert_eq!(last["bank"]["noteMode"], true);
        assert_eq!(last["combatEvents"], json!([]));
    }
}
