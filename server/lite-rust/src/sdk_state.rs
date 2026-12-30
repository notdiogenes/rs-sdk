// BotWorldState publication for native Lite. Widget values always read this
// session's overrides first and then the immutable cache component.
use crate::{
    catalog::{Catalog, Component},
    state::Character,
    world::Scene,
};
use serde_json::{json, Value};
use std::collections::{BTreeSet, VecDeque};
use std::hash::{Hash, Hasher};

#[derive(Default)]
pub(crate) struct Publication {
    ui_snapshot: Option<(UiKey, serde_json::Map<String, Value>)>,
    trade_key: Option<(i32, u64, u64)>,
    shop_key: Option<(i32, u64, u64, [i32; 3])>,
    combat_key: Option<(i32, i32, Option<u16>)>,
    prayer_key: Option<(u8, u8, [bool; 15])>,
    revision: u32,
    last_tick: Option<u32>,
    flag_count: u32,
    flag_tick: Option<u32>,
    rejects: u32,
    reject_tick: Option<u32>,
    tile: (i32, i32),
    last_dialog: Option<i32>,
    history: VecDeque<(i32, Vec<String>, Option<(u32, u32)>)>,
}

#[derive(PartialEq, Eq)]
struct UiKey {
    component_revision: u64,
    dialog_generation: u64,
    resumed_pause: bool,
    main: i32,
    chat: i32,
    quest_tab: i32,
    quest_points: i32,
}

fn insert_ui(
    p: &mut Publication,
    c: &Character,
    cat: &Catalog,
    username: &str,
    out: &mut serde_json::Map<String, Value>,
) {
    let key = UiKey {
        component_revision: c.ui.component_revision,
        dialog_generation: c.ui.dialog_generation,
        resumed_pause: c.ui.resumed_pause,
        main: c.ui.main,
        chat: c.ui.chat,
        quest_tab: c.ui.icons[2],
        quest_points: var(c, 101),
    };
    if !p
        .ui_snapshot
        .as_ref()
        .is_some_and(|(previous, _)| *previous == key)
    {
        let mut data = json!({"dialog":dialog(c,cat,username),"interface":interface(c,cat)});
        quests_ge(c, cat, &mut data);
        let Value::Object(fields) = data else {
            unreachable!()
        };
        p.ui_snapshot = Some((key, fields));
    }
    let (_, fields) = p.ui_snapshot.as_ref().unwrap();
    out.extend(fields.clone());
}

fn var(c: &Character, id: u16) -> i32 {
    c.varps.get(&id).copied().unwrap_or(0)
}
fn widget_text<'a>(c: &'a Character, cat: &'a Catalog, w: &Component) -> &'a str {
    c.ui.overrides
        .get(&(w.id as u16))
        .and_then(|v| v.text.as_deref())
        .unwrap_or_else(|| cat.text(w.text))
}
fn text<'a>(c: &'a Character, cat: &'a Catalog, id: i32) -> &'a str {
    cat.component(id)
        .map(|w| widget_text(c, cat, w))
        .unwrap_or("")
}
fn hidden(c: &Character, w: &Component) -> bool {
    c.ui.overrides
        .get(&(w.id as u16))
        .and_then(|v| v.hidden)
        .unwrap_or(w.hidden)
}
fn visit(
    cat: &Catalog,
    id: i32,
    depth: usize,
    limit: usize,
    f: &mut impl FnMut(&Component, usize) -> bool,
) {
    if depth > limit {
        return;
    }
    if let Some(w) = cat.component(id) {
        if f(w, depth) {
            for child in &w.children {
                visit(cat, child[0], depth + 1, limit, f);
            }
        }
    }
}
fn strip_tags(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = String::with_capacity(s.len());
    let mut start = 0;
    let mut i = 0;
    while i + 5 <= b.len() {
        if b[i] == b'@'
            && b[i + 4] == b'@'
            && b[i + 1..i + 4]
                .iter()
                .all(|x| x.is_ascii_alphanumeric() || *x == b'_')
        {
            out.push_str(&s[start..i]);
            i += 5;
            start = i;
        } else {
            i += 1;
        }
    }
    out.push_str(&s[start..]);
    out
}
fn normalized(s: &str) -> String {
    strip_tags(s)
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}
fn label(c: &Character, cat: &Catalog, w: &Component) -> String {
    let s = normalized(widget_text(c, cat, w));
    if s.is_empty() {
        normalized(cat.text(w.button_text))
    } else {
        s
    }
}

