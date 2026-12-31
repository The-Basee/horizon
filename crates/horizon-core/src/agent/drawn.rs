//! What an agent sees of its work. The layout and the drawing are made by the interface: here they become an answer.

use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};
use specta::Type;

use super::{AgentError, project, read, text};
use crate::db::Db;
use crate::export::{Format, Picture};
use crate::import;
use crate::kit::{Kit, base64};
use crate::model::{AssetKey, Diagram, ItemId};
use crate::ops::{self, Actor, ApplyError, IconLookup};
use crate::projects::ProjectSummary;
use crate::sync;

/// The longest side of a picture for an agent, in pixels.
const MAX_SIDE: f32 = 1600.0;
/// More defects than this are counted, not listed.
const MAX_DEFECTS: usize = 20;

/// Something that breaks a rule of the layout, found by the interface.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct Defect {
    /// Such as `LABEL_OVERLAP`.
    pub code: String,
    pub items: Vec<ItemId>,
}

/// A diagram as the interface drew it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct Drawn {
    pub revision: u32,
    /// The whole picture.
    pub svg: String,
    pub defects: Vec<Defect>,
}

/// The diagram that an agent asks about, as it is now.
pub struct Subject {
    pub project: ProjectSummary,
    pub diagram: Diagram,
    pub revision: u32,
}

impl Subject {
    /// Without a component and without a group, there is nothing to draw.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.diagram.components.is_empty() && self.diagram.groups.is_empty()
    }
}

