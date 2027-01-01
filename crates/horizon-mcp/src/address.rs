//! Where the app listens. Only the same person can reach it.

use std::io;

use interprocess::local_socket::{ListenerOptions, tokio::Listener, tokio::Stream};

pub use place::Address;

#[cfg(unix)]
mod place {
    use std::fs::{self, DirBuilder, Permissions};
    use std::io;
    use std::os::unix::fs::{DirBuilderExt, PermissionsExt};
    use std::path::PathBuf;

    use interprocess::local_socket::{GenericFilePath, ListenerOptions, Name, ToFsName};

    /// macOS allows about 104 characters for the path of a socket.
    const LONGEST: usize = 100;

    /// The path of the socket.
    #[derive(Debug, Clone)]
    pub struct Address(PathBuf);

    impl Address {
        /// The one the app and `horizon-mcp` share.
        ///
        /// # Errors
        /// When the system does not say where the files of the person are.
        pub fn of_this_person() -> io::Result<Self> {
            #[cfg(feature = "perf")]
            if let Some(folder) = std::env::var_os("HORIZON_DATA_DIR") {
                return Ok(Self::in_folder(PathBuf::from(folder).join("agent")));
            }
            Ok(Self::in_folder(home()?))
        }

        /// In a folder that is kept for the socket.
        #[must_use]
        pub fn in_folder(folder: PathBuf) -> Self {
            let socket = folder.join("agent.sock");
            if socket.as_os_str().len() > LONGEST {
                return Self(std::env::temp_dir().join("horizon-agent/agent.sock"));
            }
            Self(socket)
        }

        /// The folder is ours and closed to everyone else, or this fails: another person cannot put a socket in our way.
        pub(super) fn name(&self) -> io::Result<Name<'static>> {
            let folder = self.0.parent().ok_or(io::ErrorKind::InvalidInput)?;
            DirBuilder::new()
                .recursive(true)
                .mode(0o700)
                .create(folder)?;
            if fs::symlink_metadata(folder)?.is_symlink() {
                return Err(io::Error::other("the folder of the socket is a link"));
            }
            // refused by the system when the folder belongs to someone else
            fs::set_permissions(folder, Permissions::from_mode(0o700))?;
            self.0.clone().to_fs_name::<GenericFilePath>()
        }

        pub(super) fn protect(options: ListenerOptions<'_>) -> io::Result<ListenerOptions<'_>> {
            // the folder already keeps the others out
            Ok(options)
        }

        pub(super) fn close_to_others(&self) -> io::Result<()> {
            fs::set_permissions(&self.0, Permissions::from_mode(0o600))
        }

        pub(super) fn forget(&self) -> io::Result<()> {
            fs::remove_file(&self.0)
        }
    }

    fn home() -> io::Result<PathBuf> {
        let variable = |name| {
            std::env::var_os(name)
                .map(PathBuf::from)
                .filter(|path| path.is_absolute())
        };
        let missing = || io::Error::new(io::ErrorKind::NotFound, "HOME is not set");
        if cfg!(target_os = "macos") {
            let home = variable("HOME").ok_or_else(missing)?;
            return Ok(home.join("Library/Application Support/io.github.the-basee.horizon/agent"));
        }
        if let Some(folder) = variable("XDG_RUNTIME_DIR") {
            return Ok(folder.join("horizon"));
        }
        let data = variable("XDG_DATA_HOME")
            .or_else(|| variable("HOME").map(|home| home.join(".local/share")))
            .ok_or_else(missing)?;
        Ok(data.join("io.github.the-basee.horizon/agent"))
    }
}

#[cfg(windows)]
mod place {
    use std::io;
    use std::path::PathBuf;

    use interprocess::local_socket::{GenericFilePath, ListenerOptions, Name, ToFsName};
    use interprocess::os::windows::local_socket::ListenerOptionsExt;
    use interprocess::os::windows::security_descriptor::SecurityDescriptor;

    /// The name of the pipe.
    #[derive(Debug, Clone)]
    pub struct Address(String);

    impl Address {
        /// The one the app and `horizon-mcp` share.
        ///
        /// # Errors
        /// When the system does not say who the person is.
        pub fn of_this_person() -> io::Result<Self> {
            #[cfg(feature = "perf")]
            if let Some(folder) = std::env::var_os("HORIZON_DATA_DIR") {
                return Ok(Self::in_folder(PathBuf::from(folder).join("agent")));
            }
            let person = std::env::var("USERNAME").map_err(io::Error::other)?;
            Ok(Self(format!(r"\\.\pipe\horizon-{person}")))
        }

        /// A pipe has no folder: its path only makes the name different.
        #[must_use]
        pub fn in_folder(folder: PathBuf) -> Self {
            let name = folder.to_string_lossy().replace(['\\', '/', ':'], "-");
            Self(format!(r"\\.\pipe\horizon-{name}"))
        }

        pub(super) fn name(&self) -> io::Result<Name<'static>> {
            self.0.clone().to_fs_name::<GenericFilePath>()
        }

        /// Full access for the owner of the pipe, and nobody else.
        pub(super) fn protect(options: ListenerOptions<'_>) -> io::Result<ListenerOptions<'_>> {
            let rule = widestring::u16cstr!("D:P(A;;GA;;;OW)");
            Ok(options.security_descriptor(SecurityDescriptor::deserialize(rule)?))
        }

        pub(super) fn close_to_others(&self) -> io::Result<()> {
            Ok(())
        }

        /// A pipe ends with its program.
        pub(super) fn forget(&self) -> io::Result<()> {
            Ok(())
        }
    }
}

/// Connects to the app.
///
/// # Errors
/// When the app does not run.
pub async fn connect(address: &Address) -> io::Result<Stream> {
    use interprocess::local_socket::traits::tokio::Stream as _;
    Stream::connect(address.name()?).await
}

/// Opens the socket of the app. Call it inside a Tokio runtime.
///
/// # Errors
/// When another copy of the app listens, or the folder of the socket is not ours.
pub async fn listen(address: &Address) -> io::Result<Listener> {
    let open = || -> io::Result<Listener> {
        let options = ListenerOptions::new().name(address.name()?);
        let listener = Address::protect(options)?.create_tokio()?;
        address.close_to_others()?;
        Ok(listener)
    };
    match open() {
        // left by a crash when nobody answers
        Err(error)
            if error.kind() == io::ErrorKind::AddrInUse && connect(address).await.is_err() =>
        {
            address.forget()?;
            open()
        }
        answer => answer,
    }
}