pub(crate) fn dialog(c: &Character, cat: &Catalog, username: &str) -> Value {
    let open = c.ui.chat != -1;
    let mut options = Vec::new();
    let mut components = Vec::new();
    let mut page = std::collections::hash_map::DefaultHasher::new();
    username.hash(&mut page);
    c.ui.instance.hash(&mut page);
    c.ui.dialog_generation.hash(&mut page);
    c.ui.resumed_pause.hash(&mut page);
    visit(cat, c.ui.chat, 0, 10, &mut |w, _| {
        let t = widget_text(c, cat, w);
        let button = cat.text(w.button_text);
        let edits =
            c.ui.overrides
                .get(&(w.id as u16))
                .map_or(0, |x| x.dialog_revision);
        (w.id, t, button, w.button_kind, hidden(c, w), edits).hash(&mut page);
        components.push(
            json!({"id":w.id,"type":w.kind,"buttonType":w.button_kind,"option":button,"text":t}),
        );
        if matches!(w.button_kind, 1 | 6) && !button.is_empty() {
            options.push(json!({"index":options.len()+1,"text":label(c,cat,w),"componentId":w.id,"buttonType":w.button_kind}));
        }
        true
    });
    let populated = !components.is_empty();
    let mut v = json!({"isOpen":open,"isWaiting":c.ui.resumed_pause,"options":options,"allComponents":components});
    if populated {
        v["pageId"] = json!(format!("{:016x}", page.finish()));
    }
    v
}
fn model_id(c: &Character, w: &Component) -> Option<i32> {
    if w.kind != 6 {
        return None;
    }
    let id =
        c.ui.overrides
            .get(&(w.id as u16))
            .and_then(|o| o.model)
            .map_or(w.model_id, |(_, id)| i32::from(id));
    (id > 0).then_some(id)
}

