//! Deterministic busy-player replay, including the projection, ordering and
//! native frame encoder. No game connection, accounts or cache required.
use super::*;
use crate::world::Entity;

fn populate(scene: &mut Scene, count: u16, tick: u32) {
    scene.local_x = 48;
    scene.local_z = 48;
    scene.client_cycle = tick;
    if tick == 1 {
        scene.packet(219, &[1, 146, 1, 146], -1).unwrap();
        scene.packet(155, &[48, 48], -1).unwrap();
        for slot in 1..=count {
            let mut bytes = vec![0u8; 44];
            bytes[33..41].copy_from_slice(&(100000000 + u64::from(slot)).to_be_bytes());
            bytes[41] = 99;
            let mut p = Entity::default();
            p.x = scene.base_x + 40 + i32::from(slot % 16);
            p.z = scene.base_z + 40 + i32::from(slot / 16);
            p.appearance = Arc::from(bytes);
            scene.players.insert(slot, p);
            scene.player_order.push(slot);
        }
    }
    for (&slot, p) in &mut scene.players {
        let i = u32::from(slot);
        if i % 5 < 3 {
            p.animation = (tick % 2 == 0).then_some((881, 0));
        }
        if i % 9 == 0 {
            p.x = scene.base_x + 46 + (tick % 4) as i32;
        }
        if i % 7 == 0 {
            p.combat_until = tick + tick % 2;
            p.face_entity = if tick % 4 < 2 { 3 } else { 32775 };
            p.hit = [0, 0, (tick % 90) as u8, 99];
        }
        if i % 13 == 0 {
            p.spot[1] = tick as u8;
        }
    }
}

fn sample(count: u16, rounds: u32, mut emit: impl FnMut(&[u8], &Value)) {
    let mut scene = Scene::new(Arc::default(), Arc::default());
    let mut c = Character::new(Arc::default());
    let cat = Catalog::default();
    let mut prior = None;
    for tick in 1..=rounds {
        populate(&mut scene, count, tick);
        c.add_wire_chat(
            0,
            format!("Message number {tick} in a crowded square"),
            String::new(),
            false,
        );
        let mut clock = ProjectionClock::default();
        let mut state = sdk_state::collect(
            &mut c,
            &mut scene,
            &cat,
            "Bench",
            tick,
            prior.as_mut(),
            &mut clock,
        );
        let mut frame = TickFrame::new("bench", &state, prior.as_ref(), vec![]);
        if let Some(old) = &prior {
            frame.compact(old, scene.row_sources(), true, true);
        }
        let bytes = serde_json::to_vec(&frame).unwrap();
        if let Some(old) = &mut prior {
            restore_arrays(&mut state, old);
        }
        emit(&bytes, &state);
        prior = Some(state);
    }
}

#[test]
#[ignore = "release-mode CPU benchmark, optionally writes an adapter replay"]
fn crowded_square() {
    for count in [33, 84] {
        let mut bytes = 0;
        let mut times = Vec::new();
        for _ in 0..7 {
            let start = thread_ns().unwrap();
            bytes = 0;
            for _ in 0..14 {
                sample(count, 150, |wire, _| bytes += wire.len());
            }
            times.push((thread_ns().unwrap() - start) as f64 / 1e6 / 150.);
        }
        times.sort_by(f64::total_cmp);
        eprintln!(
            "players={count} median_ms_per_14={:.3} bytes_per_frame={}",
            times[3],
            bytes / (150 * 14)
        );
        if let Ok(dir) = std::env::var("LITE_REPLAY_DIR") {
            let mut output = io::BufWriter::new(
                std::fs::File::create(Path::new(&dir).join(format!("players-{count}.jsonl")))
                    .unwrap(),
            );
            let mut snapshots = io::BufWriter::new(
                std::fs::File::create(Path::new(&dir).join(format!("world-{count}.jsonl")))
                    .unwrap(),
            );
            sample(count, 150, |wire, state| {
                output.write_all(wire).unwrap();
                output.write_all(b"\n").unwrap();
                serde_json::to_writer(&mut snapshots, state).unwrap();
                snapshots.write_all(b"\n").unwrap();
            });
        }
    }
}

#[test]
fn both_readers_match_full_projection_after_reorders_combat_and_chat_rollover() {
    let mut scene = Scene::new(Arc::default(), Arc::default());
    let mut stock = Scene::new(Arc::default(), Arc::default());
    let mut c = Character::new(Arc::default());
    let mut reference = Character::new(Arc::default());
    let cat = Catalog::default();
    let mut prior = None;
    let mut decoded = Value::Null;
    let mut legacy = Value::Null;
    for tick in 1..=125 {
        for (s, ch) in [(&mut scene, &mut c), (&mut stock, &mut reference)] {
            populate(s, 20, tick);
            if tick == 10 {
                s.player_order.reverse();
            }
            if tick == 11 {
                s.player_order.retain(|slot| *slot != 3);
            }
            if tick == 12 {
                s.player_order.push(3);
            }
            if tick == 13 {
                Arc::make_mut(&mut s.players.get_mut(&3).unwrap().appearance)[41] = 71;
            }
            if tick == 14 {
                s.local_x += 1;
            }
            if tick == 20 {
                s.local_entity.appearance = s.players[&3].appearance.clone();
            }
            if tick == 25 {
                s.players.get_mut(&3).unwrap().appearance = Arc::default();
            }
            if tick == 26 {
                s.players.get_mut(&3).unwrap().appearance = s.local_entity.appearance.clone();
            }
            if tick == 1 {
                ch.add_chat(2, "same".into(), "Unknown".into());
                ch.add_chat(2, "same".into(), "Unknown".into());
            } else if tick == 2 {
                for _ in 0..99 {
                    ch.add_chat(0, String::new(), String::new());
                }
            } else {
                ch.add_wire_chat(2, "duplicate".into(), "Unknown".into(), tick % 3 == 0);
            }
            if tick % 4 == 0 {
                ch.add_chat(0, String::new(), String::new());
            }
            if tick == 70 {
                for _ in 0..104 {
                    ch.add_chat(0, String::new(), String::new());
                }
            }
        }
        let mut state = sdk_state::collect(
            &mut c,
            &mut scene,
            &cat,
            "Bench",
            tick,
            prior.as_mut(),
            &mut ProjectionClock::default(),
        );
        let full = sdk_state::collect(
            &mut reference,
            &mut stock,
            &cat,
            "Bench",
            tick,
            None,
            &mut ProjectionClock::default(),
        );
        assert_eq!(c.filter_chat_indices(), reference.filter_chat_indices());
        replay_tick(&mut decoded, &state, prior.as_ref(), scene.row_sources());
        let mut frame = TickFrame::new("legacy", &state, prior.as_ref(), vec![]);
        if let Some(old) = &prior {
            frame.compact(old, scene.row_sources(), true, false);
        }
        let packet = serde_json::to_value(frame).unwrap();
        assert!(packet.get("chatTail").is_none());
        assert!(!packet["rows"]["nearbyPlayers"]
            .as_array()
            .is_some_and(|r| r.iter().any(Value::is_array)));
        apply_replay(&mut legacy, &packet);
        if let Some(old) = &mut prior {
            restore_arrays(&mut state, old);
        }
        assert_eq!(state, full, "projection at {tick}");
        assert_eq!(decoded, full, "new reader at {tick}");
        assert_eq!(legacy, full, "legacy reader at {tick}");
        prior = Some(state);
    }
}
