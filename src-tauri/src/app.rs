use std::path::Path;
use std::sync::Arc;

use horizon_core::{db::Db, kit::Kit, ops::IconLookup, projects};
use tauri::async_runtime::spawn_blocking;

use crate::error::AppError;
use crate::events::Saved;
use crate::typing::Typing;

/// What the commands share. When the data cannot be opened, each command answers why.
pub struct App {
    db: Result<Arc<Db>, AppError>,
    kit: Result<Arc<Kit>, AppError>,
    pub typing: Typing,
    notify: Box<dyn Fn(Saved) + Send + Sync>,
}

/// When `kit.db` cannot be read, a diagram can still be changed, without a new icon.
pub struct NoKit;

impl IconLookup for NoKit {
    fn exists(&self, _: &str) -> bool {
        false
    }

    fn suggest(&self, _: &str) -> Vec<String> {
        Vec::new()
    }
}

impl App {
    pub fn open(folder: &Path, kit: &Path, notify: impl Fn(Saved) + Send + Sync + 'static) -> Self {
        Self {
            db: Db::open(folder).map(Arc::new).map_err(AppError::from),
            kit: Kit::open(kit).map(Arc::new).map_err(AppError::from),
            typing: Typing::default(),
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
        self.read_clouds();
    }

    /// The kit knows the icons that the person downloaded. Call it when all the data, or these icons, are others.
    pub fn read_clouds(&self) {
        if let (Ok(db), Ok(kit)) = (&self.db, &self.kit)
            && let Err(error) = kit.read_clouds(db)
        {
            eprintln!("the icons of the clouds were not read: {error:?}");
        }
    }

    pub fn db(&self) -> Result<Arc<Db>, AppError> {
        self.db.clone()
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

    /// The same, for a change of a diagram.
    pub async fn run_with_icons<T: Send + 'static, E: Into<AppError> + Send + 'static>(
        &self,
        work: impl FnOnce(&Db, &dyn IconLookup) -> Result<T, E> + Send + 'static,
    ) -> Result<T, AppError> {
        let kit = self.kit();
        self.run(move |db| match kit {
            Ok(kit) => work(db, &*kit),
            Err(_) => work(db, &NoKit),
        })
        .await
    }

    /// Tells the interface. Call it after the change is saved.
    pub fn notify(&self, change: Saved) {
        (self.notify)(change);
    }
}