fn interface(c: &Character, cat: &Catalog) -> Value {
    let mut models = Vec::new();
    let id = c.ui.main;
    let mut options = Vec::new();
    let mut lines = Vec::new();
    visit(cat, id, 0, 10, &mut |w, _| {
        if w.kind == 0 && hidden(c, w) {
            return false;
        }
        let model = model_id(c, w);
        if let Some(id) = model {
            models.push(json!({"componentId":w.id,"modelId":id}));
        }
        if matches!(w.button_kind, 1 | 2 | 5) && w.width > 0 && w.height > 0 {
            let mut title = label(c, cat, w);
            if let Some(id) = model {
                if title.is_empty() {
                    title = format!("Model {id}");
                }
                options.push(
                    json!({"index":options.len()+1,"text":title,"componentId":w.id,"modelId":id}),
                );
            } else if !title.is_empty() {
                options.push(json!({"index":options.len()+1,"text":title,"componentId":w.id}));
            }
        }
        true
    });
    visit(cat, id, 0, 6, &mut |w, depth| {
        lines.push(format!(
            "{}#{} type={} btn={} text={}{}",
            "  ".repeat(depth),
            w.id,
            w.kind,
            w.button_kind,
            json!(normalized(widget_text(c, cat, w))),
            model_id(c, w)
                .map(|id| format!(" model={id}"))
                .unwrap_or_default()
        ));
        true
    });
    let mut state = json!({"isOpen":id!=-1,"interfaceId":id,"options":options,"debugInfo":lines});
    if !models.is_empty() {
        state["models"] = Value::Array(models);
    }
    state
}
fn trade(c: &Character, cat: &Catalog) -> Value {
    let open = matches!(c.ui.main, 3323 | 3443);
    let offer = c.ui.main == 3323;
    let mut state = json!({"isOpen":open,"screen":null,"partner":null,"myOffer":[],"theirOffer":[],"myAccepted":false,"partnerAccepted":false});
    if !open {
        return state;
    }
    let compact = |id: u16| {
        c.project_inventory(id, cat)
            .into_iter()
            .map(|v| json!({"slot":v["slot"],"id":v["id"],"name":v["name"],"count":v["count"]}))
            .collect::<Vec<_>>()
    };
    let side = |offer_id, a, b| {
        if offer {
            return compact(offer_id);
        }
        let first = compact(a);
        if first.is_empty() {
            compact(b)
        } else {
            first
        }
    };
    state["myOffer"] = json!(side(3415, 3542, 3538));
    state["theirOffer"] = json!(side(3416, 3532, 3539));
    let partner = text(c, cat, 3417);
    if partner
        .get(..13)
        .is_some_and(|v| v.eq_ignore_ascii_case("Trading With:"))
    {
        let name = partner[13..].trim();
        if !name.is_empty() {
            state["partner"] = json!(name);
        }
    }
    let status = text(c, cat, if offer { 3431 } else { 3535 }).to_ascii_lowercase();
    state["myAccepted"] = json!(status.contains("waiting for other player"));
    state["partnerAccepted"] = json!(status.contains("other player has accepted"));
    state["screen"] = json!(if offer { "offer" } else { "confirm" });
    state
}
fn shop(c: &Character, cat: &Catalog) -> Value {
    if c.ui.main != 3824 {
        return json!({"isOpen":false,"title":"","shopItems":[],"playerItems":[]});
    }
    let get = |id, default| {
        let v = var(c, id);
        if v == 0 {
            default
        } else {
            v
        }
    };
    let (buy, sell, haggle) = (get(127, 60), get(128, 100), get(129, 10));
    let project = |id| {
        c.project_inventory(id,cat).into_iter().map(|v|{
            let obj=v["id"].as_u64().and_then(|id|cat.items.get(id as usize));let cost=obj.map(|x|x.cost).filter(|&x|x!=0).unwrap_or(1) as i64;
            let price=|multiplier:i32|cost*i64::from(multiplier.max(100))/1000;
            json!({"slot":v["slot"],"id":v["id"],"name":v["name"],"count":v["count"],"baseCost":cost,"buyPrice":price(sell).max(1),"sellPrice":price(buy)})
        }).collect::<Vec<_>>()
    };
    json!({"isOpen":true,"title":text(c,cat,3901),"shopConfig":{"buyMultiplier":buy,"sellMultiplier":sell,"haggle":haggle},
        "shopItems":project(3900),"playerItems":project(3823)})
}
fn quests_ge(c: &Character, cat: &Catalog, out: &mut Value) {
    if c.ui.icons[2] == 638 {
        let mut quests = serde_json::Map::new();
        if let Some(list) = cat.component(639) {
            for child in &list.children {
                let Some(w) = cat.component(child[0]) else {
                    continue;
                };
                if w.kind != 4 || w.button_kind != 1 {
                    continue;
                }
                let color =
                    c.ui.overrides
                        .get(&(w.id as u16))
                        .and_then(|s| s.colour)
                        .unwrap_or(w.colour);
                let progress = match color {
                    0xf80000 => "not-started",
                    0xf8f800 => "in-progress",
                    0x00f800 => "complete",
                    _ => continue,
                };
                quests.insert(w.id.to_string(), json!(progress));
            }
        }
        if !quests.is_empty() {
            out["questJournal"] = Value::Object(quests);
            out["questPoints"] = json!(var(c, 101));
        }
    }
    if c.ui.main == 8134 && !text(c, cat, 8144).is_empty() {
        let lines = (8145..=8195)
            .map(|id| text(c, cat, id))
            .filter(|t| !t.is_empty())
            .collect::<Vec<_>>();
        out["openQuestJournal"] = json!({"title":text(c,cat,8144),"text":lines.join(" ")});
    }
    let mut ge = Value::Null;
    visit(cat, c.ui.main, 0, 12, &mut |w, _| {
        if w.client_code == 30403 && ge.is_null() {
            if let Ok(data) = serde_json::from_str::<Value>(widget_text(c, cat, w)) {
                if data["isOpen"] == true
                    && ["session", "revision", "actionRevision"].iter().all(|k| {
                        data[*k]
                            .as_i64()
                            .is_some_and(|v| v.unsigned_abs() < 1 << 53)
                    })
                    && data["offers"].is_array()
                    && !data["controls"].is_null()
                {
                    ge = data;
                }
            }
        }
        ge.is_null()
    });
    out["ge"] = ge;
}
fn combat_style(c: &Character, cat: &Catalog) -> Value {
    let tab = c.ui.icons[0];
    let known = cat.combat_styles.get(&tab);
    let rows = if let Some(styles) = known {
        styles.to_vec()
    } else {
        let mut ids = BTreeSet::new();
        visit(cat, tab, 0, 3, &mut |w, depth| {
            if depth > 0 && w.button_kind == 5 {
                if let Some(id) = w.script_operand.first() {
                    ids.insert(*id);
                }
            }
            true
        });
        ids.into_iter().map(|id|json!({"index":id,"name":format!("Style {id}"),"type":"Unknown","trainsSkills":[],"damageType":"Unknown"})).collect()
    };
    let mut index = var(c, 43).max(0);
    if !rows.is_empty() {
        index = index.min(rows.len() as i32 - 1);
    }
    // The patch can omit equipment, but style and tab can change independently.
    let weapon = c.inventory_id(1688, 3).map_or("Unarmed", |id| {
        cat.items
            .get(usize::from(id))
            .map(|item| cat.text(item.name))
            .filter(|s| !s.is_empty())
            .unwrap_or("Unknown")
    });
    json!({"currentStyle":index,"weaponName":weapon,"styles":rows,"tabInterfaceId":tab,"known":known.is_some()})
}

