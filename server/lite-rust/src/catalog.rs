//! Shared, immutable RS289 definitions exported from the stock cache tables.
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs::File;
use std::io::BufReader;
use std::path::Path;

pub(crate) type Text = u32;
pub(crate) type Actions = [Text; 5];

#[derive(Deserialize, Serialize)]
pub(crate) struct Item {
    pub(crate) name: Text,
    pub(crate) desc: Text,
    pub(crate) ground: Actions,
    pub(crate) inventory: Actions,
    pub(crate) stackable: bool,
    pub(crate) members: bool,
    pub(crate) cost: i32,
    pub(crate) team: i32,
    pub(crate) certificate: [i32; 2],
    pub(crate) variants: Box<[[i32; 2]]>,
}
#[derive(Deserialize, Serialize)]
pub(crate) struct Npc {
    pub(crate) name: Text,
    pub(crate) desc: Text,
    pub(crate) actions: Actions,
    pub(crate) level: i32,
    pub(crate) multivarbit: i32,
    pub(crate) multivarp: i32,
    pub(crate) multinpc: Box<[i32]>,
    pub(crate) size: i32,
    pub(crate) minimap: bool,
    pub(crate) headicon: i32,
    pub(crate) turnspeed: i32,
    pub(crate) animations: [i32; 5],
}
#[derive(Deserialize, Serialize)]
pub(crate) struct Location {
    pub(crate) name: Text,
    pub(crate) desc: Text,
    pub(crate) actions: Actions,
    pub(crate) width: i32,
    pub(crate) length: i32,
    pub(crate) blockwalk: bool,
    pub(crate) blockrange: bool,
    pub(crate) active: bool,
    pub(crate) breakroutefinding: bool,
    pub(crate) forceapproach: i32,
    pub(crate) wallwidth: i32,
    pub(crate) mapfunction: i32,
    pub(crate) mapscene: i32,
    pub(crate) multivarbit: i32,
    pub(crate) multivarp: i32,
    pub(crate) multiloc: Box<[i32]>,
}
#[derive(Deserialize, Serialize)]
pub(crate) struct Component {
    pub(crate) id: u32,
    pub(crate) parent: i32,
    pub(crate) kind: i32,
    pub(crate) model_id: i32,
    pub(crate) button_kind: i32,
    pub(crate) client_code: i32,
    pub(crate) width: i32,
    pub(crate) height: i32,
    pub(crate) scroll_height: i32,
    pub(crate) hidden: bool,
    pub(crate) xy: [i32; 2],
    pub(crate) margin: [i32; 2],
    pub(crate) text: Text,
    pub(crate) text2: Text,
    pub(crate) button_text: Text,
    pub(crate) target_text: [Text; 2],
    pub(crate) target_mask: i32,
    pub(crate) actions: Actions,
    pub(crate) item_flags: [bool; 4],
    pub(crate) colour: u32,
    pub(crate) scripts: Vec<Vec<i32>>,
    pub(crate) script_comparator: Vec<i32>,
    pub(crate) script_operand: Vec<i32>,
    pub(crate) children: Box<[[i32; 3]]>,
    pub(crate) items: Box<[[i32; 2]]>,
}
#[derive(Deserialize, Default)]
pub(crate) struct AnimationCatalog {
    pub(crate) spots: Vec<i32>,
    pub(crate) sequences: Vec<Sequence>,
}
#[derive(Deserialize)]
pub(crate) struct Sequence {
    pub(crate) delays: Vec<i32>,
    pub(crate) loops: i32,
    pub(crate) maxloops: i32,
    pub(crate) priority: i32,
    pub(crate) restart: i32,
    pub(crate) abort_move: bool,
}
impl AnimationCatalog {
    pub(crate) fn seq(&self, id: i32) -> Option<&Sequence> {
        self.sequences.get(usize::try_from(id).ok()?)
    }
}
fn deserialize_animations<'de, D: serde::Deserializer<'de>>(
    d: D,
) -> Result<std::sync::Arc<AnimationCatalog>, D::Error> {
    AnimationCatalog::deserialize(d).map(std::sync::Arc::new)
}
#[derive(Deserialize)]
#[cfg_attr(test, derive(Default))]
pub struct Catalog {
    #[serde(deserialize_with = "deserialize_animations")]
    pub(crate) animations: std::sync::Arc<AnimationCatalog>,
    pub(crate) version: u32,
    pub(crate) checksums: [u32; 9],
    pub(crate) strings: Box<[Box<str>]>,
    pub(crate) items: Box<[Item]>,
    pub(crate) npcs: Box<[Npc]>,
    pub(crate) locations: Box<[Location]>,
    pub(crate) interfaces: Box<[Component]>,
    pub(crate) interface_slots: u32,
    pub(crate) combat_styles: std::collections::BTreeMap<i32, Box<[Value]>>,
    pub(crate) varbits: Vec<[i32; 3]>,
    #[serde(skip)]
    pub(crate) prayers: Vec<[u16; 2]>,
}

