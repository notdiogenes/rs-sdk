#![allow(non_snake_case)]
use rsmod::rsmod::{
    collision::collision::CollisionFlagMap, reach_strategy::ReachStrategy, CollisionStrategies,
    has_line_of_sight, collision_flag::CollisionFlag, CollisionType, Normal, PathFinder,
};
use std::cell::RefCell;
thread_local! {
 static MAP:RefCell<Option<CollisionFlagMap>>=const{RefCell::new(None)};
 static SOLVER:RefCell<PathFinder>=RefCell::new(PathFinder::with_size(2048,524288));
}
pub fn init(snapshot: CollisionFlagMap) {
    MAP.with(|m| *m.borrow_mut() = Some(snapshot))
}
fn access<T>(f: impl FnOnce(&mut CollisionFlagMap) -> T) -> T {
    MAP.with(|m| f(m.borrow_mut().as_mut().unwrap()))
}
pub unsafe fn __set(x: i32, z: i32, l: i32, f: u32) {
    access(|m| m.set(x, z, l, f))
}
pub unsafe fn isFlagged(x: i32, z: i32, l: i32, f: u32) -> bool {
    access(|m| m.is_flagged(x, z, l, f))
}
pub unsafe fn deallocateIfPresent(x: i32, z: i32, l: i32) {
    access(|m| m.deallocate_if_present(x, z, l))
}
pub unsafe fn reached(
    l: i32,
    x: i32,
    z: i32,
    tx: i32,
    tz: i32,
    w: u8,
    h: u8,
    sz: u8,
    a: u8,
    s: i8,
    f: u8,
) -> bool {
    access(|m| ReachStrategy::reached(m, l, x, z, tx, tz, w, h, sz, a, s, f))
}
pub unsafe fn npcSight(l: i32, x: i32, z: i32, tx: i32, tz: i32, size: u8) -> bool {
    access(|m| has_line_of_sight(m, l, x, z, tx, tz, 1, 1, size, size, CollisionFlag::PLAYER as u32))
}
pub unsafe fn findLongPath(
    l: i32,
    x: i32,
    z: i32,
    tx: i32,
    tz: i32,
    sz: u8,
    w: u8,
    h: u8,
    a: u8,
    s: i8,
    near: bool,
    f: u8,
    k: u16,
    _: CollisionType,
) -> Vec<u32> {
    access(|m| {
        SOLVER.with(|t| {
            t.borrow_mut().find_path(
                m,
                l,
                x,
                z,
                tx,
                tz,
                sz,
                w,
                h,
                a,
                s,
                near,
                f,
                k,
                &CollisionStrategies::Normal(Normal),
            )
        })
    })
}
