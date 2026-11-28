//! Interaction reachability and waypoint encoding share the scene used by state collection.
use super::{cell, nearby::arrived, Scene, SIZE};

impl Scene {
    pub(crate) fn contains_tile(&self, x: i32, z: i32) -> bool {
        self.built
            && (0..SIZE).contains(&(x - self.base_x))
            && (0..SIZE).contains(&(z - self.base_z))
    }

    pub(crate) fn interaction_route(
        &mut self,
        x: i32,
        z: i32,
        rule: (i32, i32, i32, i32, i32),
    ) -> Option<Vec<u8>> {
        if !self.contains_tile(x, z) {
            return None;
        }
        if self.dirty {
            self.build_collision();
        }
        let offset = cell(self.level, 0, 0);
        let flags = &self.collision[offset..offset + (SIZE * SIZE) as usize];
        let dst = (x - self.base_x, z - self.base_z);
        let (shape, angle, width, length, force) = rule;
        crate::movement::route(
            flags,
            (self.local_x, self.local_z),
            dst,
            (self.base_x, self.base_z),
            true,
            false,
            |pos| arrived(flags, pos, dst, shape, angle, width, length, force),
        )
    }
}
