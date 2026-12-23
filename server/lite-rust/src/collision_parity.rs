//! Run the same mutations through the incremental client and a fresh scene build.
use super::*;
use crate::world::{SharedWorld, GROUND};
use std::sync::Arc;

fn scene(shared: Arc<SharedWorld>) -> Scene {
    let mut scene = Scene::new(shared, Arc::default());
    scene.rebuild(402, 402);
    scene.local_x = 44;
    scene.local_z = 44;
    scene.packet(155, &[48, 48], -1).unwrap();
    scene.refresh_for_scan();
    scene
}

fn compare(a: &mut Scene, b: &mut Scene, step: usize) {
    b.build_collision();
    let (x, z) = (a.base_x + 50, a.base_z + 51);
    let rule = (0, 0, 2, 1, 0);
    // Alternate the first reader. Commands can arrive before the next tick.
    match step % 3 {
        0 => a.refresh_for_scan(),
        1 => assert_eq!(a.walk_to_world(x, z, false), b.walk_to_world(x, z, false)),
        _ => assert_eq!(
            a.interaction_route(x, z, rule),
            b.interaction_route(x, z, rule)
        ),
    }
    assert!(a.collision == b.collision, "collision at step {step}");
    assert!(a.overlaps == b.overlaps, "overlap counts at step {step}");
    a.refresh_for_scan();
    b.refresh_for_scan();
    assert!(
        a.nearby_cache.visited == b.nearby_cache.visited,
        "reachability at step {step}"
    );
    for (dx, dz) in [(0, 0), (-2, -3), (4, 2)] {
        assert_eq!(
            a.walk_to_world(x + dx, z + dz, true),
            b.walk_to_world(x + dx, z + dz, true)
        );
        assert_eq!(
            a.interaction_route(x + dx, z + dz, rule),
            b.interaction_route(x + dx, z + dz, rule)
        );
    }
}

fn fixture() -> Arc<SharedWorld> {
    let mut world = SharedWorld::default();
    world.defs = vec![
        [1, 1, 0, 0, 0],
        [3, 2, 1, 1, 1],
        [2, 3, 1, 0, 1],
        [1, 1, 0, 0, 1],
    ];
    // Local (48,48) has a static footprint and ground. (49,49) has a bridge.
    let key = |l: u32, t: u32| (l << 28) | (t << 14) | t;
    world.layers[2].keys = vec![key(0, 3216)];
    world.layers[2].values = vec![(1 << 7) | (10 << 2)];
    world.layers[4].keys = vec![key(0, 3216), key(1, 3217)];
    world.layers[4].values = vec![1, 2];
    Arc::new(world)
}

#[test]
fn overlaps_bridges_and_resets_preserve_routes() {
    let world = fixture();
    let (mut a, mut b) = (scene(world.clone()), scene(world));
    let packets: &[(i32, u8, &[u8])] = &[
        (0, 90, &[0x10, 40, 0, 2]),
        (0, 194, &[0, 40]), // overlapping footprints
        (0, 90, &[0, 88, 0, 1]),
        (0, 194, &[0, 88]), // terrain survives
        (0, 90, &[0x11, 40, 0, 1]),
        (1, 90, &[0x11, 40, 0, 1]), // bridge
        (0, 155, &[48, 48]),
        (1, 144, &[48, 48]),
        (0, 144, &[48, 48]),
        (0, 112, &[48, 48, 90, 0, 0, 0, 1, 90, 0, 2, 0, 2, 194, 0, 0]), // coalesced wall
        (0, 112, &[0, 0, 90, 0x11, 0, 0, 1, 90, 0, 40, 0, 1]),          // wall touches border
        (0, 144, &[0, 0]),
        (0, 112, &[96, 96, 90, 0x66, 41, 0, 1]),
        (0, 144, &[96, 96]),
        (0, 219, &[1, 147, 1, 146]),
        (0, 219, &[1, 146, 1, 146]),
    ];
    for (step, &(level, op, body)) in packets.iter().enumerate() {
        for s in [&mut a, &mut b] {
            s.level = level;
            s.packet(op, body, -1).unwrap();
        }
        compare(&mut a, &mut b, step);
        assert_ne!(
            a.collision[cell(0, 3216 - a.base_x, 3216 - a.base_z)] & GROUND,
            0
        );
    }
}

#[test]
fn cosmetic_swaps_preserve_reachability_but_refresh_locations() {
    let mut a = scene(fixture());
    for (pos, id) in [(0, 2), (0x33, 3)] {
        a.nearby_cache.locations = Some((6, Vec::new()));
        // A rotated 2x3 replaces the static 3x2. Only the projectile mask changes.
        a.packet(90, &[pos, if id == 2 { 41 } else { 40 }, 0, id], -1)
            .unwrap();
        a.flush_collision();
        assert!(a.nearby_cache.locations.is_none());
        assert!(a.nearby_cache.origin.is_some());
    }
    a.packet(144, &[48, 48], -1).unwrap();
    a.packet(90, &[0, 41, 0, 2], -1).unwrap();
    a.packet(90, &[0x33, 40, 0, 3], -1).unwrap();
    a.nearby_cache.locations = Some((6, Vec::new()));
    a.flush_collision();
    assert!(a.nearby_cache.locations.is_some());
    assert!(a.nearby_cache.origin.is_some());
}

fn exercise(world: Arc<SharedWorld>, steps: usize) {
    let (mut a, mut b) = (scene(world.clone()), scene(world));
    let mut seed = 0x1234u32;
    let mut next = || {
        seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
        seed >> 16
    };
    for step in 0..steps {
        a.level = (step % 4) as i32;
        b.level = a.level;
        for _ in 0..8 {
            let pos = (next() as u8) & 0x77;
            let info = ((next() % 23) * 4 + next() % 4) as u8;
            let id = 1 + next() % (a.shared.defs.len() as u32 - 1);
            let remove = next() % 4 == 0;
            for s in [&mut a, &mut b] {
                if remove {
                    s.packet(194, &[pos, info], -1).unwrap();
                } else {
                    s.packet(90, &[pos, info, (id >> 8) as u8, id as u8], -1)
                        .unwrap();
                }
            }
        }
        if step % 11 == 10 {
            for s in [&mut a, &mut b] {
                s.packet(144, &[48, 48], -1).unwrap();
            }
        }
        compare(&mut a, &mut b, step);
    }
}

#[test]
fn mixed_changes_match_full_builds() {
    exercise(fixture(), 40);
}

#[test]
#[ignore = "requires RS_SDK_PARITY_CACHE"]
fn sdk_real_map_incremental_collision() {
    let assets = std::path::PathBuf::from(std::env::var_os("RS_SDK_PARITY_CACHE").unwrap());
    exercise(Arc::new(SharedWorld::load(&assets).unwrap()), 128);
}
