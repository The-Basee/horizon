//! Files that a person drags over the window. The interface gets their names, and never where they are.

use std::path::PathBuf;
use std::sync::{Mutex, PoisonError};

use horizon_core::import::{self, ImportError};
use tauri::{DragDropEvent, Manager, PhysicalPosition, Window, async_runtime::spawn_blocking};
use tauri_specta::Event;

use crate::events::{DroppedFile, FilesDragged};

/// The files dropped since the app opened: the place of each one is its id.
#[derive(Default)]
pub struct Dropped(Mutex<Vec<PathBuf>>);

impl Dropped {
    fn add(&self, paths: Vec<PathBuf>) -> Vec<DroppedFile> {
        let mut all = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        let files = (all.len()..)
            .zip(&paths)
            .filter_map(|(id, path)| {
                Some(DroppedFile {
                    id: u32::try_from(id).ok()?,
                    name: path.file_name()?.to_string_lossy().into_owned(),
                })
            })
            .collect();
        all.extend(paths);
        files
    }

    /// Where this file is, for the core only.
    pub fn path(&self, id: u32) -> Result<PathBuf, ImportError> {
        let all = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        usize::try_from(id)
            .ok()
            .and_then(|id| all.get(id).cloned())
            .ok_or(ImportError::Unreadable)
    }
}

/// Passes what happens to the interface, which knows what is under the pointer.
pub fn tell(window: &Window, event: &DragDropEvent) {
    match event {
        DragDropEvent::Enter { position, .. } | DragDropEvent::Over { position } => {
            let (x, y) = place(window, *position);
            send(window, &FilesDragged::Over { x, y });
        }
        DragDropEvent::Drop { paths, position } => {
            let (x, y) = place(window, *position);
            let (window, paths) = (window.clone(), paths.clone());
            // a folder on a slow disk does not stop the window
            spawn_blocking(move || {
                let files = window.state::<Dropped>().add(import::dropped_files(&paths));
                send(&window, &FilesDragged::Dropped { x, y, files });
            });
        }
        _ => send(window, &FilesDragged::Left),
    }
}

fn send(window: &Window, event: &FilesDragged) {
    if let Err(error) = event.emit(window) {
        eprintln!("the interface was not told about dropped files: {error}");
    }
}

/// In the pixels of the page. Only Windows gives those of the screen, whatever the name of the type says.
#[allow(clippy::cast_possible_truncation)]
fn place(window: &Window, position: PhysicalPosition<f64>) -> (i32, i32) {
    let scale = if cfg!(windows) {
        window.scale_factor().unwrap_or(1.0)
    } else {
        1.0
    };
    ((position.x / scale) as i32, (position.y / scale) as i32)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_file_is_known_by_its_id_and_a_later_drop_does_not_change_it() {
        let dropped = Dropped::default();
        let first = dropped.add(vec!["/a/logo.svg".into()]);
        let second = dropped.add(vec!["/b/logo.svg".into(), "/b/shop.svg".into()]);

        assert_eq!((first[0].id, first[0].name.as_str()), (0, "logo.svg"));
        assert_eq!((second[1].id, second[1].name.as_str()), (2, "shop.svg"));
        assert_eq!(dropped.path(0).unwrap(), PathBuf::from("/a/logo.svg"));
        assert_eq!(dropped.path(2).unwrap(), PathBuf::from("/b/shop.svg"));
        assert!(dropped.path(3).is_err());
    }
}
