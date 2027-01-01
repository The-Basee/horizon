use std::collections::{BTreeMap, HashSet};
use std::fmt;

use rusqlite::{Connection as Sqlite, OptionalExtension};
use serde::{Serialize, de::IgnoredAny};
use specta::Type;

use super::apply::{Applied, apply};
use super::changes::describe;
use super::{Change, IconLookup, OpError, Operation, Patch};
use crate::db::{Db, DbError, diagram};
use crate::model::{Diagram, ErrorCode, Field, ItemId, Problem};
use crate::projects::now;

/// The batches of a diagram that undo can go back over.
const MAX_HISTORY: u32 = 200;
/// The layouts of a diagram that are kept: undo goes further, without the exact places.
const MAX_LAYOUTS: u32 = 50;

/// Who made a change.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(into = "String")]
#[specta(type = String)]
pub enum Actor {
    User,
    Agent(String),
    /// The linked folder: git, or an editor of the person.
    File,
}

impl Actor {
    /// # Errors
    /// When the name breaks the rules of a name.
    pub fn agent(name: &str) -> Result<Self, Problem> {
        Field::Name.clean(name).map(Self::Agent)
    }
}

impl fmt::Display for Actor {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::User => f.write_str("user"),
            Self::File => f.write_str("file"),
            Self::Agent(name) => write!(f, "agent:{name}"),
        }
    }
}

impl From<Actor> for String {
    fn from(actor: Actor) -> Self {
        actor.to_string()
    }
}

#[derive(Debug, Clone)]
pub struct BatchRequest {
    pub diagram_id: ItemId,
    pub actor: Actor,
    pub operations: Vec<Operation>,
    /// The revision the caller has read. When the diagram has another one, the batch is refused.
    pub expected_revision: Option<u32>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct BatchResult {
    pub revision: u32,
    /// The id of each `ref`.
    pub created: BTreeMap<String, ItemId>,
    pub changed_ids: Vec<ItemId>,
}

/// What undo or redo did.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct HistoryStep {
    pub revision: u32,
    pub changed_ids: Vec<ItemId>,
    /// The batch that was taken back or done again, and who made it.
    pub change: Change,
}

