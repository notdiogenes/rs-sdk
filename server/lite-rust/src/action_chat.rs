use super::*;
fn pack(input: &str) -> Vec<u8> {
    // The table contains a duplicate space in its punctuation segment. indexOf uses the first.
    const CODES: &str = " etaoihnsrdlumwcyfgpbvkxjqz0123456789 !?.,:;()-&*\\'@#+=£$%\"[]";
    let mut nibbles = Vec::with_capacity(480);
    for unit in input.to_lowercase().encode_utf16().take(512) {
        let i = char::from_u32(unit.into())
            .and_then(|ch| CODES.chars().position(|v| v == ch))
            .unwrap_or(0);
        let bytes = if i < 13 { 1 } else { 2 };
        if nibbles.len() + bytes > 480 {
            break;
        }
        if i < 13 {
            nibbles.push(i as u8)
        } else {
            let code = (i + 195) as u8;
            nibbles.extend([code >> 4, code & 15]);
        }
    }
    nibbles
        .chunks(2)
        .map(|ns| (ns[0] << 4) | ns.get(1).copied().unwrap_or(0))
        .collect()
}
fn userhash(name: &str) -> u64 {
    let mut result = 0;
    for ch in name.encode_utf16().take(12) {
        result = result * 37
            + u64::from(match ch {
                65..=90 => ch - 64,
                97..=122 => ch - 96,
                48..=57 => ch - 21,
                _ => 0,
            });
    }
    while result != 0 && result % 37 == 0 {
        result /= 37;
    }
    result
}
fn sentence(input: &str) -> String {
    let mut start = true;
    input
        .to_lowercase()
        .chars()
        .map(|ch| {
            if ch.is_ascii_lowercase() && start {
                start = false;
                ch.to_ascii_uppercase()
            } else {
                if ch == '.' || ch == '!' {
                    start = true;
                }
                ch
            }
        })
        .collect()
}
pub(super) fn send(a: &Value, t: &str, c: &mut Character, appearance: &[u8]) -> ActionResult {
    let message = a["message"]
        .as_str()
        .ok_or_else(|| reject("invalid_message"))?;
    let private = t == "privateMessage";
    if !private {
        if let Some(cmd) = message.strip_prefix("::") {
            let mut bytes: Vec<u8> = cmd.encode_utf16().map(|v| v as u8).collect();
            if bytes.len() > 254 || bytes.contains(&10) {
                return Err(reject("invalid_message"));
            }
            bytes.push(10);
            let mut out = Outcome::ok(message, vec![(34, bytes)]);
            out.result["data"] =
                json!({"sent":true,"truncated":false,"filtered":false,"finalText":message});
            return Ok(out);
        }
    }
    let mut body = Vec::new();
    let sender;
    if private {
        let hash = userhash(
            a["targetName"]
                .as_str()
                .ok_or_else(|| reject("invalid_target"))?,
        );
        if hash == 0 {
            return Err(reject("invalid_target"));
        }
        body.extend(hash.to_be_bytes());
        sender = crate::state::decode_g37(hash);
    } else {
        body.extend([0, 0]);
        sender = crate::state::appearance_identity(appearance)
            .map(|a| a.0)
            .unwrap_or_default();
    }
    // native-session derives these display fields with the game revision's
    // dictionary. Only the original capped message is encoded onto the wire.
    let prepared = &a["nativeChat"];
    let cap = prepared["maxMessageLength"]
        .as_u64()
        .and_then(|n| usize::try_from(n).ok())
        .unwrap_or(400);
    let utf16: Vec<_> = message.encode_utf16().take(cap).collect();
    let truncated = message.encode_utf16().count() > cap;
    let text = String::from_utf16_lossy(&utf16);
    body.extend(pack(&text));
    let echo = prepared["finalText"]
        .as_str()
        .map(str::to_owned)
        .unwrap_or_else(|| sentence(&text));
    let filtered = prepared["filtered"].as_bool().unwrap_or(false);
    c.add_chat(if private { 6 } else { 2 }, echo.clone(), sender);
    let mut description = if private {
        format!(
            "PM to {}: {echo}",
            a["targetName"].as_str().unwrap_or_default()
        )
    } else {
        format!("Said: {echo}")
    };
    if truncated {
        description.push_str(&format!(" (truncated to {cap} chars)"));
    }
    if filtered {
        description.push_str(" (word-filtered)");
    }
    let mut out = Outcome::ok(description, vec![(if private { 107 } else { 156 }, body)]);
    out.result["data"] =
        json!({"sent":true,"truncated":truncated,"filtered":filtered,"finalText":echo});
    Ok(out)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rs289_wordpack_and_name() {
        assert_eq!(pack("hello"), [0x61, 0xbb, 0x40]);
        assert_eq!(userhash("A B"), 1371);
        assert_eq!(userhash("a___"), 1);
        assert_eq!(pack(&"z".repeat(400)).len(), 240);
    }
}
