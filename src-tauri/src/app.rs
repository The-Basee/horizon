use std::path::Path;
use std::sync::Arc;

use horizon_core::{db::Db, kit::Kit, projects};
use tauri::async_runtime::spawn_blocking;

use crate::error::AppError;
use crate::events::DiagramChanged;

/// What the commands share. When the data cannot be opened, each command answers why.
pub struct App {
    db: Result<Arc<Db>, AppError>,
    kit: Result<Arc<Kit>, AppError>,
    notify: Box<dyn Fn(DiagramChanged) + Send + Sync>,
}

impl App {
    pub fn open(
        folder: &Path,
        kit: &Path,
        notify: impl Fn(DiagramChanged) + Send + Sync + 'static,
    ) -> Self {
        Self {
            db: Db::open(folder).map(Arc::new).map_err(AppError::from),
            kit: Kit::open(kit).map(Arc::new).map_err(AppError::from),
            notify: Box::new(notify),
        }
    }

    /// Empties the old trash and makes the example. When this fails the app still opens: nothing depends on it.
    pub fn start(&self) {
        if let Ok(db) = &self.db
            && let Err(error) = projects::start(db)
        {
            eprintln!("the start of the data failed: {error:?}");
        }
    }

    pub fn kit(&self) -> Result<Arc<Kit>, AppError> {
        self.kit.clone()
    }

    /// Runs `work` away from the thread of the window.
    pub async fn run<T: Send + 'static, E: Into<AppError> + Send + 'static>(
        &self,
        work: impl FnOnce(&Db) -> Result<T, E> + Send + 'static,
    ) -> Result<T, AppError> {
        let db = self.db.clone()?;
        spawn_blocking(move || work(&db))
            .await
            .map_err(|error| AppError::internal(&error))?
            .map_err(Into::into)
    }

    /// Tells the interface. Call it after the change is saved.
    pub fn notify(&self, change: DiagramChanged) {
        (self.notify)(change);
    }
}
