//! A project beside the code: `arch.md` and `horizon/` in a folder of the person, in step with the database.
//!
//! The file of a person is never lost. Only the known files are written, a file that changed on both sides waits for
//! an answer, and one that cannot be read is left as it is.

mod assets;
mod exported;
mod files;
mod picked;
mod state;
#[cfg(test)]
mod tests;

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};

use rusqlite::{OptionalExtension, params};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::db::{Db, DbError, diagram};
use crate::document::{self, DocumentError, hash};
use crate::model::{Diagram, FileError, ItemId, MAX_FILE_BYTES, read_file, write_file};
use crate::ops::{Actor, ApplyError, BatchResult, replace_diagram};
use crate::projects::{self, ProjectError, ProjectSummary, now};

pub use exported::{check_name, export};
pub use files::TEMPORARY;
pub(crate) use picked::read_picture;
use state::{Action, action};

const DOCUMENT: &str = "arch.md";
const FOLDER: &str = "horizon";
const DIAGRAM: &str = "horizon/diagram.json";
const PICTURE: &str = "horizon/diagram.svg";
const MAX_DOCUMENT: usize = 1024 * 1024;

/// One pass at a time: the watcher and the window can ask together.
static ONE_PASS: Mutex<()> = Mutex::new(());

#[derive(Debug, thiserror::Error)]
pub enum SyncError {
    #[error("this folder cannot be read: {0}")]
    Folder(io::Error),
    #[error("this folder is already linked to {0}")]
    Taken(String),
    #[error("there is no Horizon diagram in this folder")]
    Empty,
    #[error("{0}")]
    File(String),
    #[error("the project {0} already has this diagram. Look in the trash too")]
    SameDiagram(String),
    #[error("the other version could not be kept, so nothing was changed: {0}")]
    Backup(io::Error),
    #[error(
        "this project has no linked folder. Ask the person to link one in Horizon, with \"Link to a folder\" in the bar of the project"
    )]
    NotLinked,
    #[error(
        "\"{0}\" cannot be the name of the file: use 1 to 81 letters from a to z, digits, spaces, dots, _ and -, starting with a letter or a digit. It is never a path"
    )]
    FileName(String),
    #[error(
        "{0} is there already, and it is not a picture that Horizon exported. Use another name"
    )]
    NotOurs(String),
    #[error(
        "there is no picture at this path. Send the path of an SVG, PNG, JPG or WebP file inside the linked folder, such as \"docs/logo.svg\""
    )]
    NoPicture,
    #[error("nothing was written: {0}")]
    NotWritten(io::Error),
    #[error(transparent)]
    Project(#[from] ProjectError),
}

impl From<DbError> for SyncError {
    fn from(error: DbError) -> Self {
        Self::Project(error.into())
    }
}

