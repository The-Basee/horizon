//! What each call of an agent holds. The tools show these types as JSON Schema, and the app reads them.
//!
//! A `project_id` that is required can still be absent here: the app then answers which tool to call first.

use horizon_core::ops::Operation;
use rmcp::schemars::{self, JsonSchema};
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// By name or by `project_id`, one of them.
#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct OpenProject {
    /// The name of the project, for example "Online store". Capital letters do not matter.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[schemars(with = "String")]
    pub name: Option<String>,
    /// The id that `list_projects` shows, in place of the name.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[schemars(with = "String")]
    pub project_id: Option<String>,
    /// Makes an empty project when none has this name. One that exists is opened, never replaced.
    #[serde(default)]
    pub create: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct SearchKit {
    /// The id that `open_project` answers.
    #[schemars(required)]
    pub project_id: Option<String>,
    /// One text for each icon to find: the name of a product or a general word, for example
    /// `["postgres", "kafka", "queue"]`.
    #[schemars(length(min = 1, max = horizon_core::agent::MAX_TEXTS))]
    pub texts: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct ImportAsset {
    /// The id that `open_project` answers.
    #[schemars(required)]
    pub project_id: Option<String>,
    /// What the picture shows, for example "Warehouse robot". The person finds it by this name.
    pub name: String,
    /// The whole SVG file, as text. 5 MB at most. Send this or `path`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[schemars(with = "String")]
    pub svg: Option<String>,
    /// An SVG, PNG, JPG or WebP file in the folder that is linked to the project, for example "docs/logo.svg".
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[schemars(with = "String")]
    pub path: Option<String>,
    /// Other names to find it by with `search_kit`, for example `["robot", "picking"]`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[schemars(length(max = 20))]
    pub aliases: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct GetDocument {
    /// The id that `open_project` answers.
    #[schemars(required)]
    pub project_id: Option<String>,
    /// The heading of one section, without its `#`. When several have the same, its path: "Storage / Data".
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[schemars(with = "String")]
    pub section: Option<String>,
    /// Answers the list of the sections in place of their text.
    #[serde(default)]
    pub outline_only: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct UpdateDocument {
    /// The id that `open_project` answers.
    #[schemars(required)]
    pub project_id: Option<String>,
    /// The hash that `get_document` answered. Leave it out only when the project has no document.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[schemars(with = "String")]
    pub hash: Option<String>,
    /// The heading of the section to write. Without it, the whole document is replaced.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[schemars(with = "String")]
    pub section: Option<String>,
    /// The new text, in Markdown. For a section: what is under its heading.
    pub markdown: String,
    /// Adds the section at the end when it is not there.
    #[serde(default)]
    pub create: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct GetDiagram {
    /// The id that `open_project` answers.
    #[schemars(required)]
    pub project_id: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "lowercase")]
pub enum FileType {
    Png,
    Svg,
    Pdf,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct ExportDiagram {
    /// The id that `open_project` answers.
    #[schemars(required)]
    pub project_id: Option<String>,
    /// The name of the file, without a folder, for example "architecture". Letters from a to z, digits, spaces, dots,
    /// `_` and `-`.
    #[schemars(length(min = 1, max = 81))]
    pub name: String,
    pub format: FileType,
}

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct EditDiagram {
    /// The id that `open_project` answers.
    #[schemars(required)]
    pub project_id: Option<String>,
    /// Applied in this order: all of them, or none.
    // not read yet, so that the app reports a wrong one with its index
    #[schemars(with = "Vec<Operation>", length(min = 1, max = horizon_core::ops::MAX_OPERATIONS))]
    pub operations: Vec<Value>,
}
