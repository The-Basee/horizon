//! What an AI agent reads and sends: short texts, short ids, and errors that say what to do next.
//!
//! The changes themselves go through `ops`, like those of the person. Explained in `docs/mcp.md`.

mod drawn;
mod explain;
mod short;
#[cfg(test)]
mod tests;
mod text;
mod writing;

use std::collections::BTreeMap;

use serde::Serialize;
use serde_json::Value;

use crate::db::{Db, DbError};
use crate::document::DocumentError;
use crate::export::ExportError;
use crate::import::{self, ImportError};
use crate::kit::{Kit, KitError};
use crate::model::{AssetKey, Field, ItemId};
use crate::ops::{
    self, Actor, ApplyError, BatchRequest, DiagramView, IconLookup, MAX_OPERATIONS, OpError,
};
use crate::projects::{self, ProjectError, ProjectSummary, now};
use crate::sync::{self, SyncError};

pub use drawn::{
    Checked, Defect, Drawn, Rendered, Subject, check, export_diagram, may_export, nothing_to_draw,
    render, subject, tidy_diagram,
};
use short::ShortIds;
pub use writing::{Change, SectionLine, Text, Written, get_document, update_document};

/// The most texts of one search.
pub const MAX_TEXTS: usize = 30;
/// The icons that are found for each text.
const HITS: usize = 3;