/// Why nothing was applied.
#[derive(Debug, thiserror::Error)]
pub enum ApplyError {
    #[error("the batch has {} problems", .0.len())]
    Refused(Vec<OpError>),
    #[error(transparent)]
    Db(#[from] DbError),
}

impl From<rusqlite::Error> for ApplyError {
    fn from(error: rusqlite::Error) -> Self {
        Self::Db(error.into())
    }
}

/// The only way to change a diagram, for the person and for the agents: all the operations or none, saved when this
/// returns, and undone in one step. An empty batch changes nothing, not even the revision.
///
/// # Errors
/// `Refused` with all the problems of the batch, or the error of the database.
pub fn apply_batch(
    db: &Db,
    kit: &dyn IconLookup,
    request: BatchRequest,
) -> Result<BatchResult, ApplyError> {
    if let Actor::Agent(_) = request.actor {
        check_offered(&request.operations)?;
    }
    apply_all(db, kit, request)
}

/// Tidy up for an agent: every place is computed again, and what the person pinned stays. One step of undo.
///
/// # Errors
/// `Refused` when there is no such diagram, or the error of the database.
pub(crate) fn tidy(
    db: &Db,
    kit: &dyn IconLookup,
    diagram_id: ItemId,
    actor: Actor,
) -> Result<BatchResult, ApplyError> {
    let request = BatchRequest {
        diagram_id,
        actor,
        operations: vec![Operation::Relayout {}],
        expected_revision: None,
    };
    apply_all(db, kit, request)
}

fn apply_all(
    db: &Db,
    kit: &dyn IconLookup,
    request: BatchRequest,
) -> Result<BatchResult, ApplyError> {
    let BatchRequest {
        diagram_id,
        actor,
        operations,
        expected_revision,
    } = request;
    db.write(|db| {
        let (before, revision) = diagram::load(db, diagram_id)?.ok_or_else(|| {
            refused(
                ErrorCode::UnknownItem,
                format!("no diagram has the id {diagram_id}"),
            )
        })?;
        if let Some(expected) = expected_revision.filter(|expected| *expected != revision) {
            return Err(refused(
                ErrorCode::RevisionChanged,
                format!("the diagram is at revision {revision}, not {expected}: read it again"),
            ));
        }
        if operations.is_empty() {
            return Ok(BatchResult {
                revision,
                created: BTreeMap::new(),
                changed_ids: Vec::new(),
            });
        }
        let is_relayout = (operations.iter()).any(|it| matches!(it, Operation::Relayout {}));
        let Applied {
            diagram: after,
            created,
        } = apply(before.clone(), operations, kit, &imported(db, diagram_id)?)
            .map_err(ApplyError::Refused)?;

        let result = save_batch(db, diagram_id, &actor, (&before, &after), revision + 1)?;
        if is_relayout {
            keep_layout(db, diagram_id, result.revision, None)?;
        }
        Ok(BatchResult { created, ..result })
    })
}

/// Puts another diagram in the place of this one, as one batch: only what differs changes, and undo takes it back.
///
/// # Errors
/// `Refused` when the diagram does not have this revision any more.
pub(crate) fn replace_diagram(
    db: &Db,
    diagram_id: ItemId,
    after: &Diagram,
    expected_revision: u32,
    actor: &Actor,
) -> Result<BatchResult, ApplyError> {
    db.write(|db| match diagram::load(db, diagram_id)? {
        Some((before, revision)) if revision == expected_revision => {
            save_batch(db, diagram_id, actor, (&before, after), revision + 1).map_err(Into::into)
        }
        _ => Err(refused(
            ErrorCode::RevisionChanged,
            "the diagram changed: read it again".to_owned(),
        )),
    })
}

fn save_batch(
    db: &Sqlite,
    diagram_id: ItemId,
    actor: &Actor,
    (before, after): (&Diagram, &Diagram),
    revision: u32,
) -> Result<BatchResult, DbError> {
    let forward = Patch::between(before, after);
    let batch = Batch {
        id: ItemId::new(),
        diagram_id,
        revision,
        inverse: Patch::between(after, before),
    };
    diagram::save(db, diagram_id, &forward, revision)?;
    batch.save(db, actor, &forward)?;
    touch(db, diagram_id, batch.id.created_at())?;
    Ok(BatchResult {
        revision,
        created: BTreeMap::new(),
        changed_ids: forward.changed_ids(),
    })
}

/// Takes back the last batch, whoever made it. `None` when there is nothing to take back.
///
/// # Errors
/// The error of the database.
pub fn undo(db: &Db, diagram_id: ItemId) -> Result<Option<HistoryStep>, DbError> {
    step(
        db,
        diagram_id,
        "SELECT id, actor, created_at, forward, inverse, revision - 1 AS same FROM batches
         WHERE diagram_id = ?1 AND undone = 0 ORDER BY revision DESC LIMIT 1",
        true,
    )
}

/// Does again the last batch that was undone. `None` when there is none, or when a change came after the undo.
///
/// # Errors
/// The error of the database.
pub fn redo(db: &Db, diagram_id: ItemId) -> Result<Option<HistoryStep>, DbError> {
    step(
        db,
        diagram_id,
        "SELECT id, actor, created_at, forward, inverse, revision AS same FROM batches
         WHERE diagram_id = ?1 AND undone = 1 ORDER BY revision LIMIT 1",
        false,
    )
}

fn step(
    db: &Db,
    diagram_id: ItemId,
    next: &str,
    undone: bool,
) -> Result<Option<HistoryStep>, DbError> {
    db.write(|db| {
        let Some((now_shown, revision)) = diagram::load(db, diagram_id)? else {
            return Ok(None);
        };
        let found = db
            .prepare_cached(next)?
            .query_row([diagram_id.to_string()], |row| {
                let change = Change {
                    id: diagram::word(row, "id")?,
                    text: String::new(),
                    actor: row.get("actor")?,
                    at: row.get("created_at")?,
                };
                let patches: (String, String) = (row.get("forward")?, row.get("inverse")?);
                let same: u32 = row.get("same")?;
                Ok((change, patches, same))
            })
            .optional()?;
        let Some((mut change, (forward, inverse), same)) = found else {
            return Ok(None);
        };
        let read = |text: &str| serde_json::from_str::<Patch>(text).map_err(|_| DbError::Damaged);
        let (forward, inverse) = (read(&forward)?, read(&inverse)?);
        change.text = describe(&forward, &inverse, &now_shown);
        let patch = if undone { inverse } else { forward };
        let revision = revision + 1;
        diagram::save(db, diagram_id, &patch, revision)?;
        db.prepare_cached("UPDATE batches SET undone = ?2 WHERE id = ?1")?
            .execute((change.id.to_string(), undone))?;
        // the diagram is again what it was at that revision, so its places are too
        db.prepare_cached(
            "INSERT INTO layouts (diagram_id, revision, diagram, geometry)
             SELECT diagram_id, ?3, diagram, geometry FROM layouts
             WHERE diagram_id = ?1 AND revision = ?2 AND geometry IS NOT NULL",
        )?
        .execute((diagram_id.to_string(), same, revision))?;
        touch(db, diagram_id, now())?;
        Ok(Some(HistoryStep {
            revision,
            changed_ids: patch.changed_ids(),
            change,
        }))
    })
}

struct Batch {
    id: ItemId,
    diagram_id: ItemId,
    revision: u32,
    inverse: Patch,
}

impl Batch {
    /// What was undone can no longer be done again, and the oldest batches go.
    fn save(&self, db: &Sqlite, actor: &Actor, forward: &Patch) -> Result<(), DbError> {
        let diagram = self.diagram_id.to_string();
        db.prepare_cached("DELETE FROM batches WHERE diagram_id = ?1 AND undone = 1")?
            .execute([&diagram])?;
        db.prepare_cached(
            "INSERT INTO batches (id, diagram_id, revision, actor, forward, inverse, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        )?
        .execute((
            self.id.to_string(),
            &diagram,
            self.revision,
            actor.to_string(),
            json(forward)?,
            json(&self.inverse)?,
            self.id.created_at(),
        ))?;
        db.prepare_cached(
            "DELETE FROM batches WHERE diagram_id = ?1 AND revision <=
               (SELECT revision FROM batches WHERE diagram_id = ?1 ORDER BY revision DESC LIMIT 1 OFFSET ?2)",
        )?
        .execute((&diagram, MAX_HISTORY))?;
        Ok(())
    }
}

fn json(value: &impl Serialize) -> Result<String, DbError> {
    serde_json::to_string(value)
        .map_err(|error| rusqlite::Error::ToSqlConversionFailure(Box::new(error)).into())
}

/// The project changed now: the lists of projects show it.
pub(crate) fn touch(db: &Sqlite, diagram_id: ItemId, now: i64) -> Result<(), DbError> {
    db.prepare_cached(
        "UPDATE projects SET updated_at = ?2 WHERE id = (SELECT project_id FROM diagrams WHERE id = ?1)",
    )?
    .execute((diagram_id.to_string(), now))?;
    Ok(())
}

/// The pictures the person added to this project.
fn imported(db: &Sqlite, diagram_id: ItemId) -> Result<HashSet<ItemId>, DbError> {
    let mut statement = db.prepare_cached(
        "SELECT a.id FROM assets a JOIN diagrams d ON d.project_id = a.project_id WHERE d.id = ?1",
    )?;
    let ids = statement
        .query_map([diagram_id.to_string()], |row| row.get::<_, String>(0))?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(ids.iter().filter_map(|id| ItemId::parse(id)).collect())
}

fn check_offered(operations: &[Operation]) -> Result<(), ApplyError> {
    let errors: Vec<OpError> = (0u32..)
        .zip(operations)
        .filter(|(_, operation)| !operation.offered_to_agents())
        .map(|(index, operation)| {
            let message = match operation {
                Operation::Pin { .. } | Operation::Unpin { .. } | Operation::Relayout {} => {
                    "positions are chosen by Horizon: only the person can pin, unpin or tidy up"
                }
                _ => "there are no groups: the person draws rectangles around the components",
            };
            OpError::new(Some(index), Problem::new(ErrorCode::InvalidValue, message))
        })
        .collect();
    if errors.is_empty() {
        Ok(())
    } else {
        Err(ApplyError::Refused(errors))
    }
}

fn refused(code: ErrorCode, message: String) -> ApplyError {
    ApplyError::Refused(vec![OpError::new(None, Problem::new(code, message))])
}

/// A diagram, and what travels beside it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct DiagramView {
    pub diagram: Diagram,
    pub revision: u32,
    /// The saved places, as the JSON text the layout wrote. `null` when they are missing or older than the diagram.
    pub geometry: Option<String>,
    /// Without `geometry`: what the new layout stays close to. `null` when everything must be placed again.
    pub previous: Option<SavedLayout>,
}

/// The last places that were saved, with the diagram they were computed for.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct SavedLayout {
    pub diagram: Diagram,
    pub geometry: String,
}

