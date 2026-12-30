//! The bridge between an AI client and the app. It will pass messages and never open the database (A1.1).
//! For now it only prints its version.

use std::process::ExitCode;

fn main() -> ExitCode {
    if std::env::args().nth(1).as_deref() == Some("--version") {
        println!("{} {}", env!("CARGO_PKG_NAME"), env!("CARGO_PKG_VERSION"));
        return ExitCode::SUCCESS;
    }
    eprintln!("Usage: {} --version", env!("CARGO_PKG_NAME"));
    ExitCode::from(2)
}