/// Why an agent has no answer. The message says what to do.
#[derive(Debug, thiserror::Error)]
pub enum AgentError {
    #[error(
        "no open project has this project_id: call open_project first, and send the project_id it answers"
    )]
    NoProject,
    #[error("no project has the name {0}: call list_projects, or send \"create\": true to make it")]
    NoSuchName(Value),
    #[error("{0}")]
    Invalid(String),
    /// Nothing of the batch was applied.
    #[error("{0}")]
    Refused(String),
    #[error(transparent)]
    Project(#[from] ProjectError),
    #[error(transparent)]
    Kit(#[from] KitError),
    #[error("{0}. Nothing was added: correct the picture and send it again")]
    Import(#[from] ImportError),
    #[error(transparent)]
    Export(#[from] ExportError),
    #[error(transparent)]
    Folder(#[from] SyncError),
    /// The hash of the document as it is now.
    #[error("{}", stale(.0.as_deref()))]
    Stale(Option<String>),
    #[error("{0}")]
    Section(String),
    #[error(transparent)]
    Document(#[from] DocumentError),
    #[error(transparent)]
    Db(#[from] DbError),
}

fn stale(hash: Option<&str>) -> String {
    let now = hash.map_or_else(
        || "there is no document: leave \"hash\" out to write the first one".to_owned(),
        |hash| format!("its hash is now {hash}. Call get_document, then send your change again"),
    );
    format!("the document is not the one you read. Nothing was written: {now}")
}

/// One line for each project, the last opened first.
///
/// # Errors
/// The error of the database.
pub fn list_projects(db: &Db) -> Result<String, DbError> {
    let projects = projects::list(db)?;
    if projects.is_empty() {
        return Ok(
            "There is no project yet. Call open_project with a name and \"create\": true."
                .to_owned(),
        );
    }
    Ok(text::projects(&projects, now()))
}

/// How an agent names the project to open.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Wanted {
    Id(String),
    Name { name: String, create: bool },
}

impl Wanted {
    /// # Errors
    /// `Invalid` with both a name and an id, or with neither.
    pub fn new(
        name: Option<String>,
        project_id: Option<String>,
        create: bool,
    ) -> Result<Self, AgentError> {
        match (name, project_id) {
            (Some(name), None) => Ok(Self::Name { name, create }),
            (None, Some(id)) => Ok(Self::Id(id)),
            (Some(_), Some(_)) | (None, None) => Err(AgentError::Invalid(
                "send a name or a project_id, and not both".to_owned(),
            )),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Opened {
    pub text: String,
    /// The diagram of a project that was made now.
    pub new_diagram: Option<ItemId>,
}

/// Opens a project, or makes it. A project that already has the name is opened, never doubled.
///
/// # Errors
/// `NoProject`, `NoSuchName`, or `Invalid` when several projects have the name or it breaks the rules of a name.
pub fn open_project(db: &Db, wanted: Wanted) -> Result<Opened, AgentError> {
    let (name, create) = match wanted {
        Wanted::Id(id) => {
            let project = project(db, &id)?;
            return opened(db, project.id, "Opened");
        }
        Wanted::Name { name, create } => {
            // as it is saved, or it would not be found again
            let name = Field::Name.clean(&name).map_err(ProjectError::from)?;
            (name, create)
        }
    };
    if create && let Some(project) = projects::create_unless_named(db, &name)? {
        return Ok(Opened {
            new_diagram: Some(project.diagram_id),
            ..opened(db, project.id, "Created")?
        });
    }
    let mut same = projects::list(db)?;
    same.retain(|project| projects::is_same_name(&project.name, &name));
    match same.as_slice() {
        [] => Err(AgentError::NoSuchName(name.into())),
        [project] if create => opened(
            db,
            project.id,
            "This project already existed, so it was opened and not created",
        ),
        [project] => opened(db, project.id, "Opened"),
        several => Err(AgentError::Invalid(format!(
            "{} projects have this name. Ask the person which one, then send its project_id:\n{}",
            several.len(),
            text::projects(several, now())
        ))),
    }
}

fn opened(db: &Db, id: ItemId, what: &str) -> Result<Opened, AgentError> {
    let project = projects::open(db, id)?;
    let next = if project.components == 0 {
        "Its diagram is empty. Next: search_kit for the icons, then edit_diagram."
    } else {
        "Next: get_diagram to read it."
    };
    Ok(Opened {
        text: format!(
            "{what}:\n{}\nSend this project_id with every other tool. {next}",
            text::projects(&[project], now())
        ),
        new_diagram: None,
    })
}

fn project(db: &Db, id: &str) -> Result<ProjectSummary, AgentError> {
    let id = ItemId::parse(id.trim()).ok_or(AgentError::NoProject)?;
    projects::get(db, id).map_err(|error| match error {
        ProjectError::NotFound => AgentError::NoProject,
        error => error.into(),
    })
}

/// The 3 best icons for each text, on one line each.
///
/// # Errors
/// `NoProject`, `Invalid` over 30 texts, or when the kit cannot be read.
pub fn search_kit(
    db: &Db,
    kit: &Kit,
    project_id: &str,
    texts: &[String],
) -> Result<String, AgentError> {
    let project = project(db, project_id)?;
    if texts.is_empty() || texts.len() > MAX_TEXTS {
        return Err(AgentError::Invalid(format!(
            "send 1 to {MAX_TEXTS} texts in one call, not {}",
            texts.len()
        )));
    }
    let mut lines = Vec::with_capacity(texts.len());
    for text in texts {
        // without a text, the kit answers the last icons used
        let hits = if text.trim().is_empty() {
            Vec::new()
        } else {
            kit.search(db, text, Some(project.id), HITS)?
        };
        lines.push(text::hits(text, &hits));
    }
    Ok(lines.join("\n"))
}

/// The picture that an agent adds.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Source {
    Svg(String),
    /// In the linked folder.
    Path(String),
}

impl Source {
    /// # Errors
    /// `Invalid` with both, or with neither.
    pub fn new(svg: Option<String>, path: Option<String>) -> Result<Self, AgentError> {
        match (svg, path) {
            (Some(svg), None) => Ok(Self::Svg(svg)),
            (None, Some(path)) => Ok(Self::Path(path)),
            (Some(_), Some(_)) | (None, None) => Err(AgentError::Invalid(
                "send the text of an \"svg\" or the \"path\" of a file, and not both".to_owned(),
            )),
        }
    }
}

/// Adds a picture to a project, and answers the key to use as `icon`. `aliases` are other names to find it by.
///
/// # Errors
/// `NoProject`, `Invalid` without a name, `Folder` for a path that is not a picture of the linked folder, or `Import`
/// when the picture is refused.
pub fn import_asset(
    db: &Db,
    project_id: &str,
    name: &str,
    aliases: &[String],
    source: Source,
) -> Result<String, AgentError> {
    let project = project(db, project_id)?;
    if name.trim().is_empty() {
        return Err(AgentError::Invalid(
            "send the name of the picture".to_owned(),
        ));
    }
    import::check_aliases(aliases).map_err(|error| AgentError::Invalid(error.to_string()))?;
    // the import takes the name of a file: without an end of its own, "Node.js" would lose ".js"
    let file_name = format!("{name}.svg");
    let saved = match source {
        Source::Svg(svg) => import::import_asset(db, project.id, &file_name, svg.into_bytes())?,
        Source::Path(path) => {
            let data = sync::read_picture(project.folder.as_deref(), &path)?;
            import::import_asset(db, project.id, &file_name, data).map_err(|error| match error {
                // the reader can quote the file: it says nothing of one that is not a picture
                ImportError::Damaged(_) | ImportError::UnsupportedType => {
                    SyncError::NoPicture.into()
                }
                error => AgentError::from(error),
            })?
        }
    };
    if let AssetKey::Project(id) = saved.key
        && !saved.was_there
        && !aliases.is_empty()
    {
        import::rename_image(db, id, &saved.name, aliases)?;
    }
    let key = String::from(saved.key);
    let mut answer = format!("{key} {}", Value::from(saved.name));
    if saved.was_there {
        answer += "\nThe project had this picture already: it keeps its name.";
    }
    if saved.has_other_font {
        answer += "\nIts text uses a font that Horizon does not have: draw it as shapes to keep its look.";
    }
    Ok(answer)
}

/// The diagram as text, one line for each item.
///
/// # Errors
/// `NoProject`, or the error of the database.
pub fn get_diagram(db: &Db, project_id: &str) -> Result<String, AgentError> {
    let project = project(db, project_id)?;
    let DiagramView {
        diagram, revision, ..
    } = read(db, &project)?;
    Ok(text::diagram(&project, &diagram, revision))
}

fn read(db: &Db, project: &ProjectSummary) -> Result<DiagramView, AgentError> {
    // the person can delete the project at any moment
    ops::read_diagram(db, project.diagram_id)?.ok_or(AgentError::NoProject)
}

/// What a batch did. The agent reads the fields that are written.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Edited {
    pub revision: u32,
    /// The id of each `ref`.
    pub created: BTreeMap<String, String>,
    pub warnings: Vec<String>,
    #[serde(skip)]
    pub diagram_id: ItemId,
    #[serde(skip)]
    pub changed_ids: Vec<ItemId>,
}

/// Applies a batch: all of it, in one step of undo, or nothing.
///
/// # Errors
/// `NoProject`, or `Refused` with every problem in words.
pub fn edit_diagram(
    db: &Db,
    kit: &dyn IconLookup,
    project_id: &str,
    actor: Actor,
    mut operations: Vec<Value>,
) -> Result<Edited, AgentError> {
    let project = project(db, project_id)?;
    if operations.is_empty() {
        return Err(AgentError::Invalid(
            "this batch has no operation: send at least one".to_owned(),
        ));
    }
    let ids = ShortIds::of(&read(db, &project)?.diagram);
    // a batch that is too long is refused before anything reads it
    if operations.len() <= MAX_OPERATIONS {
        ids.lengthen(&mut operations);
    }
    let refused = |problems: Vec<OpError>| {
        AgentError::Refused(ids.shorten(explain::refusal(&problems, &operations)))
    };
    let request = BatchRequest {
        diagram_id: project.diagram_id,
        actor,
        operations: ops::parse(operations.clone()).map_err(refused)?,
        expected_revision: None,
    };
    let result = ops::apply_batch(db, kit, request).map_err(|error| match error {
        ApplyError::Refused(problems) => refused(problems),
        ApplyError::Db(error) => error.into(),
    })?;

    // the batch is saved: an error from here on would make the agent send it twice
    let after = read(db, &project).ok().map(|view| view.diagram);
    let ids = after.as_ref().map(ShortIds::of);
    let write = |id: ItemId| {
        ids.as_ref()
            .map_or_else(|| id.to_string(), |ids| ids.write(id))
    };
    let created = result.created.into_iter();
    Ok(Edited {
        revision: result.revision,
        created: created.map(|(name, id)| (name, write(id))).collect(),
        warnings: after.as_ref().map(text::warnings).unwrap_or_default(),
        diagram_id: project.diagram_id,
        changed_ids: result.changed_ids,
    })
}