/// The largest layout that is saved, in bytes.
pub const MAX_GEOMETRY_BYTES: usize = 2 * 1024 * 1024;

/// `None` when no diagram has this id, or when its project is in the trash.
///
/// # Errors
/// The error of the database.
pub fn read_diagram(db: &Db, id: ItemId) -> Result<Option<DiagramView>, DbError> {
    db.read(|db| {
        let Some((diagram, revision)) = diagram::load(db, id)? else {
            return Ok(None);
        };
        let last: Option<(u32, Option<String>, Option<String>)> = db
            .prepare_cached(
                "SELECT revision, diagram, geometry FROM layouts WHERE diagram_id = ?1
                 ORDER BY revision DESC LIMIT 1",
            )?
            .query_row([id.to_string()], |row| {
                Ok((row.get(0)?, row.get(1)?, row.get(2)?))
            })
            .optional()?;
        let (geometry, previous) = match last {
            Some((saved, _, geometry)) if saved == revision => (geometry, None),
            Some((_, Some(before), Some(geometry))) => {
                // written by another version of the app: everything is placed again
                let before = serde_json::from_str(&before).ok();
                (
                    None,
                    before.map(|diagram| SavedLayout { diagram, geometry }),
                )
            }
            _ => (None, None),
        };
        Ok(Some(DiagramView {
            diagram,
            revision,
            geometry,
            previous,
        }))
    })
}