impl Catalog {
    pub(crate) fn text(&self, id: u32) -> &str {
        self.strings.get(id as usize).map(|s| &**s).unwrap_or("")
    }
    pub(crate) fn component(&self, id: i32) -> Option<&Component> {
        let id = u32::try_from(id).ok()?;
        let i = self.interfaces.binary_search_by_key(&id, |c| c.id).ok()?;
        self.interfaces.get(i)
    }

    pub fn load(cache: &Path) -> Result<Self, String> {
        let input = File::open(cache.join("bot-catalog.json"))
            .map_err(|e| format!("bot-catalog.json: {e}"))?;
        let mut out: Self = serde_json::from_reader(BufReader::new(input))
            .map_err(|e| format!("decode bot-catalog.json: {e}"))?;
        if out.version != 3 || out.strings.is_empty() {
            return Err("invalid catalog header".into());
        }
        let crc = std::fs::read(cache.join("crc")).map_err(|e| e.to_string())?;
        if crc.get(..36)
            != Some(
                out.checksums
                    .iter()
                    .flat_map(|n| n.to_be_bytes())
                    .collect::<Vec<_>>()
                    .as_slice(),
            )
        {
            return Err("catalog and game cache checksums differ".into());
        }
        let mut prayer_groups = std::collections::BTreeMap::<i32, Vec<[u16; 2]>>::new();
        for w in out.interfaces.iter() {
            if w.button_kind != 4
                || w.script_comparator.first() != Some(&1)
                || w.script_operand.first() != Some(&1)
            {
                continue;
            }
            if let Some([5, varp, 0, ..]) = w.scripts.first().map(Vec::as_slice) {
                prayer_groups
                    .entry(w.parent)
                    .or_default()
                    .push([w.id as u16, *varp as u16]);
            }
        }
        out.prayers = prayer_groups
            .into_values()
            .find(|group| group.len() == 15)
            .unwrap_or_default();
        Ok(out)
    }
}

impl Catalog {
    // Match MultiVar.ts, including the inclusive end bit and invisible (-1) entries.
    pub(crate) fn variant(
        &self,
        c: &crate::state::Character,
        bit: i32,
        varp: i32,
        forms: &[i32],
    ) -> Option<usize> {
        let read = |id: i32| c.varps.get(&(id as u16)).copied().unwrap_or(0);
        let index = if bit >= 0 {
            let &[base, start, end] = self.varbits.get(bit as usize)?;
            ((read(base) as u32 >> start) & (u32::MAX >> (31 - (end - start)))) as usize
        } else if varp >= 0 {
            read(varp) as usize
        } else {
            return None;
        };
        usize::try_from(*forms.get(index)?).ok()
    }

    pub(crate) fn visible_npc(
        &self,
        c: &crate::state::Character,
        id: i32,
    ) -> Option<(usize, &Npc)> {
        let n = self.npcs.get(id as usize)?;
        if n.multinpc.is_empty() {
            return Some((id as usize, n));
        }
        let form = self.variant(c, n.multivarbit, n.multivarp, &n.multinpc)?;
        Some((form, self.npcs.get(form)?))
    }
}
