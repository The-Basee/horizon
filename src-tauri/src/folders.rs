//! Looks at the linked folders, and brings them in step after a change on either side.

use std::collections::HashMap;
use std::fs::Metadata;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::thread;
use std::time::{Duration, Instant, SystemTime};

use horizon_core::model::ItemId;
use horizon_core::ops::Actor;
use horizon_core::sync::{self, FolderState, Loaded, TEMPORARY};
use horizon_core::{db::Db, projects};
use notify::{Event, RecommendedWatcher, RecursiveMode, Watcher};
use tauri::{AppHandle, Manager};
use tauri_specta::Event as _;

use crate::app::App;
use crate::events::{DiagramChanged, DocumentChanged, FolderChanged, Saved};

/// After the last change made here: a person who types makes one write.
const AFTER_CHANGE: Duration = Duration::from_secs(1);
/// After the last change in a folder: git writes many files.
const AFTER_FILE: Duration = Duration::from_millis(300);

/// How often it looks whether a folder left or came back: a disk that is plugged in is not an event.
const LOOK: Duration = Duration::from_secs(5);

/// The folders that are watched, and when each was made.
type Watched = HashMap<PathBuf, Option<SystemTime>>;

/// Tells the thread that something changed. Kept by the app.
#[derive(Clone)]
pub struct Folders(Sender<Duration>);

impl Folders {
    pub fn new() -> (Self, Receiver<Duration>) {
        let (send, changes) = mpsc::channel();
        (Self(send), changes)
    }

    /// A project was changed, linked or unlinked.
    pub fn changed(&self) {
        // the thread only stops with the app
        let _ = self.0.send(AFTER_CHANGE);
    }

    pub fn start(self, app: AppHandle, changes: Receiver<Duration>) {
        let files = self.0.clone();
        let watcher = notify::recommended_watcher(move |event: notify::Result<Event>| {
            if event.is_ok_and(|event| is_ours(&event)) {
                let _ = files.send(AFTER_FILE);
            }
        });
        match watcher {
            Ok(watcher) => {
                thread::spawn(move || run(&app, watcher, &changes));
            }
            Err(error) => eprintln!("the linked folders are not watched: {error}"),
        }
    }
}

/// Reading a file is an event too, and so is the temporary file of a write that is refused: answering them would never
/// end.
fn is_ours(event: &Event) -> bool {
    let is_name = |path: &Path, name: &str| {
        path.file_name()
            .is_some_and(|other| other.eq_ignore_ascii_case(name))
    };
    !event.kind.is_access()
        && event.paths.iter().any(|path| {
            is_name(path, "arch.md")
                || is_name(path, "horizon")
                || path
                    .parent()
                    .is_some_and(|folder| is_name(folder, "horizon"))
                    && !path
                        .file_name()
                        .is_some_and(|name| name.to_string_lossy().starts_with(TEMPORARY))
        })
}

fn run(app: &AppHandle, mut watcher: RecommendedWatcher, changes: &Receiver<Duration>) {
    let mut watched = Watched::new();
    let mut states = HashMap::new();
    let mut next = Some(Instant::now());
    loop {
        let wait = next.map_or(LOOK, |at| at.saturating_duration_since(Instant::now()));
        match changes.recv_timeout(wait) {
            Ok(delay) => next = Some(Instant::now() + delay),
            Err(RecvTimeoutError::Timeout) => {
                if next.take().is_some() || has_moved(&states) {
                    pass(app, &mut watcher, &mut watched, &mut states);
                }
            }
            Err(RecvTimeoutError::Disconnected) => return,
        }
    }
}

fn has_moved(states: &HashMap<ItemId, FolderState>) -> bool {
    states
        .values()
        .any(|state| Path::new(&state.folder).is_dir() == state.is_missing)
}

/// shortcut: every linked project is compared after each change, look at the changed one when there are hundreds
fn pass(
    app: &AppHandle,
    watcher: &mut RecommendedWatcher,
    watched: &mut Watched,
    states: &mut HashMap<ItemId, FolderState>,
) {
    let state = app.state::<App>();
    let Ok(db) = state.db() else { return };
    let linked: Vec<_> = match projects::list(&db) {
        Ok(projects) => projects
            .into_iter()
            .filter_map(|p| Some((p.id, PathBuf::from(p.folder?))))
            .collect(),
        Err(error) => return eprintln!("the linked folders were not read: {error}"),
    };
    // before the files are read: a change in between is an event
    follow(watcher, watched, linked.iter().map(|(_, root)| root));
    states.retain(|id, _| linked.iter().any(|(project, _)| project == id));
    for (project, _) in linked {
        if let Some(new) = sync_one(&state, &db, project, None)
            && states.get(&project) != Some(&new)
        {
            states.insert(project, new);
            if let Err(error) = (FolderChanged {
                project_id: project,
            })
            .emit(app)
            {
                eprintln!("the interface was not told about a folder: {error}");
            }
        }
    }
}

