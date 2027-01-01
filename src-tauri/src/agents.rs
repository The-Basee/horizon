//! What to give an AI client so that it starts `horizon-mcp`.

use std::path::{Path, PathBuf};
use std::{env, fs, io};

use serde::Serialize;
use specta::Type;

const PROGRAM: &str = if cfg!(windows) {
    "horizon-mcp.exe"
} else {
    "horizon-mcp"
};

#[derive(Debug, Serialize, Type)]
pub struct AgentSetup {
    /// For the terminal: PowerShell on Windows, a POSIX shell elsewhere.
    claude_code: String,
    /// For `~/.cursor/mcp.json`.
    cursor: String,
    /// The path alone, for any other client.
    command: String,
    place: ProgramPlace,
}

#[derive(Debug, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum ProgramPlace {
    Ready,
    /// Moved, or taken away by an antivirus.
    Missing,
    /// The app runs from its disk image, so the path will change.
    Temporary,
}

/// `data` is the folder of the app: an `AppImage` keeps a copy of the program there.
pub fn setup(data: &Path) -> io::Result<AgentSetup> {
    let program = if is_app_image() {
        data.join(PROGRAM)
    } else {
        beside_the_app()?
    };
    let path = program.to_string_lossy();
    Ok(AgentSetup {
        claude_code: claude_code(&path, cfg!(windows)),
        cursor: cursor(&path),
        place: place(&program),
        command: path.into_owned(),
    })
}

/// An `AppImage` is mounted somewhere else at each start, so its program is copied to a place that stays.
pub fn keep_program(data: &Path) -> io::Result<()> {
    if is_app_image() {
        copy_program(&beside_the_app()?, data)?;
    }
    #[cfg(unix)]
    if let Some(image) = env::var_os("APPIMAGE") {
        link_app(Path::new(&image), data)?;
    }
    Ok(())
}

/// The program starts the app that is beside it: for the copy, a link to the file of the `AppImage`.
#[cfg(unix)]
fn link_app(image: &Path, data: &Path) -> io::Result<()> {
    let new = data.join("horizon.new");
    match fs::remove_file(&new) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => return Err(error),
        _ => {}
    }
    std::os::unix::fs::symlink(image, &new)?;
    fs::rename(new, data.join("horizon"))
}

fn copy_program(from: &Path, data: &Path) -> io::Result<()> {
    // a program that runs cannot be written over, but it can be replaced
    let new = data.join("horizon-mcp.new");
    fs::copy(from, &new)?;
    fs::rename(new, data.join(PROGRAM))
}

fn is_app_image() -> bool {
    env::var_os("APPIMAGE").is_some()
}

fn beside_the_app() -> io::Result<PathBuf> {
    Ok(env::current_exe()?.with_file_name(PROGRAM))
}

fn place(program: &Path) -> ProgramPlace {
    let is_temporary = program.starts_with("/Volumes")
        || program
            .components()
            .any(|part| part.as_os_str() == "AppTranslocation");
    if !program.is_file() {
        ProgramPlace::Missing
    } else if is_temporary {
        ProgramPlace::Temporary
    } else {
        ProgramPlace::Ready
    }
}

fn claude_code(path: &str, is_powershell: bool) -> String {
    // inside single quotes both shells read everything as it is, except the quote itself
    let quote = if is_powershell { "''" } else { r"'\''" };
    format!("claude mcp add horizon -- '{}'", path.replace('\'', quote))
}

fn cursor(path: &str) -> String {
    let path = serde_json::Value::from(path);
    format!(r#"{{ "mcpServers": {{ "horizon": {{ "command": {path} }} }} }}"#)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn quotes_posix() {
        assert_eq!(
            claude_code("/opt/My Apps/it's $HOME/horizon-mcp", false),
            r"claude mcp add horizon -- '/opt/My Apps/it'\''s $HOME/horizon-mcp'"
        );
    }

    #[cfg(unix)]
    #[test]
    fn a_shell_reads_the_same_path() {
        let path = r#"/opt/My Apps/it's "$HOME" `x` \ é/horizon-mcp"#;
        let script = claude_code(path, false).replace("claude mcp add horizon --", "printf %s");
        let answer = std::process::Command::new("sh")
            .args(["-c", &script])
            .output()
            .unwrap();
        assert_eq!(String::from_utf8(answer.stdout).unwrap(), path);
    }

    #[test]
    fn quotes_powershell() {
        assert_eq!(
            claude_code(r"C:\Program Files\it's\horizon-mcp.exe", true),
            r"claude mcp add horizon -- 'C:\Program Files\it''s\horizon-mcp.exe'"
        );
    }

    #[test]
    fn quotes_json() {
        let path = r#"C:\Program Files\it's "here"\horizon-mcp.exe"#;
        let read: serde_json::Value = serde_json::from_str(&cursor(path)).unwrap();
        assert_eq!(read["mcpServers"]["horizon"]["command"], path);
    }

    #[test]
    fn says_when_the_program_is_missing() {
        let folder = tempfile::tempdir().unwrap();
        let program = folder.path().join(PROGRAM);
        assert_eq!(place(&program), ProgramPlace::Missing);

        fs::write(&program, "").unwrap();
        assert_eq!(place(&program), ProgramPlace::Ready);

        let moved = folder.path().join("AppTranslocation");
        fs::create_dir(&moved).unwrap();
        fs::copy(&program, moved.join(PROGRAM)).unwrap();
        assert_eq!(place(&moved.join(PROGRAM)), ProgramPlace::Temporary);
    }

    #[cfg(unix)]
    #[test]
    fn the_copy_finds_the_app_image_that_ran_last() {
        let folder = tempfile::tempdir().unwrap();
        for version in ["Horizon_1.AppImage", "Horizon_2.AppImage"] {
            let image = folder.path().join(version);
            link_app(&image, folder.path()).unwrap();
            assert_eq!(fs::read_link(folder.path().join("horizon")).unwrap(), image);
        }
    }

    #[test]
    fn a_newer_program_replaces_the_copy() {
        let folder = tempfile::tempdir().unwrap();
        let from = folder.path().join("from");
        for version in ["1", "2"] {
            fs::write(&from, version).unwrap();
            copy_program(&from, folder.path()).unwrap();
            let copy = fs::read_to_string(folder.path().join(PROGRAM)).unwrap();
            assert_eq!(copy, version);
        }
    }
}