pub fn bank_items(c: &Character, cat: &Catalog) -> Value {
    Value::Array(c.bank_items(cat))
}

pub fn collect(
    c: &mut Character,
    s: &mut Scene,
    cat: &Catalog,
    username: &str,
    tick: u32,
    mut previous: Option<&mut Value>,
    clock: &mut crate::runtime::ProjectionClock,
) -> Value {
    let incremental = previous.is_some();
    s.publication.revision += 1;
    let rev = s.publication.revision;
    let mut out = c.project_character(s, cat, tick, rev, previous.as_deref_mut());
    clock.finish(crate::runtime::Stage::Character);
    let Value::Object(surrounding) = s.nearby(cat, previous, c, clock) else {
        unreachable!()
    };
    let fields = out
        .as_object_mut()
        .expect("character projection is an object");
    fields.extend(surrounding);
    insert_ui(&mut s.publication, c, cat, username, fields);
    out["tick"] = json!(tick);
    out["revision"] = json!(rev);
    out["combatTargetTelemetryVersion"] = json!(2);
    out["inGame"] = json!(s.has_local_player);
    out["modalOpen"] = json!(c.ui.main != -1);
    out["modalInterface"] = json!(c.ui.main);
    out["menuActions"] = json!([]);
    // Closed windows have constant payloads. Open windows also depend on
    // component overrides and both sides of each inventory exchange.
    let p = &mut s.publication;
    let shop_key = if c.ui.main == 3824 {
        (
            c.ui.main,
            c.ui.component_revision,
            c.offer_revision,
            [var(c, 127), var(c, 128), var(c, 129)],
        )
    } else {
        (-1, 0, 0, [0; 3])
    };
    if p.shop_key.replace(shop_key) != Some(shop_key) || !incremental {
        out["shop"] = shop(c, cat);
    }
    let trade_key = if matches!(c.ui.main, 3323 | 3443) {
        (c.ui.main, c.ui.component_revision, c.offer_revision)
    } else {
        (-1, 0, 0)
    };
    if p.trade_key.replace(trade_key) != Some(trade_key) || !incremental {
        out["trade"] = trade(c, cat);
    }
    let style = (c.ui.icons[0], var(c, 43), c.inventory_id(1688, 3));
    if p.combat_key.replace(style) != Some(style) || !incremental {
        out["combatStyle"] = combat_style(c, cat);
    }
    let (_, prayer_max, prayer) = c.skill(5);
    let mut active = [false; 15];
    for (i, [_, id]) in cat.prayers.iter().take(15).enumerate() {
        active[i] = var(c, *id) == 1;
    }
    let prayers = (prayer, prayer_max, active);
    if p.prayer_key.replace(prayers) != Some(prayers) || !incremental {
        out["prayers"] =
            json!({"prayerPoints":prayer,"prayerLevel":prayer_max,"activePrayers":active});
    }
    out["barrows"] = json!({"layout":var(c, 452),"kills":var(c, 453)});
    out["isSkulled"] = json!(var(c, 78) > 0);
    out["autoRetaliateEnabled"] = json!(var(c, 172) == 0);
    out["specialEnergy"] = json!(var(c, 300).div_euclid(10));
    out["specialActive"] = json!(var(c, 301) == 1);
    let new_dialog = if c.ui.chat != -1 && s.publication.last_dialog != Some(c.ui.chat) {
        dialog_text(c, s, cat)
    } else {
        Vec::new()
    };
    let p = &mut s.publication;
    let tile = (s.local_x, s.local_z);
    if p.last_tick != Some(tick) {
        if p.last_tick.is_some() && c.map_unsets > p.flag_count {
            p.flag_tick = Some(tick);
            if p.tile == tile {
                p.rejects += c.map_unsets - p.flag_count;
                p.reject_tick = Some(tick);
            }
        }
        p.last_tick = Some(tick);
        p.flag_count = c.map_unsets;
        p.tile = tile;
    }
    out["opFeedback"] = json!({"mapFlagUnsetCount":c.map_unsets,"lastMapFlagUnsetTick":p.flag_tick.map_or(-1,i64::from),
          "opRejectedCount":p.rejects,"lastOpRejectedTick":p.reject_tick.map_or(-1,i64::from)});
    let history: Vec<_> = p
        .history
        .iter_mut()
        .map(|(id, text, observation)| {
            let (t, rev) = *observation.get_or_insert((tick, rev));
            json!({"tick":t,"observationId":rev,"text":text,"interfaceId":id})
        })
        .collect();
    out["recentDialogs"] = Value::Array(history);
    if !new_dialog.is_empty() {
        p.last_dialog = Some(c.ui.chat);
        p.history.push_front((c.ui.chat, new_dialog, None));
        p.history.truncate(20);
    }
    out
}

