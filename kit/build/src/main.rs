//! Builds `kit/kit.db` and `kit/preview.html` from `kit/packs/`. The format of a pack is in `kit/README.md`.

mod database;
mod kit;
mod pack;
mod picture;
mod preview;

use std::path::Path;
use std::process::ExitCode;

fn main() -> ExitCode {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
    match kit::build(&folder.join("packs"), &folder) {
        Ok(built) => {
            for warning in &built.warnings {
                eprintln!("warning: {warning}");
            }
            println!("kit.db and preview.html: {} icons", built.icons);
            ExitCode::SUCCESS
        }
        Err(error) => {
            eprintln!("error: {error}");
            ExitCode::FAILURE
        }
    }
}
