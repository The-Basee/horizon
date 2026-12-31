//! SVG, PNG, JPG and WebP, as the app imports them.
#![no_main]

use std::sync::LazyLock;

use horizon_core::db::Db;
use horizon_core::import::{ImportError, import_asset};
use horizon_core::model::ItemId;
use horizon_core::projects;
use libfuzzer_sys::fuzz_target;

static PROJECT: LazyLock<(Db, ItemId, tempfile::TempDir)> = LazyLock::new(|| {
    // the app catches a panic of a library in the thread of an import, so only a full stack or memory counts here
    std::panic::set_hook(Box::new(|_| {}));
    let folder = tempfile::tempdir().unwrap();
    let db = Db::open(folder.path()).unwrap();
    let project = projects::create(&db, "A", None).unwrap().id;
    (db, project, folder)
});

fuzz_target!(|data: &[u8]| {
    let (db, project, _) = &*PROJECT;
    let answer = import_asset(db, *project, "a.svg", data.to_vec());
    // a thread that goes on after its time costs the computer
    if matches!(answer, Err(ImportError::Timeout)) {
        std::process::abort();
    }
});