fn dialog_text(c: &Character, s: &Scene, cat: &Catalog) -> Vec<String> {
    let mut lines = Vec::new();
    visit(cat, c.ui.chat, 0, 10, &mut |w, _| {
        if w.kind == 4 {
            let mut t = widget_text(c, cat, w).to_string();
            for i in 0..5 {
                let key = format!("%{}", i + 1);
                if t.contains(&key) {
                    let v = if_var(c, s, cat, w, i);
                    t = t.replace(
                        &key,
                        &if v < 999999999 {
                            v.to_string()
                        } else {
                            "*".into()
                        },
                    );
                }
            }
            let t = t.trim();
            if !t.is_empty()
                && t != "Please wait..."
                && t != "Click here to continue"
                && !t.starts_with("Select an Option")
            {
                let clean = strip_tags(t);
                if !clean.is_empty() {
                    lines.push(clean);
                }
            }
        }
        true
    });
    lines
}
fn if_var(c: &Character, s: &Scene, cat: &Catalog, w: &Component, index: usize) -> i32 {
    let Some(script) = w.scripts.get(index) else {
        return -2;
    };
    let mut words = script.iter().copied();
    let mut acc = 0i32;
    let mut arithmetic = 0;
    (|| -> Option<i32> {
        loop {
            let op = words.next()?;
            let reg = match op {
                0 => return Some(acc),
                1..=3 | 6 => {
                    let id = usize::try_from(words.next()?).ok()?;
                    if id >= 25 {
                        return None;
                    }
                    let (xp, base, eff) = c.skill(id);
                    match op {
                        1 => i32::from(eff),
                        2 => i32::from(base),
                        3 => xp,
                        _ => {
                            (1..=i32::from(base))
                                .map(|v| (v as f64 + 300.0 * 2f64.powf(v as f64 / 10.0)) as i32)
                                .sum::<i32>()
                                / 4
                        }
                    }
                }
                4 | 10 => {
                    let inv = words.next()? as u16;
                    let id = words.next()?;
                    if id < 0 || id as usize + 1 >= cat.items.len() {
                        0
                    } else {
                        let entries = c.inventory(inv);
                        let mut relevant = entries.iter().filter(|v| v[1] == id);
                        if op == 4 {
                            relevant.map(|v| v[2].as_i64().unwrap_or(0) as i32).sum()
                        } else if relevant.next().is_some() {
                            999999999
                        } else {
                            0
                        }
                    }
                }
                5 => var(c, words.next()? as u16),
                7 => var(c, words.next()? as u16).wrapping_mul(100) / 46875,
                8 => crate::state::appearance_identity(&s.local_entity.appearance)
                    .map_or(0, |p| i32::from(p.1)),
                9 => (0..=17)
                    .chain([20])
                    .map(|id| i32::from(c.skill(id).1))
                    .sum(),
                11 => c.energy.into(),
                12 => c.weight.into(),
                13 => {
                    let v = var(c, words.next()? as u16);
                    (v & (1i32.wrapping_shl(words.next()? as u32)) != 0) as i32
                }
                14 => {
                    let &[base, start, end] = cat.varbits.get(words.next()? as usize)?;
                    let n = end - start + 1;
                    if !(1..=32).contains(&n) {
                        return None;
                    }
                    ((var(c, base as u16) as u32 >> start) & (u32::MAX >> (32 - n))) as i32
                }
                15..=17 => {
                    arithmetic = op - 14;
                    continue;
                }
                18 => s.base_x + s.local_x,
                19 => s.base_z + s.local_z,
                20 => words.next()?,
                _ => 0,
            };
            acc = match arithmetic {
                1 => acc.wrapping_sub(reg),
                2 if reg != 0 => acc.wrapping_div(reg),
                2 => acc,
                3 => acc.wrapping_mul(reg),
                _ => acc.wrapping_add(reg),
            };
            arithmetic = 0;
        }
    })()
    .unwrap_or(-1)
}

#[cfg(test)]
#[path = "../integration/sdk-projection.rs"]
mod sdk_projection_tests;
