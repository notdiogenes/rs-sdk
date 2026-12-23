//! Track additional owners only for flags that actually overlap. The first
//! owner lives in the ordinary collision grid (including borders and terrain).
use super::{loc_masks, Scene, SIZE};
use std::collections::{btree_map::Entry, BTreeMap};

pub(super) type Overlaps = BTreeMap<(usize, u32), u32>;

pub(super) fn add_mask(flags: &mut [u32], extra: &mut Overlaps, i: usize, mask: u32) {
    let mut shared = flags[i] & mask;
    while shared != 0 {
        let bit = shared & shared.wrapping_neg();
        *extra.entry((i, bit)).or_default() += 1;
        shared &= shared - 1;
    }
    flags[i] |= mask;
}

fn remove_mask(flags: &mut [u32], extra: &mut Overlaps, i: usize, mut mask: u32) {
    debug_assert_eq!(flags[i] & mask, mask);
    while mask != 0 {
        let bit = mask & mask.wrapping_neg();
        match extra.entry((i, bit)) {
            Entry::Vacant(_) => flags[i] &= !bit,
            Entry::Occupied(mut count) => {
                *count.get_mut() -= 1;
                if *count.get() == 0 {
                    count.remove();
                }
            }
        }
        mask &= mask - 1;
    }
}

impl Scene {
    // Apply all zone changes since the last route or scan. Compare final masks,
    // not intermediate removals, so a cosmetic swap keeps the reachability map.
    pub(super) fn flush_collision(&mut self) {
        if !self.built || self.pending_locs.is_empty() {
            return;
        }
        let mut before = BTreeMap::new();
        for (key, old) in std::mem::take(&mut self.pending_locs) {
            let (layer, level, wx, wz) = key;
            let new = self
                .overlay
                .get(&key)
                .copied()
                .unwrap_or_else(|| self.shared.at(layer, level, wx, wz));
            if old == new {
                continue;
            }
            self.nearby_cache.locations_changed();
            let (x, z) = (wx - self.base_x, wz - self.base_z);
            // Same build-area and bridge rules as the full scene builder.
            if !(1..SIZE - 1).contains(&x) || !(1..SIZE - 1).contains(&z) {
                continue;
            }
            let bridge = (self.shared.at(4, 1, wx, wz) & 2 != 0) as i32;
            if level < bridge {
                continue;
            }
            for (value, add) in [(old, false), (new, true)] {
                if value == 0 {
                    continue;
                }
                if let Some(&def) = self.shared.defs.get((value >> 7) as usize) {
                    loc_masks(
                        level - bridge,
                        x,
                        z,
                        (value >> 2) & 31,
                        value & 3,
                        def,
                        |i, mask| {
                            before.entry(i).or_insert(self.collision[i]);
                            if add {
                                add_mask(&mut self.collision, &mut self.overlaps, i, mask);
                            } else {
                                remove_mask(&mut self.collision, &mut self.overlaps, i, mask);
                            }
                        },
                    );
                }
            }
        }
        if before.into_iter().any(|(i, mask)| {
            self.nearby_cache
                .movement_changed(i, self.collision[i] ^ mask)
        }) {
            self.nearby_cache.invalidate();
        }
    }
}
