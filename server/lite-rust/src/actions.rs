//! SDK action validation and RS289 packet encoding. The connection applies ISAAC and framing.
use crate::{catalog::Catalog, state::Character, world::Scene};
use serde_json::{json, Value};
#[path = "action_chat.rs"]
mod chat;
#[path = "action_result.rs"]
mod result;
#[path = "action_ui.rs"]
mod ui;

type Packet = (u8, Vec<u8>);
const INVENTORY: u16 = 3214;
const EQUIPMENT: u16 = 1688;
const HELD: [u8; 5] = [76, 177, 40, 191, 79];
const INV: [u8; 5] = [44, 111, 124, 248, 227];
const NPC: [u8; 5] = [252, 21, 178, 30, 247];
const PLAYER: [u8; 5] = [220, 51, 13, 189, 69];
const GROUND: [u8; 5] = [97, 4, 110, 147, 22];
const LOC: [u8; 5] = [10, 45, 196, 53, 126];

#[derive(Default)]
pub struct ActionState {
    pub username: String,
    design: [u8; 13],
}
pub struct Outcome {
    pub result: Value,
    pub packets: Vec<Packet>,
}
impl Outcome {
    fn ok(message: impl Into<String>, packets: Vec<Packet>) -> Self {
        Self {
            result: json!({"success":true,"message":message.into(),"phase":"dispatch"}),
            packets,
        }
    }
    fn reject(reason: &str, message: impl Into<String>) -> Self {
        Self {
            result: json!({"success":false,"message":message.into(),"phase":"validation","reason":reason}),
            packets: vec![],
        }
    }
    fn routed(
        message: String,
        route: Option<Vec<u8>>,
        interaction: Packet,
        report_route: bool,
    ) -> Self {
        let routed = route.is_some();
        let mut packets: Vec<_> = route
            .filter(|v| !v.is_empty())
            .map(|bytes| (67, bytes))
            .into_iter()
            .collect();
        packets.push(interaction);
        let mut out = Self::ok(message, packets);
        if report_route && !routed {
            let message = out.result["message"]
                .as_str()
                .unwrap_or_default()
                .to_owned();
            out.result["message"] = json!(format!("{message} (unrouted - ap-range attempt)"));
            out.result["data"] = json!({"routed":false});
        }
        out
    }
}
type ActionResult = Result<Outcome, Outcome>;
fn reject(reason: &str) -> Outcome {
    Outcome::reject(reason, reason.replace('_', " "))
}
fn number(a: &Value, key: &str) -> Result<i32, Outcome> {
    a[key]
        .as_i64()
        .and_then(|v| i32::try_from(v).ok())
        .ok_or_else(|| Outcome::reject("invalid_target", format!("Invalid {key}")))
}
fn word(a: &Value, key: &str) -> Result<u16, Outcome> {
    u16::try_from(number(a, key)?)
        .map_err(|_| Outcome::reject("invalid_target", format!("Invalid {key}")))
}
fn optional_word(a: &Value, key: &str, default: u16) -> Result<u16, Outcome> {
    if a.get(key).is_some() {
        word(a, key)
    } else {
        Ok(default)
    }
}
fn option(a: &Value, default: Option<u16>) -> Result<usize, Outcome> {
    let index = match default {
        Some(n) => optional_word(a, "optionIndex", n)?,
        None => word(a, "optionIndex")?,
    };
    if (1..=5).contains(&index) {
        Ok(usize::from(index - 1))
    } else {
        Err(reject("invalid_option"))
    }
}
fn packet(opcode: u8, fields: &[u16]) -> Packet {
    (
        opcode,
        fields.iter().flat_map(|n| n.to_be_bytes()).collect(),
    )
}
fn item(c: &Character, component: u16, slot: u16) -> Result<u16, Outcome> {
    c.inventory_id(component, slot)
        .filter(|&id| id != 0)
        .ok_or_else(|| reject("item_not_found"))
}
fn inventory(a: &Value, t: &str, c: &mut Character) -> ActionResult {
    let out = match t {
        "useItemOnItem" => {
            let src = word(a, "sourceSlot")?;
            let dst = word(a, "targetSlot")?;
            packet(
                200,
                &[
                    item(c, INVENTORY, dst)?,
                    dst,
                    INVENTORY,
                    item(c, INVENTORY, src)?,
                    src,
                    INVENTORY,
                ],
            )
        }
        "spellOnItem" => {
            let slot = word(a, "slot")?;
            packet(
                112,
                &[
                    item(c, INVENTORY, slot)?,
                    slot,
                    INVENTORY,
                    word(a, "spellComponent")?,
                ],
            )
        }
        "shopBuy" | "shopSell" | "bankWithdraw" | "bankDeposit" => {
            let slot = word(a, "slot")?;
            let amount = if a.get("amount").is_some() {
                number(a, "amount")?
            } else {
                1
            };
            let (component, index) = match t {
                "shopBuy" | "shopSell" => {
                    if c.ui.main != 3824 {
                        return Err(reject("shop_not_open"));
                    }
                    (
                        if t == "shopBuy" { 3900 } else { 3823 },
                        if amount >= 10 {
                            3
                        } else if amount == 5 {
                            2
                        } else {
                            1
                        },
                    )
                }
                _ => {
                    let op = match amount {
                        1 => 0,
                        5 => 1,
                        10 => 2,
                        -1 | i32::MAX => 3,
                        _ => 4,
                    };
                    (if t == "bankWithdraw" { 5382 } else { 2006 }, op)
                }
            };
            let op = packet(INV[index], &[item(c, component, slot)?, slot, component]);
            if index == 4 && t.starts_with("bank") {
                // The runtime must wait for the server's numeric-prompt packet before replying.
                if c.ui.dialog_input {
                    c.ui.dialog_input = false;
                    return Ok(Outcome::ok(
                        t,
                        vec![op, (180, amount.to_be_bytes().to_vec())],
                    ));
                }
                let mut out = Outcome::ok(t, vec![op]);
                out.result["awaitCount"] = json!(amount);
                return Ok(out);
            }
            op
        }
        _ => {
            let slot = optional_word(a, "slot", 0)?;
            let component = match t {
                "useEquipmentItem" => EQUIPMENT,
                "clickComponentWithOption" => word(a, "componentId")?,
                "useInventoryItem" => optional_word(a, "interfaceId", INVENTORY)?,
                _ => INVENTORY,
            };
            let index = if t == "dropItem" {
                4
            } else {
                option(
                    a,
                    if t == "useInventoryItem" {
                        None
                    } else {
                        Some(1)
                    },
                )?
            };
            let held = component == INVENTORY && matches!(t, "useInventoryItem" | "dropItem");
            let id = if held || t == "useEquipmentItem" {
                item(c, component, slot)?
            } else {
                c.inventory_id(component, slot).unwrap_or(0)
            };
            packet(
                (if held { HELD } else { INV })[index],
                &[id, slot, component],
            )
        }
    };
    Ok(Outcome::ok(t, vec![out]))
}
fn target(a: &Value, t: &str, c: &Character, s: &mut Scene, cat: Option<&Catalog>) -> ActionResult {
    let (opcode, fields, route, report) = if matches!(
        t,
        "interactNpc"
            | "talkToNpc"
            | "spellOnNpc"
            | "useItemOnNpc"
            | "interactPlayer"
            | "spellOnPlayer"
    ) {
        let player = t.ends_with("Player");
        let id = word(a, if player { "playerIndex" } else { "npcIndex" })?;
        let e = (if player { &s.players } else { &s.npcs })
            .get(&id)
            .ok_or_else(|| reject("target_not_found"))?;
        let (x, z) = (e.x, e.z);
        let mut size = 1;
        let (op, fields) = match t {
            "spellOnNpc" | "spellOnPlayer" => (
                if player { 138 } else { 108 },
                vec![id, word(a, "spellComponent")?],
            ),
            "useItemOnNpc" => {
                let slot = word(a, "itemSlot")?;
                (160, vec![id, item(c, INVENTORY, slot)?, slot, INVENTORY])
            }
            "interactPlayer" => (PLAYER[option(a, None)?], vec![id]),
            _ => {
                size = cat
                    .and_then(|v| v.npcs.get(e.kind as usize))
                    .map_or(1, |n| n.size.max(1));
                (
                    NPC[if t == "talkToNpc" {
                        0
                    } else {
                        option(a, None)?
                    }],
                    vec![id],
                )
            }
        };
        let route = if player && t == "interactPlayer" && a["approach"] == false {
            None
        } else {
            s.interaction_route(x, z, (0, 0, size, size, 0))
        };
        (op, fields, route, !t.starts_with("spell"))
    } else {
        let (x, z) = (word(a, "x")?, word(a, "z")?);
        if !s.contains_tile(x.into(), z.into()) {
            return Err(reject("out_of_scene"));
        }
        let loc = t.ends_with("Loc");
        let id = word(a, if loc { "locId" } else { "itemId" })?;
        let mut fields = vec![x, z, id];
        let op = match t {
            "spellOnLoc" | "spellOnGroundItem" => {
                fields.push(word(a, "spellComponent")?);
                if loc {
                    218
                } else {
                    241
                }
            }
            "useItemOnLoc" => {
                let slot = word(a, "itemSlot")?;
                fields.extend([item(c, INVENTORY, slot)?, slot, INVENTORY]);
                184
            }
            "interactLoc" => LOC[option(a, None)?],
            "pickupItem" => GROUND[2],
            _ => GROUND[option(a, None)?],
        };
        let route = if loc {
            let rule = s
                .loc_route_rule(x.into(), z.into(), id.into(), cat)
                .ok_or_else(|| reject("invalid_target"))?;
            s.interaction_route(x.into(), z.into(), rule)
        } else if t == "spellOnGroundItem" {
            None
        } else {
            s.interaction_route(x.into(), z.into(), (0, 0, 0, 0, 0))
                .or_else(|| s.interaction_route(x.into(), z.into(), (0, 0, 1, 1, 0)))
        };
        (op, fields, route, t != "spellOnGroundItem")
    };
    Ok(Outcome::routed(
        t.into(),
        route,
        packet(opcode, &fields),
        report,
    ))
}
pub fn execute(
    a: &Value,
    c: &mut Character,
    s: &mut Scene,
    cat: Option<&Catalog>,
    state: &mut ActionState,
) -> Outcome {
    let result = (|| -> ActionResult {
        let t = a["type"].as_str().ok_or_else(|| reject("invalid_action"))?;
        if t == "none" || t == "wait" {
            return Ok(Outcome::ok(t, vec![]));
        }
        if c.pid < 0 {
            return Err(reject("not_in_game"));
        }
        match t {
            "walkTo" => {
                let x = number(a, "x")?;
                let z = number(a, "z")?;
                let clamped_x = x.clamp(s.base_x + 1, s.base_x + 102);
                let clamped_z = z.clamp(s.base_z + 1, s.base_z + 102);
                let outside = (x, z) != (clamped_x, clamped_z);
                let route=s.walk_to_world(clamped_x,clamped_z,a["running"].as_bool().unwrap_or(true))
                    .ok_or_else(|| if outside {Outcome::reject("out_of_range",format!("({x}, {z}) is outside the current build area and no path leads toward its edge"))}else{Outcome::reject("client_rejected","Failed to walk")})?;
                let mut out = Outcome::ok(
                    format!("Walking to ({x}, {z})"),
                    if route.is_empty() {
                        vec![]
                    } else {
                        vec![(234, route)]
                    },
                );
                if outside {
                    out.result["data"] = json!({"outOfRange":true});
                    out.result["message"]=json!(format!("Walking toward ({x}, {z}) - outside the current build area, this is a leg to the scene edge"));
                }
                Ok(out)
            }
            "useInventoryItem"
            | "dropItem"
            | "useEquipmentItem"
            | "useItemOnItem"
            | "spellOnItem"
            | "clickComponentWithOption"
            | "shopBuy"
            | "shopSell"
            | "bankDeposit"
            | "bankWithdraw" => inventory(a, t, c),
            "talkToNpc" | "interactNpc" | "interactPlayer" | "interactLoc" | "pickupItem"
            | "interactGroundItem" | "useItemOnLoc" | "useItemOnNpc" | "spellOnNpc"
            | "spellOnPlayer" | "spellOnLoc" | "spellOnGroundItem" => target(a, t, c, s, cat),
            "say" | "privateMessage" => chat::send(a, t, c, &s.local_entity.appearance),
            "scanGroundItems" | "scanNearbyLocs" => {
                let radius = if a.get("radius").is_some() {
                    number(a, "radius")?
                } else {
                    15
                };
                let cat = cat.ok_or_else(|| reject("missing_catalog"))?;
                let data = if t == "scanGroundItems" {
                    s.scan_ground(cat, radius)
                } else {
                    s.scan_locs(c, cat, radius)
                };
                let mut out = Outcome::ok(t, vec![]);
                out.result["data"] = json!(data);
                Ok(out)
            }
            _ => ui::execute(a, t, c, cat, state),
        }
    })();
    result::complete(a, result.unwrap_or_else(|error| error))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{state::InterfaceDefs, wire::SessionWire, world::SharedWorld};
    use std::{path::PathBuf, sync::Arc};

    fn unhex(s: &str) -> Vec<u8> {
        (0..s.len())
            .step_by(2)
            .map(|i| u8::from_str_radix(&s[i..i + 2], 16).unwrap())
            .collect()
    }
    // Regenerate the fixture with integration/action-oracle.ts and the same cache.
    #[test]
    #[ignore = "requires the matching production-format game cache; set RS_SDK_PARITY_CACHE"]
    fn sdk_actions_match_stock_client_wire() {
        let path = PathBuf::from(
            std::env::var_os("RS_SDK_PARITY_CACHE").expect("Set RS_SDK_PARITY_CACHE"),
        );
        let catalog = Catalog::load(&path).unwrap();
        let mut scene = Scene::new(
            Arc::new(SharedWorld::load(&path).unwrap()),
            Arc::clone(&catalog.animations),
        );
        let mut character = Character::new(Arc::new(InterfaceDefs::load(&path).unwrap()));
        let mut state = ActionState {
            username: "oracle".into(),
            ..ActionState::default()
        };
        let reference =
            PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("integration/action-oracle.ts");
        let output =
            std::process::Command::new(std::env::var_os("BUN").unwrap_or_else(|| "bun".into()))
                .arg(reference)
                .arg(&path)
                .output()
                .expect("run original Bun action executor");
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        let rows: Value = serde_json::from_slice(&output.stdout).unwrap();
        let mut encoder = SessionWire::new([100, 200, 300, 400]);
        let mut failures = Vec::new();
        for (index, row) in rows["rows"].as_array().unwrap().iter().enumerate() {
            for frame in row["before"].as_array().unwrap() {
                let opcode = frame[0].as_u64().unwrap() as u8;
                let body = unhex(frame[1].as_str().unwrap());
                if !scene.packet(opcode, &body, character.pid).unwrap() {
                    assert!(
                        character.handle(opcode, &body).unwrap(),
                        "unhandled oracle setup {opcode}"
                    );
                }
            }
            let outcome = execute(
                &row["action"],
                &mut character,
                &mut scene,
                Some(&catalog),
                &mut state,
            );
            let mut actual = Vec::new();
            for (opcode, body) in outcome.packets {
                let mut frame = encoder.encode(opcode, &body).unwrap();
                // Stock writer's Packet has no cipher. Keep the real native frame's size prefixes.
                frame[0] = opcode;
                actual.extend(frame);
            }
            let expected = unhex(row["bytes"].as_str().unwrap());
            if actual != expected
                || ["success", "message", "phase", "reason"]
                    .iter()
                    .any(|k| outcome.result[*k] != row[*k])
            {
                failures.push(format!(
                    "#{index} {} => {:?}, expected {:?}; result {}",
                    row["action"],
                    actual,
                    expected,
                    format!("{} expected {}", outcome.result, row)
                ));
            }
        }
        assert!(failures.is_empty(), "{}", failures.join("\n"));
    }
}