impl From<rusqlite::Error> for SyncError {
    fn from(error: rusqlite::Error) -> Self {
        DbError::from(error).into()
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum FileState {
    /// Changed here and in the folder: the person chooses.
    Conflict,
    /// Not written until it can be read again.
    Invalid,
    /// The folder refuses to be written.
    NotSaved,
}

/// A file that is not in step, and why.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct FileProblem {
    pub path: String,
    pub state: FileState,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct FolderState {
    pub folder: String,
    /// The folder is not there: a disk that was removed, or another name.
    pub is_missing: bool,
    /// Empty when all is in step.
    pub problems: Vec<FileProblem>,
}

/// What a pass read from the folder.
#[derive(Debug, Default)]
pub struct Loaded {
    pub diagram: Option<(ItemId, BatchResult)>,
    /// The hash of the new text.
    pub document: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum Keep {
    Mine,
    File,
}

/// Links a project to a folder, in place of the one it had. Nothing is written yet: `sync` does it.
///
/// # Errors
/// `Taken` when another project has this folder.
pub fn link(db: &Db, project: ItemId, folder: &Path) -> Result<(), SyncError> {
    let folder = real_folder(folder)?;
    db.write(|db| {
        projects::find(db, project)?;
        if let Some((id, name)) = owner(db, &folder)?
            && id != project
        {
            return Err(SyncError::Taken(name));
        }
        db.execute(
            "DELETE FROM synced_files WHERE project_id = ?1
             AND NOT EXISTS (SELECT 1 FROM projects WHERE id = ?1 AND folder_path = ?2)",
            params![project.to_string(), folder],
        )?;
        db.execute(
            "UPDATE projects SET folder_path = ?2 WHERE id = ?1",
            params![project.to_string(), folder],
        )?;
        Ok(())
    })
}

/// The files stay in the folder.
///
/// # Errors
/// The error of the database.
pub fn unlink(db: &Db, project: ItemId) -> Result<(), SyncError> {
    db.write(|db| {
        let id = project.to_string();
        db.execute(
            "UPDATE projects SET folder_path = NULL WHERE id = ?1",
            [&id],
        )?;
        db.execute("DELETE FROM synced_files WHERE project_id = ?1", [&id])?;
        Ok(())
    })
}

/// The project of a folder: the one that is linked to it, or a new one made from its files.
///
/// # Errors
/// When the folder has no diagram and no document, or when they cannot be read.
pub fn open_folder(db: &Db, folder: &Path) -> Result<ProjectSummary, SyncError> {
    let path = real_folder(folder)?;
    if let Some((id, name)) = db.read(|db| Ok(owner(db, &path)))?? {
        return projects::get(db, id)
            .map_err(|_| SyncError::Taken(format!("{name}, in the trash")));
    }
    let root = Path::new(&path);
    let diagram = read_diagram_file(root).map_err(|problem| SyncError::File(problem.message))?;
    let document = read_document_file(root).map_err(|problem| SyncError::File(problem.message))?;
    if diagram.is_none() && document.is_none() {
        return Err(SyncError::Empty);
    }
    if let Some((diagram, _)) = &diagram
        && let Some(name) = db.read(|db| Ok(other_owner(db, diagram, None)?))?
    {
        return Err(SyncError::SameDiagram(name));
    }
    let title = diagram
        .map(|(diagram, _)| diagram.title)
        .unwrap_or_default();
    let name = if title.trim().is_empty() {
        root.file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned()
    } else {
        title
    };
    let project = projects::create(db, &name, None)?;
    link(db, project.id, root)?;
    Ok(projects::get(db, project.id)?)
}

/// Compares the two sides of each file and brings them in step. `picture` is the SVG of the diagram, when the
/// interface has drawn it. `None` without a folder.
///
/// # Errors
/// The error of the database. A problem with a file is in the answer.
pub fn sync(
    db: &Db,
    project: ItemId,
    picture: Option<&str>,
) -> Result<Option<(FolderState, Loaded)>, SyncError> {
    let _one = ONE_PASS.lock().unwrap_or_else(PoisonError::into_inner);
    let Some(folder) = projects::get(db, project)?.folder else {
        return Ok(None);
    };
    let mut loaded = Loaded::default();
    let mut state = FolderState {
        is_missing: !Path::new(&folder).is_dir(),
        folder,
        problems: Vec::new(),
    };
    if state.is_missing {
        return Ok(Some((state, loaded)));
    }
    let pass = Pass {
        db,
        project,
        root: PathBuf::from(&state.folder),
    };
    match pass.diagram(None)? {
        Ok(found) => {
            loaded.diagram = found;
            // not the picture of the diagram before, nor one alone on a branch without the diagram
            if let Some(picture) = picture
                && loaded.diagram.is_none()
                && pass.root.join(DIAGRAM).is_file()
                && let Err(problem) = pass.picture(picture)?
            {
                state.problems.push(problem);
            }
        }
        Err(problem) => state.problems.push(problem),
    }
    match pass.document(None)? {
        Ok(found) => loaded.document = found,
        Err(problem) => state.problems.push(problem),
    }
    Ok(Some((state, loaded)))
}

/// Answers a conflict. The version that is not chosen is kept in `backups` first.
///
/// # Errors
/// `Backup` when it cannot be kept. Nothing changes then.
pub fn resolve(
    db: &Db,
    project: ItemId,
    path: &str,
    keep: Keep,
    backups: &Path,
) -> Result<Loaded, SyncError> {
    let _one = ONE_PASS.lock().unwrap_or_else(PoisonError::into_inner);
    let folder = projects::get(db, project)?.folder.ok_or(SyncError::Empty)?;
    let pass = Pass {
        db,
        project,
        root: PathBuf::from(folder),
    };
    let choice = Some((keep, backups));
    let mut loaded = Loaded::default();
    let refused = |problem: FileProblem| SyncError::File(problem.message);
    match path {
        DIAGRAM => loaded.diagram = pass.diagram(choice)?.map_err(refused)?,
        DOCUMENT => loaded.document = pass.document(choice)?.map_err(refused)?,
        _ => return Err(SyncError::Empty),
    }
    Ok(loaded)
}

/// The answer of the person to a conflict, and where the other version goes.
type Choice<'a> = Option<(Keep, &'a Path)>;
/// The outside error stops the pass, the inside one is about this file only.
type Step<T> = Result<Result<Option<T>, FileProblem>, SyncError>;

struct Pass<'a> {
    db: &'a Db,
    project: ItemId,
    root: PathBuf,
}

impl Pass<'_> {
    fn diagram(&self, choice: Choice) -> Step<(ItemId, BatchResult)> {
        let id = projects::get(self.db, self.project)?.diagram_id;
        let (mine, revision) = self
            .db
            .read(|db| diagram::load(db, id))?
            .ok_or(ProjectError::NotFound)?;
        let (file, bytes) = match read_diagram_file(&self.root) {
            Ok(found) => found.unzip(),
            Err(problem) => return Ok(Err(problem)),
        };
        let synced = self.synced(DIAGRAM)?;
        // the hash of what they say: spaces and the order of the lists do not count
        let text = write_file(&mine);
        let file_text = file.as_ref().map(write_file);
        let is_new = synced.is_none() && mine == Diagram::default();
        let mine_hash = (!is_new || file.is_none()).then(|| hash(text.as_bytes()));
        let file_hash = file_text.as_ref().map(|text| hash(text.as_bytes()));

        let next = action(
            mine_hash.as_deref(),
            file_hash.as_deref(),
            synced.as_deref(),
        );
        let next = match decide(next, choice, DIAGRAM, &text, bytes.as_deref())? {
            Ok(next) => next,
            Err(problem) => return Ok(Err(problem)),
        };
        match (next, file) {
            (Action::Write, _) => {
                let written = files::make_folder(&self.root.join(FOLDER))
                    .and_then(|()| self.write_assets(&mine))
                    .and_then(|()| {
                        files::write(&self.root.join(DIAGRAM), text.as_bytes(), bytes.as_deref())
                    });
                if let Err(error) = written {
                    return Ok(not_saved(DIAGRAM, &error));
                }
                self.remember(DIAGRAM, &hash(text.as_bytes()))?;
                self.remove_old_assets(&mine)?;
            }
            (Action::Load, Some(file)) => {
                if let Some(name) = self.db.read(|db| Ok(other_owner(db, &file, Some(id))?))? {
                    let message = format!("it has the same items as the project {name}");
                    return Ok(Err(invalid(DIAGRAM, message)));
                }
                self.load_assets(&file)?;
                let result = match replace_diagram(self.db, id, &file, revision, &Actor::File) {
                    Ok(result) => result,
                    // changed in between: the next pass sees it
                    Err(ApplyError::Refused(_)) => return Ok(Ok(None)),
                    Err(ApplyError::Db(error)) => return Err(error.into()),
                };
                self.remember(DIAGRAM, &file_hash.unwrap_or_default())?;
                return Ok(Ok(Some((id, result))));
            }
            (Action::Remember, _) => self.remember(DIAGRAM, &hash(text.as_bytes()))?,
            _ => {}
        }
        Ok(Ok(None))
    }

