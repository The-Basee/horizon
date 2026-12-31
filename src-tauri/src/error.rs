use std::fmt::Debug;

use horizon_core::{
    agent::AgentError,
    db::{DbError, backup::BackupError},
    document::DocumentError,
    drawing::DrawingError,
    export::ExportError,
    import::ImportError,
    kit::KitError,
    model::NotAnId,
    ops::{ApplyError, OpError},
    projects::ProjectError,
    sync::SyncError,
};
use serde::Serialize;
use specta::Type;

/// The only error the interface receives. It never holds SQL or the path of a file.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct AppError {
    pub code: AppErrorCode,
    /// Written for a person.
    pub message: String,
    /// The problems of a refused batch. Empty for every other error.
    pub problems: Vec<OpError>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum AppErrorCode {
    NotFound,
    InvalidValue,
    /// Nothing of the batch was applied.
    Refused,
    /// The document has another text by now: read it again. Nothing was saved.
    DocumentChanged,
    /// The image cannot be added. The message says why.
    ImageRefused,
    /// The picture has too many pixels. The message has the largest size that works.
    TooLarge,
    /// A folder cannot be linked, read or written. The message says why.
    FolderRefused,
    /// The interface did not draw the diagram in time.
    LayoutTimeout,
    /// The data was made by a newer version of the app.
    TooNew,
    Damaged,
    DiskFull,
    ReadOnly,
    Internal,
}

impl AppError {
    pub fn new(code: AppErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
            problems: Vec::new(),
        }
    }

    pub fn internal(error: &impl Debug) -> Self {
        eprintln!("internal error: {error:?}");
        Self::new(AppErrorCode::Internal, "something went wrong: try again")
    }
}

impl From<DbError> for AppError {
    fn from(error: DbError) -> Self {
        eprintln!("database error: {error:?}");
        let code = match error {
            DbError::TooNew { .. } => AppErrorCode::TooNew,
            DbError::Damaged => AppErrorCode::Damaged,
            DbError::DiskFull => AppErrorCode::DiskFull,
            DbError::ReadOnly => AppErrorCode::ReadOnly,
            DbError::UpgradeFailed { .. } | DbError::Folder(_) | DbError::Other(_) => {
                AppErrorCode::Internal
            }
        };
        Self::new(code, error.to_string())
    }
}

impl From<BackupError> for AppError {
    fn from(error: BackupError) -> Self {
        let code = match error {
            BackupError::NotFound => AppErrorCode::NotFound,
            BackupError::NotABackup => AppErrorCode::InvalidValue,
            BackupError::Damaged => AppErrorCode::Damaged,
            BackupError::Db(error) => return error.into(),
        };
        Self::new(code, error.to_string())
    }
}

impl From<ImportError> for AppError {
    fn from(error: ImportError) -> Self {
        match error {
            ImportError::Project(error) => error.into(),
            ImportError::NoImage => Self::new(AppErrorCode::NotFound, error.to_string()),
            ImportError::Name(_) | ImportError::Copied(_) => {
                Self::new(AppErrorCode::InvalidValue, error.to_string())
            }
            _ => Self::new(AppErrorCode::ImageRefused, error.to_string()),
        }
    }
}

impl From<SyncError> for AppError {
    fn from(error: SyncError) -> Self {
        match error {
            SyncError::Project(error) => error.into(),
            SyncError::FileName(_) => Self::new(AppErrorCode::InvalidValue, error.to_string()),
            _ => Self::new(AppErrorCode::FolderRefused, error.to_string()),
        }
    }
}

impl From<ExportError> for AppError {
    fn from(error: ExportError) -> Self {
        let code = match error {
            ExportError::Unreadable(_) | ExportError::Pdf(_) | ExportError::File(_) => {
                eprintln!("export error: {error:?}");
                AppErrorCode::Internal
            }
            ExportError::Scale => AppErrorCode::InvalidValue,
            ExportError::TooLarge { .. } => AppErrorCode::TooLarge,
            ExportError::NoFolder | ExportError::Gone => AppErrorCode::NotFound,
            ExportError::DiskFull => AppErrorCode::DiskFull,
            ExportError::ReadOnly => AppErrorCode::ReadOnly,
        };
        Self::new(code, error.to_string())
    }
}

impl From<KitError> for AppError {
    fn from(error: KitError) -> Self {
        match error {
            KitError::Unreadable(ref source) => {
                eprintln!("kit error: {source:?}");
                Self::new(AppErrorCode::Internal, error.to_string())
            }
            KitError::Db(error) => error.into(),
        }
    }
}

impl From<ProjectError> for AppError {
    fn from(error: ProjectError) -> Self {
        match error {
            ProjectError::NotFound => Self::new(AppErrorCode::NotFound, error.to_string()),
            ProjectError::Name(problem) => {
                Self::new(AppErrorCode::InvalidValue, problem.to_string())
            }
            ProjectError::Template(_) => Self::internal(&error),
            ProjectError::Db(error) => error.into(),
        }
    }
}

impl From<DocumentError> for AppError {
    fn from(error: DocumentError) -> Self {
        match error {
            DocumentError::Changed { .. } => {
                Self::new(AppErrorCode::DocumentChanged, error.to_string())
            }
            DocumentError::TooLarge | DocumentError::Marks(_) => {
                Self::new(AppErrorCode::InvalidValue, error.to_string())
            }
            DocumentError::Project(error) => error.into(),
        }
    }
}

impl From<DrawingError> for AppError {
    fn from(error: DrawingError) -> Self {
        match error {
            DrawingError::NotFound => Self::new(AppErrorCode::NotFound, error.to_string()),
            DrawingError::Refused(_) => Self::new(AppErrorCode::InvalidValue, error.to_string()),
            DrawingError::Db(error) => error.into(),
        }
    }
}

impl From<ApplyError> for AppError {
    fn from(error: ApplyError) -> Self {
        match error {
            ApplyError::Refused(problems) => Self {
                problems,
                ..Self::new(AppErrorCode::Refused, "nothing was changed")
            },
            ApplyError::Db(error) => error.into(),
        }
    }
}

impl From<AgentError> for AppError {
    fn from(error: AgentError) -> Self {
        let code = match error {
            AgentError::NoProject | AgentError::NoSuchName(_) => AppErrorCode::NotFound,
            AgentError::Invalid(_) => AppErrorCode::InvalidValue,
            AgentError::Refused(_) => AppErrorCode::Refused,
            AgentError::Import(ImportError::Project(error)) => return error.into(),
            // with what to do, for the agent
            AgentError::Import(_) => AppErrorCode::ImageRefused,
            AgentError::Stale(_) => AppErrorCode::DocumentChanged,
            AgentError::Section(_) => AppErrorCode::NotFound,
            AgentError::Document(error) => return error.into(),
            AgentError::Project(error) => return error.into(),
            AgentError::Kit(error) => return error.into(),
            AgentError::Export(error) => return error.into(),
            AgentError::Folder(error) => return error.into(),
            AgentError::Db(error) => return error.into(),
        };
        Self::new(code, error.to_string())
    }
}

impl From<NotAnId> for AppError {
    fn from(error: NotAnId) -> Self {
        Self::new(AppErrorCode::InvalidValue, error.to_string())
    }
}