/// Keeps the places the layout computed. Does nothing when the diagram has another revision by now.
///
/// # Errors
/// `Refused` when the text is over 2 MB or is not JSON, or the error of the database.
pub fn save_layout(db: &Db, id: ItemId, revision: u32, geometry: &str) -> Result<(), ApplyError> {
    if geometry.len() > MAX_GEOMETRY_BYTES {
        return Err(refused(
            ErrorCode::TooLong,
            "a layout has at most 2 MB".to_owned(),
        ));
    }
    if serde_json::from_str::<IgnoredAny>(geometry).is_err() {
        return Err(refused(
            ErrorCode::InvalidValue,
            "a layout is JSON".to_owned(),
        ));
    }
    db.write(|db| {
        match diagram::load(db, id)? {
            Some((diagram, now)) if now == revision => {
                keep_layout(db, id, revision, Some((&json(&diagram)?, geometry)))?;
            }
            _ => {}
        }
        Ok(())
    })
}

/// Without places, the next layout starts again from nothing. The oldest ones go.
fn keep_layout(
    db: &Sqlite,
    id: ItemId,
    revision: u32,
    places: Option<(&str, &str)>,
) -> Result<(), DbError> {
    let id = id.to_string();
    db.prepare_cached(
        "INSERT INTO layouts (diagram_id, revision, diagram, geometry) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT DO UPDATE SET diagram = excluded.diagram, geometry = excluded.geometry",
    )?
    .execute((
        &id,
        revision,
        places.map(|(diagram, _)| diagram),
        places.map(|(_, geometry)| geometry),
    ))?;
    db.prepare_cached(
        "DELETE FROM layouts WHERE diagram_id = ?1 AND revision <=
           (SELECT revision FROM layouts WHERE diagram_id = ?1 ORDER BY revision DESC LIMIT 1 OFFSET ?2)",
    )?
    .execute((&id, MAX_LAYOUTS))?;
    Ok(())
}