    fn document(&self, choice: Choice) -> Step<String> {
        let mine = document::read(self.db, self.project).map_err(unexpected)?;
        let file = match read_document_file(&self.root) {
            Ok(file) => file,
            Err(problem) => return Ok(Err(problem)),
        };
        let synced = self.synced(DOCUMENT)?;
        let file_hash = file.as_ref().map(|text| hash(text.as_bytes()));
        let mine_hash = mine.as_ref().map(|mine| mine.hash.as_str());
        let mine_text = mine.as_ref().map_or("", |mine| &mine.markdown);
        let seen = file.as_ref().map(String::as_bytes);

        let next = action(mine_hash, file_hash.as_deref(), synced.as_deref());
        let next = match decide(next, choice, DOCUMENT, mine_text, seen)? {
            Ok(next) => next,
            Err(problem) => return Ok(Err(problem)),
        };
        match (next, file.clone(), mine_hash) {
            (Action::Write, _, Some(mine_hash)) => {
                let path = files::real_path(&self.root, DOCUMENT);
                if let Err(error) = files::write(&path, mine_text.as_bytes(), seen) {
                    return Ok(not_saved(DOCUMENT, &error));
                }
                self.remember(DOCUMENT, mine_hash)?;
            }
            (Action::Load, Some(text), _) => {
                match document::save(self.db, self.project, text, mine_hash, &Actor::File) {
                    Ok(saved) => {
                        self.remember(DOCUMENT, &saved.hash)?;
                        return Ok(Ok(Some(saved.hash)));
                    }
                    Err(DocumentError::Changed { .. }) => {}
                    Err(error) => return Err(unexpected(error)),
                }
            }
            (Action::Remember, _, Some(mine_hash)) => self.remember(DOCUMENT, mine_hash)?,
            _ => {}
        }
        Ok(Ok(None))
    }

