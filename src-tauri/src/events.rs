use horizon_core::model::ItemId;
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri_specta::Event;

/// A diagram has a new revision. It carries what changed, not the data: the interface reads the diagram again.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type, Event)]
pub struct DiagramChanged {
    pub diagram_id: ItemId,
    pub revision: u32,
    /// `user`, `agent:<name>`, or `file` for the linked folder.
    pub actor: String,
    pub changed_ids: Vec<ItemId>,
}

/// `arch.md` has a new text. The interface reads it again when the hash is not the one it has.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type, Event)]
pub struct DocumentChanged {
    pub project_id: ItemId,
    pub hash: String,
    /// `user`, `agent:<name>`, or `file` for the linked folder.
    pub actor: String,
}

/// The files of a linked folder are in another state: the interface reads it again with `sync_folder`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type, Event)]
pub struct FolderChanged {
    pub project_id: ItemId,
}

/// The person quits: the interface saves what is not saved yet, then calls `quit`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type, Event)]
pub struct Quitting;

/// What a command saved, for the interface.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Saved {
    Diagram(DiagramChanged),
    Document(DocumentChanged),
}

/// An agent connected or left: the interface reads `connected_agents` again.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type, Event)]
pub struct AgentsChanged;