/// Watches the two folders of each project, never the whole repository. A folder that git removes and makes again is
/// another one: its date says so.
fn follow<'a>(
    watcher: &mut RecommendedWatcher,
    watched: &mut Watched,
    roots: impl Iterator<Item = &'a PathBuf>,
) {
    let there: Watched = roots
        .flat_map(|root| [root.clone(), root.join("horizon")])
        .filter_map(|path| {
            let about = path.symlink_metadata().ok().filter(Metadata::is_dir)?;
            Some((path, about.created().ok()))
        })
        .collect();
    for (gone, _) in watched.extract_if(|path, made| there.get(path) != Some(made)) {
        let _ = watcher.unwatch(&gone);
    }
    for (path, made) in there {
        if !watched.contains_key(&path) && watcher.watch(&path, RecursiveMode::NonRecursive).is_ok()
        {
            watched.insert(path, made);
        }
    }
}

fn sync_one(app: &App, db: &Db, project: ItemId, picture: Option<&str>) -> Option<FolderState> {
    match sync::sync(db, project, picture) {
        Ok(Some((state, loaded))) => {
            announce(app, project, loaded);
            Some(state)
        }
        Ok(None) => None,
        Err(error) => {
            eprintln!("a folder was not brought in step: {error:?}");
            None
        }
    }
}

/// The interface shows what came from the folder.
pub fn announce(app: &App, project_id: ItemId, loaded: Loaded) {
    if let Some((diagram_id, result)) = loaded.diagram {
        app.notify(Saved::Diagram(DiagramChanged {
            diagram_id,
            revision: result.revision,
            actor: Actor::File.to_string(),
            changed_ids: result.changed_ids,
        }));
    }
    if let Some(hash) = loaded.document {
        app.notify(Saved::Document(DocumentChanged {
            project_id,
            hash,
            actor: Actor::File.to_string(),
        }));
    }
}

#[cfg(test)]
mod tests {
    use std::fs;

    use notify::EventKind;
    use notify::event::{AccessKind, ModifyKind};

    use super::*;

    #[test]
    fn only_changes_of_our_files_count() {
        let is_ours = |kind, path: &str| is_ours(&Event::new(kind).add_path(PathBuf::from(path)));
        let change = EventKind::Modify(ModifyKind::Any);
        for path in [
            "/a/arch.md",
            "/a/ARCH.md",
            "/a/horizon",
            "/a/horizon/diagram.json",
        ] {
            assert!(is_ours(change, path), "{path}");
            assert!(!is_ours(EventKind::Access(AccessKind::Any), path), "{path}");
        }
        for path in [
            "/a/main.rs",
            "/a/target",
            "/horizon/src/main.rs",
            "/a/horizon/.horizon-x1",
        ] {
            assert!(!is_ours(change, path), "{path}");
        }
    }

    #[test]
    fn a_folder_that_leaves_or_comes_back_is_seen() {
        let folder = tempfile::tempdir().unwrap();
        let there = folder.path().to_str().unwrap().to_owned();
        let id = ItemId::try_from("01931b9e-7c1a-7000-8000-000000000000".to_owned()).unwrap();
        for (folder, is_missing, moved) in [
            (there.clone(), false, false),
            (there.clone(), true, true),
            (format!("{there}/gone"), true, false),
            (format!("{there}/gone"), false, true),
        ] {
            let state = FolderState {
                folder,
                is_missing,
                problems: Vec::new(),
            };
            assert_eq!(has_moved(&HashMap::from([(id, state)])), moved);
        }
    }

    #[test]
    fn a_folder_that_git_makes_again_is_still_watched() {
        let root = tempfile::tempdir().unwrap();
        // macOS says /private/var for /var
        let path = root.path().canonicalize().unwrap();
        let horizon = path.join("horizon");
        let (send, events) = mpsc::channel();
        let mut watcher = notify::recommended_watcher(move |event| {
            let _ = send.send(event);
        })
        .unwrap();
        let mut watched = Watched::new();
        fs::create_dir(&horizon).unwrap();
        follow(&mut watcher, &mut watched, [&path].into_iter());
        assert_eq!(watched.len(), 2);

        thread::sleep(Duration::from_millis(50));
        fs::remove_dir(&horizon).unwrap();
        fs::create_dir(&horizon).unwrap();
        follow(&mut watcher, &mut watched, [&path].into_iter());

        let file = horizon.join("diagram.json");
        fs::write(&file, "{}").unwrap();
        let is_seen = std::iter::from_fn(|| events.recv_timeout(Duration::from_secs(5)).ok())
            .any(|event| event.is_ok_and(|event| event.paths.contains(&file)));
        assert!(is_seen);

        fs::remove_dir_all(&horizon).unwrap();
        follow(&mut watcher, &mut watched, [&path].into_iter());
        assert_eq!(watched.len(), 1);
    }
}