/// # Errors
/// `NoProject`, or the error of the database.
pub fn subject(db: &Db, project_id: &str) -> Result<Subject, AgentError> {
    let project = project(db, project_id)?;
    let view = read(db, &project)?;
    Ok(Subject {
        project,
        diagram: view.diagram,
        revision: view.revision,
    })
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Rendered {
    /// A PNG in base64. `None` for an empty diagram.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub png: Option<String>,
    /// For an agent that cannot see the picture.
    pub text: String,
}

/// The picture of a diagram for the eyes of an agent.
///
/// # Errors
/// When the picture cannot be read.
pub fn render(subject: &Subject, drawn: &Drawn) -> Result<Rendered, AgentError> {
    let picture = Picture::read(&drawn.svg)?;
    let png = picture.png_within(MAX_SIDE)?;
    Ok(Rendered {
        text: format!(
            "{}x{} px, revision {}, components={}{}",
            png.width,
            png.height,
            drawn.revision,
            subject.diagram.components.len(),
            missing(&picture)
        ),
        png: Some(base64(&png.bytes)),
    })
}

/// Said in place of a picture, a file or a new layout.
#[must_use]
pub fn nothing_to_draw() -> Rendered {
    Rendered {
        png: None,
        text: "The diagram is empty: there is nothing to draw. Fill it with edit_diagram."
            .to_owned(),
    }
}

fn missing(picture: &Picture) -> String {
    let letters: Vec<String> = picture.missing().iter().map(char::to_string).collect();
    if letters.is_empty() {
        return String::new();
    }
    format!(
        "\nHorizon has no font for these characters, so an empty box is drawn: {}",
        letters.join(" ")
    )
}

/// A defect in words: the names that are on the picture.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct NamedDefect {
    pub code: String,
    pub items: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Checked {
    /// Whether the layout has no defect.
    pub ok: bool,
    pub revision: u32,
    pub layout_defects: Vec<NamedDefect>,
    pub suggestions: Vec<String>,
}

/// What is wrong with the layout, and what is probably forgotten in the diagram. Without a kit, no icon is checked.
///
/// # Errors
/// When the icons cannot be read.
pub fn check(
    db: &Db,
    kit: Option<&Kit>,
    subject: &Subject,
    defects: &[Defect],
) -> Result<Checked, AgentError> {
    let diagram = &subject.diagram;
    let names = names(diagram);
    let name = |id: &ItemId| names.get(id).cloned().unwrap_or_else(|| id.to_string());
    let mut suggestions = Vec::new();
    if subject.is_empty() {
        suggestions.push("The diagram is empty: fill it with edit_diagram".to_owned());
    }
    if defects.len() > MAX_DEFECTS {
        let more = defects.len() - MAX_DEFECTS;
        suggestions.push(format!("{more} more layout defects are not listed"));
    }
    suggestions.extend(text::warnings(diagram));
    suggestions.extend(text::empty_groups(diagram));
    if let Some(kit) = kit {
        suggestions.extend(missing_icons(db, kit, diagram)?);
    }
    Ok(Checked {
        ok: defects.is_empty(),
        revision: subject.revision,
        layout_defects: defects
            .iter()
            .take(MAX_DEFECTS)
            .map(|defect| NamedDefect {
                code: defect.code.clone(),
                items: defect.items.iter().map(name).collect(),
            })
            .collect(),
        suggestions,
    })
}

/// A connection has its label, or its two ends.
fn names(diagram: &Diagram) -> HashMap<ItemId, String> {
    let components = diagram.components.iter().map(|it| (it.id, it.name.clone()));
    let groups = diagram.groups.iter().map(|it| (it.id, it.name.clone()));
    let mut names: HashMap<ItemId, String> = components.chain(groups).collect();
    for connection in &diagram.connections {
        let end = |id: &ItemId| names.get(id).map_or("", String::as_str);
        let name = connection.label.clone().unwrap_or_else(|| {
            format!("{} > {}", end(&connection.source), end(&connection.target))
        });
        names.insert(connection.id, name);
    }
    names
}

/// An icon can be gone: the pack of a cloud that is only on another computer, or a file that was not in the folder.
fn missing_icons(db: &Db, kit: &Kit, diagram: &Diagram) -> Result<Vec<String>, AgentError> {
    let components = diagram.components.iter().map(|it| (&it.name, &it.asset));
    let groups = diagram.groups.iter().map(|it| (&it.name, &it.asset));
    let used: Vec<(&String, &AssetKey)> = components
        .chain(groups)
        .filter_map(|(name, icon)| Some((name, icon.as_ref()?)))
        .collect();
    let keys: Vec<AssetKey> = used.iter().map(|(_, icon)| (*icon).clone()).collect();
    let found: HashSet<AssetKey> = kit
        .assets(db, &keys)?
        .into_iter()
        .map(|asset| asset.key)
        .collect();
    let gone = used.into_iter().filter(|(_, icon)| !found.contains(icon));
    Ok(text::limited(
        gone.map(|(name, icon)| {
            let what = match import::cloud_of(icon) {
                // the diagram is right: another icon would change it for everyone
                Some(cloud) => format!(
                    "Keep it: the person can import the official {cloud} pack on the Kit page"
                ),
                None => "Find another one with search_kit".to_owned(),
            };
            format!(
                "{}: its icon {} is missing. {what}",
                text::quoted(name),
                text::word(icon)
            )
        }),
        "icons are missing",
    ))
}

/// Computes every place again, in one step of undo. What the person pinned stays.
///
/// # Errors
/// `NoProject`, or the error of the database.
pub fn tidy_diagram(
    db: &Db,
    kit: &dyn IconLookup,
    subject: &Subject,
    actor: Actor,
) -> Result<ops::BatchResult, AgentError> {
    ops::tidy(db, kit, subject.project.diagram_id, actor).map_err(|error| match error {
        // the only thing to refuse: the person deleted the project
        ApplyError::Refused(_) => AgentError::NoProject,
        ApplyError::Db(error) => error.into(),
    })
}

/// Whether a picture can have this name, before the interface draws it.
///
/// # Errors
/// `Folder` without a linked folder or with a wrong name, `Invalid` for an empty diagram.
pub fn may_export(subject: &Subject, name: &str, format: Format) -> Result<(), AgentError> {
    if subject.project.folder.is_none() {
        return Err(sync::SyncError::NotLinked.into());
    }
    sync::check_name(name, format)?;
    if subject.is_empty() {
        return Err(AgentError::Invalid(nothing_to_draw().text));
    }
    Ok(())
}

/// Writes the picture in the linked folder, and answers where.
///
/// # Errors
/// `Folder` when the file is refused.
pub fn export_diagram(
    db: &Db,
    subject: &Subject,
    drawn: &Drawn,
    name: &str,
    format: Format,
) -> Result<String, AgentError> {
    let picture = Picture::read(&drawn.svg)?;
    let (bytes, size) = match format {
        Format::Png => {
            let png = picture.png_within(f32::INFINITY)?;
            (png.bytes, format!(" {}x{} px,", png.width, png.height))
        }
        Format::Svg | Format::Pdf => (picture.write(format, 1.0)?, String::new()),
    };
    let path = sync::export(db, subject.project.id, name, format, &bytes)?;
    let smaller = if picture.page_scale(format) < 1.0 {
        "\nThe page was made smaller: no PDF is so long."
    } else {
        ""
    };
    Ok(format!(
        "Wrote {path} in the linked folder,{size} revision {}{smaller}{}",
        drawn.revision,
        missing(&picture)
    ))
}
