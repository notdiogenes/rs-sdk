use super::*;
use crate::catalog::Component;

fn find_component<'a>(
    cat: &'a Catalog,
    root: i32,
    depth: u8,
    predicate: &impl Fn(&Component) -> bool,
    descend: &impl Fn(&Component) -> bool,
) -> Option<&'a Component> {
    let part = cat.component(root)?;
    if !descend(part) {
        return None;
    }
    if predicate(part) {
        return Some(part);
    }
    if depth == 0 {
        return None;
    }
    part.children
        .iter()
        .find_map(|child| find_component(cat, child[0], depth - 1, predicate, descend))
}
fn hidden(c: &Character, part: &Component) -> bool {
    c.ui.overrides
        .get(&(part.id as u16))
        .and_then(|v| v.hidden)
        .unwrap_or(part.hidden)
}
fn visible(c: &Character, cat: &Catalog, code: i32) -> Option<u16> {
    find_component(
        cat,
        c.ui.main,
        12,
        &|part| part.client_code == code,
        &|part| part.kind != 0 || !hidden(c, part),
    )
    .map(|p| p.id as u16)
}
fn market(query: &str, item: u16) -> Result<Packet, Outcome> {
    if query.len() > 48
        || !query
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b" '()*-".contains(&b))
    {
        return Err(reject("invalid_query"));
    }
    let mut data = query.as_bytes().to_vec();
    data.push(10);
    data.extend(item.to_be_bytes());
    Ok((243, data))
}
fn click(c: &Character, cat: Option<&Catalog>, id: u16) -> Result<Packet, Outcome> {
    if let Some(cat) = cat {
        let code = cat
            .component(id.into())
            .map(|part| part.client_code)
            .unwrap_or(-1);
        if (30410..30422).contains(&code) && visible(c, cat, 30400).is_some() {
            if let (Some(icon), Some(ack)) = (
                visible(c, cat, 30440 + code - 30410),
                visible(c, cat, 30402),
            ) {
                if let Some(id) = c.inventory_id(icon, 0).filter(|v| *v > 0) {
                    let text =
                        c.ui.overrides
                            .get(&ack)
                            .and_then(|v| v.text.as_deref())
                            .or_else(|| cat.component(ack.into()).map(|p| cat.text(p.text)))
                            .unwrap_or("");
                    return market(text, id);
                }
            }
        }
    }
    Ok(packet(86, &[id]))
}
fn dialog(a: &Value, c: &mut Character, cat: &Catalog, state: &mut ActionState) -> ActionResult {
    let snapshot = crate::sdk_state::dialog(c, cat, &state.username);
    let options = snapshot["options"]
        .as_array()
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    let index = optional_word(a, "optionIndex", 0)?;
    let selected = options
        .iter()
        .find(|o| o["index"].as_u64() == Some(index.into()));
    if let Some(guard) = a.get("guard") {
        if guard["pageId"].as_str().is_none()
            || guard["pageId"] != snapshot["pageId"]
            || selected.and_then(|o| o["componentId"].as_u64()) != guard["componentId"].as_u64()
            || selected.is_none()
        {
            return Err(reject("stale_dialog"));
        }
    }
    if c.ui.chat < 0 {
        return Err(reject("dialog_not_open"));
    }
    let cont = index == 0 || selected.is_some_and(|o| o["buttonType"].as_i64() == Some(6));
    let id = if index == 0 {
        c.ui.chat as u16
    } else {
        selected
            .and_then(|o| o["componentId"].as_u64())
            .and_then(|v| u16::try_from(v).ok())
            .ok_or_else(|| reject("invalid_option"))?
    };
    if cont {
        if c.ui.resumed_pause || options.iter().any(|v| v["buttonType"] == 1) {
            return Err(reject("client_rejected"));
        }
        c.ui.resumed_pause = true;
    }
    Ok(Outcome::ok(
        format!("Clicked dialog option {index}"),
        vec![packet(if cont { 166 } else { 86 }, &[id])],
    ))
}
fn special(a: &Value, c: &Character, cat: &Catalog) -> ActionResult {
    let on = a["on"].as_bool().ok_or_else(|| reject("invalid_option"))?;
    let energy = c.varps.get(&300).copied().unwrap_or(0) / 10;
    let active = c.varps.get(&301) == Some(&1);
    let mut data = json!({"specialEnergy":energy,"specialActive":active,"clicked":false});
    let no_click = |data: Value| {
        let mut out = Outcome::ok(
            if on {
                "Special attack is already on"
            } else {
                "Special attack is already off"
            },
            vec![],
        );
        out.result["phase"] = json!("validation");
        out.result["data"] = data;
        out
    };
    if !on && !active {
        return Ok(no_click(data));
    }
    let bar = find_component(
        cat,
        c.ui.icons[0],
        4,
        &|p| {
            let label = cat.text(p.button_text);
            label.contains("Special Attack") || label.contains("Specal Attack")
        },
        &|p| !hidden(c, p),
    );
    let Some(bar) = bar else {
        let mut out = Outcome::reject(
            "no_special_attack",
            "The equipped weapon has no special attack",
        );
        out.result["data"] = data;
        return Err(out);
    };
    let weapon = c.inventory_id(EQUIPMENT, 3).unwrap_or(0);
    let cost = match weapon {
        35 | 1377 => 100,
        805 => 10,
        859 | 861 => 35,
        1215 | 1231 | 1249 | 1263 | 1305 | 1434 | 3101 | 3176 => 25,
        3204 => 30,
        _ => 0,
    };
    if on && energy < cost {
        let mut out = Outcome::reject(
            "insufficient_energy",
            format!("Not enough special attack energy: have {energy}%, need {cost}%"),
        );
        data["needed"] = json!(cost);
        out.result["data"] = data;
        return Err(out);
    }
    if on && active {
        return Ok(no_click(data));
    }
    data["clicked"] = json!(true);
    data["instant"] = json!(matches!(weapon, 35 | 1377));
    data["needed"] = if cost > 0 { json!(cost) } else { Value::Null };
    let direction = if on { "on" } else { "off" };
    let unknown = if on && cost == 0 {
        ", cost unknown"
    } else {
        ""
    };
    let mut out = Outcome::ok(
        format!("Turning special attack {direction} (energy {energy}%{unknown})"),
        vec![packet(86, &[bar.id as u16])],
    );
    out.result["data"] = data;
    Ok(out)
}
pub(super) fn execute(
    a: &Value,
    t: &str,
    c: &mut Character,
    cat: Option<&Catalog>,
    state: &mut ActionState,
) -> ActionResult {
    let catalog = || cat.ok_or_else(|| reject("missing_catalog"));
    let packets = match t {
        "closeModal" => vec![packet(93, &[])],
        "closeShop" => {
            if c.ui.main != 3824 {
                return Err(reject("shop_not_open"));
            }
            vec![packet(93, &[])]
        }
        "submitCountDialog" => {
            let value = number(a, "value")?;
            if !c.ui.dialog_input {
                let mut out = Outcome::ok(t, vec![]);
                out.result["awaitCount"] = json!(value);
                return Ok(out);
            }
            c.ui.dialog_input = false;
            vec![(180, value.to_be_bytes().to_vec())]
        }
        "clickDialogOption" => return dialog(a, c, catalog()?, state),
        "clickComponent" => vec![click(c, cat, word(a, "componentId")?)?],
        "searchGE" => {
            if c.ui.dialog_input || visible(c, catalog()?, 30400).is_none() {
                return Err(reject("market_not_open"));
            }
            vec![market(
                a["query"].as_str().ok_or_else(|| reject("invalid_query"))?,
                0,
            )?]
        }
        "togglePrayer" => {
            let n = word(a, "prayerIndex")?;
            let entry = catalog()?
                .prayers
                .get(n as usize)
                .ok_or_else(|| reject("invalid_option"))?;
            vec![packet(86, &[entry[0]])]
        }
        "setTab" => {
            let index = word(a, "tabIndex")?;
            if index >= 14 {
                return Err(reject("invalid_option"));
            }
            c.ui.active_icon = index as u8;
            vec![]
        }
        "setCombatStyle" => {
            let style = number(a, "style")?;
            let button = find_component(
                catalog()?,
                c.ui.icons[0],
                4,
                &|p| p.button_kind == 5 && p.script_operand.first() == Some(&style),
                &|_| true,
            )
            .ok_or_else(|| reject("invalid_option"))?;
            vec![packet(86, &[button.id as u16])]
        }
        "setSpecialAttack" => return special(a, c, catalog()?),
        "randomizeCharacterDesign" => {
            let mut bytes = [0u8; 6];
            getrandom::fill(&mut bytes).map_err(|_| reject("randomization_failed"))?;
            state.design[0] = bytes[0] & 1;
            for (color, r) in state.design[8..].iter_mut().zip(&bytes[1..]) {
                *color = r % 10;
            }
            vec![]
        }
        "acceptCharacterDesign" => {
            let cat = catalog()?;
            let button = cat
                .interfaces
                .iter()
                .filter(|v| v.client_code == 326)
                .min_by_key(|p| {
                    if c.ui.main >= 0 && (p.parent == c.ui.main || p.id as i32 == c.ui.main) {
                        0
                    } else {
                        1
                    }
                })
                .ok_or_else(|| reject("target_not_found"))?;
            vec![(27, state.design.to_vec()), packet(86, &[button.id as u16])]
        }
        _ => {
            return Err(Outcome::reject(
                "unsupported_action",
                format!("Unknown action type {t}"),
            ))
        }
    };
    Ok(Outcome::ok(t, packets))
}
