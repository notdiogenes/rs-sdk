// RS289 MOVE_GAMECLICK. Mirrors lite/movement.ts findPathToTile, including
// neighbour and tie-breaking order, nearest fallback, and the 25-turn wire cap.
use std::collections::VecDeque;
const SIZE: i32 = 104;
const N: usize = (SIZE * SIZE) as usize;
const WEST: u32 = 0x280180;
const EAST: u32 = 0x280108;
const SOUTH: u32 = 0x280120;
const NORTH: u32 = 0x280102;
// (offset x, offset z, mask in destination square, backtracking direction)
const NEIGHBOURS: [(i32, i32, u32, u8); 8] = [
    (-1, 0, EAST, 2),
    (1, 0, WEST, 8),
    (0, -1, NORTH, 1),
    (0, 1, SOUTH, 4),
    (-1, -1, 0x28010e, 3),
    (1, -1, 0x280183, 9),
    (-1, 1, 0x280138, 6),
    (1, 1, 0x2801e0, 12),
];
fn index(x: i32, z: i32) -> usize {
    (x * SIZE + z) as usize
}
pub fn gameclick(
    flags: &[u32],
    src: (i32, i32),
    dst: (i32, i32),
    base: (i32, i32),
    running: bool,
) -> Option<Vec<u8>> {
    let dst = (dst.0.clamp(1, SIZE - 2), dst.1.clamp(1, SIZE - 2));
    route(flags, src, dst, base, running, true, |pos| pos == dst)
}

/// Interaction routes use the same BFS, but stop at the first legal side or footprint.
/// A missing route is reported to the caller; interactions may still be sent at range.
pub(crate) fn route(
    flags: &[u32],
    src: (i32, i32),
    dst: (i32, i32),
    base: (i32, i32),
    running: bool,
    nearest: bool,
    arrived: impl Fn((i32, i32)) -> bool,
) -> Option<Vec<u8>> {
    if flags.len() != N || !(0..SIZE).contains(&src.0) || !(0..SIZE).contains(&src.1) {
        return None;
    }
    if arrived(src) {
        return Some(Vec::new());
    }
    let mut distance = vec![u16::MAX; N];
    let mut reverse = vec![0u8; N];
    let mut queue = VecDeque::new();
    distance[index(src.0, src.1)] = 0;
    queue.push_back(src);
    let mut found = None;
    while let Some((x, z)) = queue.pop_front() {
        if arrived((x, z)) {
            found = Some((x, z));
            break;
        }
        let next = distance[index(x, z)] + 1;
        for (dx, dz, mask, direction) in NEIGHBOURS {
            let (nx, nz) = (x + dx, z + dz);
            if !(0..SIZE).contains(&nx) || !(0..SIZE).contains(&nz) {
                continue;
            }
            let i = index(nx, nz);
            if distance[i] != u16::MAX || flags[i] & mask != 0 {
                continue;
            }
            if dx != 0 && dz != 0 {
                let across = if dx < 0 { EAST } else { WEST };
                let along = if dz < 0 { NORTH } else { SOUTH };
                if flags[index(nx, z)] & across != 0 || flags[index(x, nz)] & along != 0 {
                    continue;
                }
            }
            distance[i] = next;
            reverse[i] = direction;
            queue.push_back((nx, nz));
        }
    }
    let mut pos = found.unwrap_or(dst);
    if found.is_none() {
        if !nearest {
            return None;
        }
        let mut best = 100;
        let mut nearest = None;
        for x in dst.0 - 1..=dst.0 + 1 {
            for z in dst.1 - 1..=dst.1 + 1 {
                let d = distance[index(x, z)];
                if d < best {
                    best = d;
                    nearest = Some((x, z));
                }
            }
        }
        pos = nearest?;
    }
    let mut turns = vec![pos];
    let mut direction = reverse[index(pos.0, pos.1)];
    while pos != src {
        let step = reverse[index(pos.0, pos.1)];
        if direction != step {
            direction = step;
            turns.push(pos);
        }
        if step & 2 != 0 {
            pos.0 += 1;
        } else if step & 8 != 0 {
            pos.0 -= 1;
        }
        if step & 1 != 0 {
            pos.1 += 1;
        } else if step & 4 != 0 {
            pos.1 -= 1;
        }
    }
    turns.reverse();
    let first = turns[0];
    let mut body = vec![u8::from(running)];
    body.extend_from_slice(&((first.0 + base.0) as u16).to_be_bytes());
    body.extend_from_slice(&((first.1 + base.1) as u16).to_be_bytes());
    for &(x, z) in turns.iter().take(25).skip(1) {
        body.extend_from_slice(&[(x - first.0) as u8, (z - first.1) as u8]);
    }
    Some(body)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn straight_and_arrived() {
        let flags = vec![0; N];
        assert_eq!(
            gameclick(&flags, (52, 52), (55, 52), (3200, 3200), false),
            Some(vec![0, 12, 183, 12, 180])
        );
        assert_eq!(
            gameclick(&flags, (52, 52), (52, 52), (3200, 3200), true),
            Some(vec![])
        );
        assert!(gameclick(&vec![0xffffff; N], (52, 52), (55, 52), (3200, 3200), false).is_none());
    }
}
