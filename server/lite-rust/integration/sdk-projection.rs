// Run inside the native worker crate so both the decoder and publication path
// are the ordinary production modules. The comparator uses the stock Bun client.
use crate::{
    catalog::Catalog,
    sdk_state,
    state::{Character, InterfaceDefs},
    world::{Scene, SharedWorld},
};
use serde::Deserialize;
use serde_json::Value;
use std::{
    collections::HashMap,
    env,
    io::{BufRead, Cursor},
    path::PathBuf,
    process::Command,
    sync::Arc,
};

#[derive(Deserialize)]
struct Dispatch {
    opcode: u8,
    body: Vec<u8>,
    state: Option<Value>,
}

#[test]
#[ignore = "requires Bun and a prepared members-world Lite cache; see integration/README.md"]
fn sdk_projection_matches_stock() {
    let cache = PathBuf::from(env::var_os("RS_SDK_PARITY_CACHE").expect("set RS_SDK_PARITY_CACHE"));
    let reference = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("integration/sdk-projection.ts");
    let mut cmd = Command::new(env::var_os("BUN").unwrap_or_else(|| "bun".into()));
    cmd.arg(reference).arg(&cache);
    let capture = env::var_os("RS_SDK_PARITY_CAPTURE");
    if let Some(path) = &capture {
        cmd.arg(path);
    }
    let reference = cmd.output().expect("could not run stock Bun client");
    assert!(
        reference.status.success(),
        "stock replay failed: {}",
        String::from_utf8_lossy(&reference.stderr)
    );

    let mut lines = Cursor::new(reference.stdout).lines().map(Result::unwrap);
    let header: Value = serde_json::from_str(&lines.next().unwrap()).unwrap();
    let username = header["name"].as_str().unwrap();
    let catalog = Catalog::load(&cache).unwrap();
    let mut character = Character::new(Arc::new(InterfaceDefs::load(&cache).unwrap()));
    let mut scene = Scene::new(
        Arc::new(SharedWorld::load(&cache).unwrap()),
        Arc::clone(&catalog.animations),
    );
    let mut stock_tokens = HashMap::new();
    let mut native_tokens = HashMap::new();
    let mut pubs = 0;
    let mut previous = None;
    let mut decoded = Value::Null;
    for (index, line) in lines.enumerate() {
        let packet: Dispatch = serde_json::from_str(&line).unwrap();
        if !scene
            .packet(packet.opcode, &packet.body, character.pid)
            .unwrap()
        {
            character.handle(packet.opcode, &packet.body).unwrap();
        }
        for (kind, text, sender, filter) in scene.pending_chat.drain(..) {
            character.add_wire_chat(kind, text, sender, filter);
        }
        if let Some(expected) = packet.state {
            assert_eq!(packet.opcode, 188);
            character.ticks += 1;
            scene.advance_cycle();
            let tick = character.ticks;
            let mut actual = sdk_state::collect(
                &mut character,
                &mut scene,
                &catalog,
                username,
                tick,
                previous.as_mut(),
                &mut Default::default(),
            );
            crate::runtime::replay_tick(
                &mut decoded,
                &actual,
                previous.as_ref(),
                scene.row_sources(),
            );
            if let Some(old) = previous.as_mut() {
                crate::runtime::restore_arrays(&mut actual, old);
            }
            assert_eq!(
                decoded, actual,
                "reconstructed native wire snapshot at tick {tick}"
            );
            previous = Some(actual.clone());
            // Dialog page IDs are opaque per session. Compare presence, reuse
            // of a token, and token rotation exactly; preserve all other keys.
            if let (Some(a), Some(b)) = (
                expected["dialog"]["pageId"].as_str(),
                actual["dialog"]["pageId"].as_str(),
            ) {
                assert_eq!(
                    stock_tokens
                        .entry(a.to_owned())
                        .or_insert_with(|| b.to_owned()),
                    b
                );
                assert_eq!(
                    native_tokens
                        .entry(b.to_owned())
                        .or_insert_with(|| a.to_owned()),
                    a
                );
                actual["dialog"]["pageId"] = Value::String(a.to_owned());
            }
            assert_eq!(
                expected.as_object().unwrap().keys().collect::<Vec<_>>(),
                actual.as_object().unwrap().keys().collect::<Vec<_>>(),
                "root keys at tick {tick}"
            );
            for (field, value) in expected.as_object().unwrap() {
                assert_eq!(
                    actual.get(field),
                    Some(value),
                    "field {field} on tick {tick}, input packet {index}"
                );
            }
            pubs += 1;
        }
    }
    assert!(pubs > 0, "replay had no authoritative tick");
    if capture.is_none() {
        assert_eq!(pubs, 10);
        assert!(
            stock_tokens.len() >= 2,
            "synthetic dialogue token did not rotate"
        );
    }
}