    /// Only written: a change made outside is replaced.
    fn picture(&self, svg: &str) -> Step<()> {
        let path = self.root.join(PICTURE);
        let written = files::make_folder(&self.root.join(FOLDER)).and_then(|()| {
            let seen = files::read(&path, usize::MAX)?;
            if seen.as_deref() == Some(svg.as_bytes()) {
                return Ok(());
            }
            files::write(&path, svg.as_bytes(), seen.as_deref())
        });
        match written {
            Ok(()) => Ok(Ok(None)),
            Err(error) => Ok(not_saved(PICTURE, &error)),
        }
    }

    fn synced(&self, path: &str) -> Result<Option<String>, SyncError> {
        Ok(self.db.read(|db| {
            Ok(db
                .prepare_cached(
                    "SELECT synced_hash FROM synced_files WHERE project_id = ?1 AND path = ?2",
                )?
                .query_row([&self.project.to_string(), path], |row| row.get(0))
                .optional()?)
        })?)
    }

    fn remember(&self, path: &str, hash: &str) -> Result<(), SyncError> {
        self.db.write(|db| {
            db.prepare_cached(
                "INSERT INTO synced_files (project_id, path, synced_hash, state) VALUES (?1, ?2, ?3, 'ok')
                 ON CONFLICT (project_id, path) DO UPDATE SET synced_hash = excluded.synced_hash",
            )?
            .execute([&self.project.to_string(), path, hash])?;
            Ok(())
        })
    }
}

/// Turns the answer of the person into an action, after the other version is kept.
fn decide(
    next: Action,
    choice: Choice,
    path: &str,
    mine: &str,
    file: Option<&[u8]>,
) -> Result<Result<Action, FileProblem>, SyncError> {
    if next != Action::Ask {
        return Ok(Ok(next));
    }
    let Some((keep, backups)) = choice else {
        return Ok(Err(FileProblem {
            path: path.to_owned(),
            state: FileState::Conflict,
            message: "it changed here and in the folder".to_owned(),
        }));
    };
    let (next, other) = match keep {
        Keep::Mine => (Action::Write, file.unwrap_or_default()),
        Keep::File => (Action::Load, mine.as_bytes()),
    };
    let name = path.replace('/', "-");
    fs::create_dir_all(backups)
        .and_then(|()| fs::write(backups.join(format!("{}-{name}", now())), other))
        .map_err(SyncError::Backup)?;
    Ok(Ok(next))
}

fn invalid(path: &str, message: String) -> FileProblem {
    FileProblem {
        path: path.to_owned(),
        state: FileState::Invalid,
        message,
    }
}

fn not_saved<T>(path: &str, error: &io::Error) -> Result<Option<T>, FileProblem> {
    // the next pass looks at the new file
    if error.kind() == io::ErrorKind::ResourceBusy {
        return Ok(None);
    }
    Err(FileProblem {
        path: path.to_owned(),
        state: FileState::NotSaved,
        message: error.to_string(),
    })
}

