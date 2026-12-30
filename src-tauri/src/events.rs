use horizon_core::model::ItemId;
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri_specta::Event;

/// A diagram has a new revision. It carries what changed, not the data: the interface reads the diagram again.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type, Event)]
pub struct DiagramChanged {
    pub diagram_id: ItemId,
    pub revision: u32,
    /// `user`, or `agent:<name>`.
    pub actor: String,
    pub changed_ids: Vec<ItemId>,
}
