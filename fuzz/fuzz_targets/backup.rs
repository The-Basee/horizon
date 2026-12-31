//! A backup of somebody else: it is listed as soon as it is in the Downloads folder.
#![no_main]

use std::fs;
use std::sync::LazyLock;

use horizon_core::db::{Db, backup};
use horizon_core::projects;
use libfuzzer_sys::fuzz_target;

static BENCH: LazyLock<(Db, tempfile::TempDir)> = LazyLock::new(|| {
    let folder = tempfile::tempdir().unwrap();
    let db = Db::open(&folder.path().join("data")).unwrap();
    (db, folder)
});

fuzz_target!(|data: &[u8]| {
    let (db, folder) = &*BENCH;
    let folders = [folder.path().to_owned()];
    fs::write(folder.path().join("a.horizonbackup"), data).unwrap();
    let kept = folder.path().join("kept");
    let _ = backup::list(&folders);
    if backup::restore(db, "a.horizonbackup", &folders, &kept).is_ok() {
        projects::list(db).expect("a restored backup cannot be read");
        fs::remove_dir_all(&kept).unwrap();
    }
});