fn unexpected(error: DocumentError) -> SyncError {
    match error {
        DocumentError::Project(error) => error.into(),
        other => SyncError::File(other.to_string()),
    }
}

/// The diagram and the exact bytes it was read from.
fn read_diagram_file(root: &Path) -> Result<Option<(Diagram, Vec<u8>)>, FileProblem> {
    let is_link = fs::symlink_metadata(root.join(FOLDER)).is_ok_and(|about| !about.is_dir());
    if is_link {
        return Err(invalid(
            DIAGRAM,
            "horizon is a link or a file, not a folder".to_owned(),
        ));
    }
    let bytes = files::read(&root.join(DIAGRAM), MAX_FILE_BYTES)
        .map_err(|error| invalid(DIAGRAM, error.to_string()))?;
    let Some(bytes) = bytes else { return Ok(None) };
    let text = std::str::from_utf8(&bytes)
        .map_err(|_| invalid(DIAGRAM, "it is not a text in UTF-8".to_owned()))?;
    if let Some(line) = conflict_line(text) {
        return Err(invalid(DIAGRAM, git_conflict(line)));
    }
    let diagram =
        read_file(text).map_err(|error: FileError| invalid(DIAGRAM, error.to_string()))?;
    Ok(Some((diagram, bytes)))
}

fn read_document_file(root: &Path) -> Result<Option<String>, FileProblem> {
    let path = files::real_path(root, DOCUMENT);
    let bytes =
        files::read(&path, MAX_DOCUMENT).map_err(|error| invalid(DOCUMENT, error.to_string()))?;
    let Some(bytes) = bytes else { return Ok(None) };
    let text = String::from_utf8(bytes)
        .map_err(|_| invalid(DOCUMENT, "it is not a text in UTF-8".to_owned()))?;
    match conflict_line(&text) {
        Some(line) => Err(invalid(DOCUMENT, git_conflict(line))),
        None => Ok(Some(text)),
    }
}

fn git_conflict(line: usize) -> String {
    format!("git left two versions in it, at line {line}")
}

/// The line where git wrote the first mark of a conflict.
fn conflict_line(text: &str) -> Option<usize> {
    let starts = |mark: &str| text.lines().position(|line| line.starts_with(mark));
    let first = starts("<<<<<<< ")?;
    (starts(">>>>>>> ")? > first).then_some(first + 1)
}

/// Links are followed once, here: two ways to one folder are the same folder.
fn real_folder(folder: &Path) -> Result<String, SyncError> {
    let folder = fs::canonicalize(folder).map_err(SyncError::Folder)?;
    let text = folder.to_str().filter(|_| folder.is_dir());
    text.map(str::to_owned)
        .ok_or_else(|| SyncError::Folder(io::ErrorKind::NotADirectory.into()))
}

fn owner(db: &rusqlite::Connection, folder: &str) -> Result<Option<(ItemId, String)>, SyncError> {
    Ok(db
        .prepare_cached("SELECT id, name FROM projects WHERE folder_path = ?1")?
        .query_row([folder], |row| {
            Ok((diagram::word(row, "id")?, row.get("name")?))
        })
        .optional()?)
}

/// The project that has an item of this diagram, when it is not the one of `own`. An id is in one diagram only.
fn other_owner(
    db: &rusqlite::Connection,
    diagram: &Diagram,
    own: Option<ItemId>,
) -> Result<Option<String>, rusqlite::Error> {
    let mut find = db.prepare_cached(
        "SELECT p.name FROM (SELECT id, diagram_id FROM groups UNION ALL SELECT id, diagram_id FROM components
           UNION ALL SELECT id, diagram_id FROM connections) i
         JOIN diagrams d ON d.id = i.diagram_id JOIN projects p ON p.id = d.project_id
         WHERE i.id = ?1 AND d.id IS NOT ?2",
    )?;
    let own = own.map(|id| id.to_string());
    let groups = diagram.groups.iter().map(|item| item.id);
    let components = diagram.components.iter().map(|item| item.id);
    let connections = diagram.connections.iter().map(|item| item.id);
    for id in groups.chain(components).chain(connections) {
        let name = find
            .query_row(params![id.to_string(), own], |row| row.get(0))
            .optional()?;
        if name.is_some() {
            return Ok(name);
        }
    }
    Ok(None)
}
