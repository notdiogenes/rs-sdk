//! Keep the SDK-visible result envelope compatible with the original ActionExecutor.
use super::*;
pub(super) fn complete(a: &Value, mut out: Outcome) -> Outcome {
    let success = out.result["success"] == true;
    let t = a["type"].as_str().unwrap_or("");
    let reason = out.result["reason"].as_str().unwrap_or("").to_string();
    if reason == "stale_dialog" {
        out.result["message"] =
            json!("Dialogue changed before the click; read fresh state and choose again");
        return out;
    }
    if matches!(t, "say" | "privateMessage") {
        if let Some(v) = out.result.as_object_mut() {
            v.remove("phase");
        }
        if success && t == "say" && a["message"].as_str().is_some_and(|s| s.starts_with("::")) {
            out.result["message"] = json!(format!(
                "Said: {}",
                a["message"].as_str().unwrap_or_default()
            ));
        }
        return out;
    }
    let (ok, fail, interaction): (String, String, bool) = match t {
        "talkToNpc" => (
            format!("Talking to NPC #{}", a["npcIndex"]),
            "Failed to talk to NPC".into(),
            true,
        ),
        "interactNpc" => (
            format!("Interacting with NPC #{}", a["npcIndex"]),
            "Failed to interact with NPC".into(),
            true,
        ),
        "interactPlayer" => (
            format!("Interacting with player #{}", a["playerIndex"]),
            "Failed to interact with player".into(),
            true,
        ),
        "interactLoc" => (
            format!("Interacting with loc {}", a["locId"]),
            "Failed to interact with location".into(),
            true,
        ),
        "useInventoryItem" => (
            format!("Using inventory slot {}", a["slot"]),
            "Failed to use inventory item".into(),
            false,
        ),
        "dropItem" => (
            format!("Dropping item at slot {}", a["slot"]),
            "Failed to drop item".into(),
            false,
        ),
        "pickupItem" => (
            format!("Picking up item {}", a["itemId"]),
            "Failed to pickup item".into(),
            true,
        ),
        "clickDialogOption" => (
            format!("Clicked dialog option {}", a["optionIndex"]),
            "Failed to click dialog option".into(),
            false,
        ),
        "searchGE" => (
            "GE search dispatched".into(),
            "Open the GE catalogue before searching".into(),
            false,
        ),
        "clickComponent" => (
            format!("Clicked component {}", a["componentId"]),
            "Failed to click component".into(),
            false,
        ),
        "clickComponentWithOption" => (
            format!(
                "Clicked component {} option {} slot {}",
                a["componentId"],
                a["optionIndex"],
                a["slot"].as_u64().unwrap_or(0)
            ),
            "Failed to click component with option".into(),
            false,
        ),
        "useItemOnItem" => (
            format!("Using slot {} on {}", a["sourceSlot"], a["targetSlot"]),
            "Failed to use item on item".into(),
            false,
        ),
        "useItemOnLoc" => (
            "Using item on location".into(),
            "Failed to use item on location".into(),
            true,
        ),
        "useItemOnNpc" => (
            format!("Using item on NPC #{}", a["npcIndex"]),
            "Failed to use item on NPC".into(),
            true,
        ),
        "useEquipmentItem" => (
            format!("Using equipment slot {}", a["slot"]),
            "Failed to use equipment item".into(),
            false,
        ),
        "shopBuy" => (
            format!("Buying from slot {}", a["slot"]),
            "Failed to buy from shop".into(),
            false,
        ),
        "shopSell" => (
            format!("Selling from slot {}", a["slot"]),
            "Failed to sell to shop".into(),
            false,
        ),
        "closeShop" => ("Closed shop".into(), "Failed to close shop".into(), false),
        "closeModal" => ("Closed modal".into(), "Failed to close modal".into(), false),
        "setCombatStyle" => (
            format!("Set combat style to {}", a["style"]),
            "Failed to set combat style".into(),
            false,
        ),
        "spellOnNpc" => (
            format!("Casting spell on NPC #{}", a["npcIndex"]),
            "Failed to cast spell on NPC".into(),
            true,
        ),
        "spellOnPlayer" => (
            format!("Casting spell on player #{}", a["playerIndex"]),
            "Failed to cast spell on player".into(),
            true,
        ),
        "spellOnItem" => (
            format!("Casting spell on item slot {}", a["slot"]),
            "Failed to cast spell on item".into(),
            false,
        ),
        "spellOnGroundItem" => (
            format!(
                "Casting spell on ground item {} at ({}, {})",
                a["itemId"], a["x"], a["z"]
            ),
            "Failed to cast spell on ground item".into(),
            true,
        ),
        "spellOnLoc" => (
            format!(
                "Casting spell on loc {} at ({}, {})",
                a["locId"], a["x"], a["z"]
            ),
            "Failed to cast spell on location".into(),
            true,
        ),
        "setTab" => (
            format!("Switched to tab {}", a["tabIndex"]),
            "Failed to switch tab".into(),
            false,
        ),
        "acceptCharacterDesign" => (
            "Character design accepted".into(),
            "Failed to accept character design".into(),
            false,
        ),
        "randomizeCharacterDesign" => (
            "Character design randomized".into(),
            "Failed to randomize character design".into(),
            false,
        ),
        "interactGroundItem" => (
            format!("Interacting with ground item {}", a["itemId"]),
            "Failed to interact with ground item".into(),
            true,
        ),
        "togglePrayer" => (
            format!("Toggled prayer {}", a["prayerIndex"]),
            format!("Failed to toggle prayer {}", a["prayerIndex"]),
            false,
        ),
        "none" | "wait" | "scanNearbyLocs" | "scanGroundItems" | "bankDeposit" | "bankWithdraw"
        | "submitCountDialog" => {
            // These original handlers return directly, without wrapBool's dispatch phase.
            if let Some(v) = out.result.as_object_mut() {
                v.remove("phase");
            }
            let amount = a["amount"].as_i64().unwrap_or(1);
            let msg = match (t, success) {
                ("wait", true) => format!(
                    "Waiting {} ticks",
                    a["ticks"].as_i64().filter(|n| *n != 0).unwrap_or(1)
                ),
                ("none", true) => "No action".into(),
                ("scanNearbyLocs", true) => "Scanned nearby locations".into(),
                ("scanGroundItems", true) => "Scanned ground items".into(),
                ("bankDeposit", true) if !matches!(amount, 1 | 5 | 10 | -1 | 2147483647) => {
                    format!("Depositing {amount} from slot {}", a["slot"])
                }
                ("bankWithdraw", true) if !matches!(amount, 1 | 5 | 10 | -1 | 2147483647) => {
                    format!("Withdrawing {amount} from slot {}", a["slot"])
                }
                ("bankDeposit", true) => format!("Depositing from slot {}", a["slot"]),
                ("bankWithdraw", true) => format!("Withdrawing from slot {}", a["slot"]),
                ("bankDeposit", false) => "Failed to deposit".into(),
                ("bankWithdraw", false) => "Failed to withdraw".into(),
                ("submitCountDialog", true) => format!("Submitted {} to count dialog", a["value"]),
                _ => return out,
            };
            out.result["message"] = json!(msg);
            return out;
        }
        _ => return out,
    };
    if success {
        out.result["message"] = json!(if out.result["data"]["routed"] == false {
            format!("{ok} (unrouted - ap-range attempt)")
        } else {
            ok
        });
    } else if interaction {
        out.result["message"] = json!(format!("{fail}: {reason}"));
    } else {
        out.result["message"] = json!(fail);
        out.result["reason"] = json!("client_rejected");
    }
    out
}
