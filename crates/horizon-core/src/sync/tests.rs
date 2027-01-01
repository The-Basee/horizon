use std::process::Command;

use serde_json::json;

use super::*;
use crate::import::{self, import_asset};
use crate::kit::tests::Bench;
use crate::ops::{BatchRequest, apply_batch, parse, read_diagram, undo};

const ICON: &str = r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><circle cx="4" cy="4" r="4" fill="#f00"/></svg>"##;

/// A project linked to a folder that is a git repository.
struct Linked {
    bench: Bench,
    folder: tempfile::TempDir,
    project: ItemId,
}

impl Linked {
    fn new() -> Self {
        let new = Self::unlinked();
        link(&new.bench.db, new.project, new.folder.path()).unwrap();
        new
    }

    fn unlinked() -> Self {
        let bench = Bench::real();
        let project = projects::create(&bench.db, "Shop", None).unwrap().id;
        let folder = tempfile::tempdir().unwrap();
        Self {
            bench,
            folder,
            project,
        }
    }

    fn sync(&self) -> Loaded {
        let (state, loaded) = sync(&self.bench.db, self.project, None).unwrap().unwrap();
        assert_eq!(state.problems, []);
        loaded
    }

    fn problems(&self) -> Vec<(String, FileState)> {
        let (state, _) = sync(&self.bench.db, self.project, None).unwrap().unwrap();
        state
            .problems
            .into_iter()
            .map(|problem| (problem.path, problem.state))
            .collect()
    }

    fn diagram(&self) -> Diagram {
        let id = projects::get(&self.bench.db, self.project)
            .unwrap()
            .diagram_id;
        read_diagram(&self.bench.db, id).unwrap().unwrap().diagram
    }

    fn names(&self) -> Vec<String> {
        let mut names: Vec<_> = self
            .diagram()
            .components
            .into_iter()
            .map(|c| c.name)
            .collect();
        names.sort();
        names
    }

    fn add(&self, name: &str, icon: Option<&str>) {
        let request = BatchRequest {
            diagram_id: projects::get(&self.bench.db, self.project)
                .unwrap()
                .diagram_id,
            actor: Actor::User,
            operations: parse(vec![
                json!({ "op": "add_component", "name": name, "icon": icon }),
            ])
            .unwrap(),
            expected_revision: None,
        };
        apply_batch(&self.bench.db, &self.bench.kit, request).unwrap();
    }

    fn document(&self) -> Option<String> {
        document::read(&self.bench.db, self.project)
            .unwrap()
            .map(|document| document.markdown)
    }

    fn set_document(&self, text: &str) {
        let old = document::read(&self.bench.db, self.project)
            .unwrap()
            .map(|old| old.hash);
        document::save(
            &self.bench.db,
            self.project,
            text.to_owned(),
            old.as_deref(),
            &Actor::User,
        )
        .unwrap();
    }

    fn path(&self, name: &str) -> PathBuf {
        self.folder.path().join(name)
    }

    fn text(&self, name: &str) -> String {
        fs::read_to_string(self.path(name)).unwrap()
    }

    fn git(&self, arguments: &[&str]) -> String {
        let output = Command::new("git")
            .args([
                "-c",
                "user.name=a",
                "-c",
                "user.email=a@a",
                "-c",
                "commit.gpgsign=false",
            ])
            .args(["-c", "core.autocrlf=false", "-c", "init.defaultBranch=main"])
            .args(arguments)
            .current_dir(self.folder.path())
            .output()
            .unwrap();
        String::from_utf8_lossy(&output.stdout).into_owned()
    }

    fn commit(&self) {
        self.git(&["add", "-A"]);
        self.git(&["commit", "-qm", "a"]);
    }

    /// The files and folders of the folder, without git.
    fn files(&self) -> Vec<String> {
        fn walk(folder: &Path, root: &Path, found: &mut Vec<String>) {
            for item in fs::read_dir(folder).unwrap() {
                let path = item.unwrap().path();
                if path.is_dir() && !path.ends_with(".git") {
                    walk(&path, root, found);
                } else if path.is_file() {
                    found.push(
                        path.strip_prefix(root)
                            .unwrap()
                            .to_str()
                            .unwrap()
                            .replace('\\', "/"),
                    );
                }
            }
        }
        let mut found = Vec::new();
        walk(self.folder.path(), self.folder.path(), &mut found);
        found.sort();
        found
    }
}

#[test]
fn an_existing_document_becomes_the_one_of_the_project_and_is_not_touched() {
    let a = Linked::new();
    let text = "# Mine\r\n\r\nwith  spaces \n\n\n";
    fs::write(a.path("arch.md"), text).unwrap();
    a.git(&["init", "-q"]);
    a.commit();

    let loaded = a.sync();
    a.sync();

    assert!(loaded.document.is_some());
    assert_eq!(a.document().unwrap(), text);
    assert!(!a.git(&["status", "--short"]).contains("arch.md"));
}

#[test]
fn diff_is_minimal_and_only_known_files_are_written() {
    let a = Linked::new();
    fs::write(a.path("main.rs"), "fn main() {}").unwrap();
    a.git(&["init", "-q"]);
    a.add("One", None);
    a.add("Two", None);
    a.set_document("# Shop\n");
    a.sync();
    a.commit();

    a.add("Three", None);
    a.sync();

    let diff = a.git(&["diff", "--unified=0"]);
    let changed: Vec<_> = diff
        .lines()
        .filter(|l| l.starts_with(['+', '-']) && !l.starts_with("+++") && !l.starts_with("---"))
        .collect();
    assert!(changed.iter().any(|line| line.contains("Three")), "{diff}");
    assert!(changed.len() <= 6, "{diff}");
    assert_eq!(a.files(), ["arch.md", "horizon/diagram.json", "main.rs"]);
}

#[test]
fn own_write_is_ignored_and_the_same_content_is_not_written_again() {
    let a = Linked::new();
    a.add("One", None);
    a.sync();
    let written = fs::metadata(a.path(DIAGRAM)).unwrap().modified().unwrap();

    let loaded = a.sync();

    assert!(loaded.diagram.is_none() && loaded.document.is_none());
    assert_eq!(
        fs::metadata(a.path(DIAGRAM)).unwrap().modified().unwrap(),
        written
    );
}

#[test]
fn external_edit_loads_as_one_batch_and_keeps_its_own_spaces() {
    let a = Linked::new();
    a.add("One", None);
    a.add("Two", None);
    a.sync();
    let edited = a
        .text(DIAGRAM)
        .replace("\"One\"", "\"Uno\"")
        .replace("\"Two\"", "\"Dos\"")
        .replace("  ", "\t");
    fs::write(a.path(DIAGRAM), &edited).unwrap();

    let (id, result) = a.sync().diagram.unwrap();
    assert_eq!(result.changed_ids.len(), 2);
    assert_eq!(a.names(), ["Dos", "Uno"]);
    a.sync();
    assert_eq!(a.text(DIAGRAM), edited);

    undo(&a.bench.db, id).unwrap();
    assert_eq!(a.names(), ["One", "Two"]);
}

#[test]
fn conflict_keeps_both() {
    for (keep, kept_here) in [(Keep::Mine, "mine\n"), (Keep::File, "theirs\n")] {
        let a = Linked::new();
        let backups = tempfile::tempdir().unwrap();
        a.set_document("start\n");
        a.sync();
        a.set_document("mine\n");
        fs::write(a.path("arch.md"), "theirs\n").unwrap();

        assert_eq!(a.problems(), [(DOCUMENT.to_owned(), FileState::Conflict)]);
        assert_eq!(
            (a.text("arch.md"), a.document().unwrap()),
            ("theirs\n".into(), "mine\n".into())
        );

        // without a place for the other version, nothing changes
        let file = a.path("main.rs");
        fs::write(&file, "").unwrap();
        assert!(matches!(
            resolve(&a.bench.db, a.project, DOCUMENT, keep, &file),
            Err(SyncError::Backup(_))
        ));
        assert_eq!(
            (a.text("arch.md"), a.document().unwrap()),
            ("theirs\n".into(), "mine\n".into())
        );

        resolve(&a.bench.db, a.project, DOCUMENT, keep, backups.path()).unwrap();
        a.sync();
        assert_eq!(
            (a.text("arch.md"), a.document().unwrap()),
            (kept_here.into(), kept_here.into())
        );
        let other = fs::read_dir(backups.path())
            .unwrap()
            .next()
            .unwrap()
            .unwrap()
            .path();
        let other = fs::read_to_string(other).unwrap();
        assert!(other != kept_here && other != "start\n");
    }
}

#[test]
fn two_diagrams_at_the_first_link_ask() {
    let (a, b) = (Linked::new(), Linked::unlinked());
    a.add("One", None);
    a.sync();
    b.add("Other", None);
    fs::create_dir(b.path(FOLDER)).unwrap();
    fs::copy(a.path(DIAGRAM), b.path(DIAGRAM)).unwrap();
    link(&b.bench.db, b.project, b.folder.path()).unwrap();

    assert_eq!(b.problems(), [(DIAGRAM.to_owned(), FileState::Conflict)]);
    let backups = tempfile::tempdir().unwrap();
    resolve(&b.bench.db, b.project, DIAGRAM, Keep::File, backups.path()).unwrap();
    assert_eq!(b.names(), ["One"]);
}

#[test]
fn branch_switch_and_a_merge_with_a_conflict() {
    let a = Linked::new();
    a.git(&["init", "-q"]);
    a.add("One", None);
    a.set_document("line\n");
    a.sync();
    a.commit();
    a.git(&["checkout", "-qb", "other"]);
    a.add("Two", None);
    a.set_document("other line\n");
    a.sync();
    a.commit();

    a.git(&["checkout", "-q", "main"]);
    a.sync();
    assert_eq!(
        (a.names(), a.document().unwrap()),
        (vec!["One".to_owned()], "line\n".to_owned())
    );
    a.set_document("main line\n");
    a.sync();
    a.commit();

    // git_markers_not_overwritten
    a.git(&["merge", "-q", "other"]);
    let conflict = a.text("arch.md");
    assert!(conflict.contains("<<<<<<< "));
    a.set_document("changed here too\n");
    assert_eq!(a.problems(), [(DOCUMENT.to_owned(), FileState::Invalid)]);
    assert_eq!(a.text("arch.md"), conflict);
    // the diagram had no conflict, and is there
    assert_eq!(a.names(), ["One", "Two"]);

    // valid again: both sides changed
    fs::write(a.path("arch.md"), "solved\n").unwrap();
    assert_eq!(a.problems(), [(DOCUMENT.to_owned(), FileState::Conflict)]);
}

#[test]
fn a_file_that_cannot_be_read_is_never_overwritten() {
    let a = Linked::new();
    a.add("One", None);
    a.sync();
    for text in ["{", "", "{\"format\": 99}", "[]"] {
        fs::write(a.path(DIAGRAM), text).unwrap();
        a.add("More", None);
        let (state, _) = sync(&a.bench.db, a.project, Some("<svg/>"))
            .unwrap()
            .unwrap();
        assert_eq!(state.problems[0].state, FileState::Invalid, "{text}");
        assert_eq!(a.text(DIAGRAM), text);
    }
    assert!(!a.path(PICTURE).exists());
}

#[test]
fn folder_removed_and_a_file_removed() {
    let a = Linked::new();
    a.add("One", None);
    a.sync();

    fs::remove_file(a.path(DIAGRAM)).unwrap();
    a.sync();
    assert!(!a.path(DIAGRAM).exists());
    a.add("Two", None);
    a.sync();
    assert!(a.text(DIAGRAM).contains("Two"));

    let away = a.folder.path().with_extension("away");
    fs::rename(a.folder.path(), &away).unwrap();
    a.add("Three", None);
    let (state, _) = sync(&a.bench.db, a.project, None).unwrap().unwrap();
    assert!(state.is_missing);
    assert!(!a.folder.path().exists());
    fs::rename(&away, a.folder.path()).unwrap();
    a.sync();
    assert!(a.text(DIAGRAM).contains("Three"));
}

#[test]
fn opened_without_the_pack_of_a_cloud_it_keeps_the_icon_and_copies_no_picture() {
    let a = Linked::new();
    a.bench
        .db
        .write::<_, DbError>(|db| {
            db.execute(
                "INSERT INTO cloud_icons VALUES ('aws:aws-lambda', 'AWS Lambda', 'lambda', 'AWS compute',
                 'image/svg+xml', ?1, 'pack.zip', 'https://example.com')",
                [ICON.as_bytes()],
            )?;
            Ok(())
        })
        .unwrap();
    a.bench.kit.read_clouds(&a.bench.db).unwrap();
    a.add("One", Some("aws:aws-lambda"));
    a.sync();
    assert!(!a.files().iter().any(|name| name.contains("assets")));

    let other = Bench::real();
    let opened = open_folder(&other.db, a.folder.path()).unwrap();
    sync(&other.db, opened.id, None).unwrap();

    let copy = read_diagram(&other.db, opened.diagram_id).unwrap().unwrap();
    assert_eq!(copy.diagram, a.diagram());
    let key = copy.diagram.components[0].asset.clone().unwrap();
    assert_eq!(import::cloud_of(&key).as_deref(), Some("AWS"));
    assert!(other.kit.assets(&other.db, &[key]).unwrap().is_empty());
}

#[test]
fn opened_on_another_computer_it_is_the_same_with_its_images() {
    let a = Linked::new();
    let logo = import_asset(&a.bench.db, a.project, "my logo.svg", ICON.into()).unwrap();
    let unused = import_asset(
        &a.bench.db,
        a.project,
        "unused.svg",
        ICON.replace("f00", "0f0").into(),
    )
    .unwrap();
    a.add("One", Some(&String::from(logo.key.clone())));
    a.set_document("# Text\n");
    a.sync();
    assert_eq!(a.files().len(), 3, "{:?}", a.files());

    let other = Bench::real();
    let opened = open_folder(&other.db, a.folder.path()).unwrap();
    sync(&other.db, opened.id, None).unwrap();

    let copy = read_diagram(&other.db, opened.diagram_id)
        .unwrap()
        .unwrap()
        .diagram;
    assert_eq!(copy, a.diagram());
    let icons = other.kit.assets(&other.db, &[logo.key]).unwrap();
    assert!(icons[0].light.starts_with("data:image/svg+xml"));
    assert_eq!(
        document::read(&other.db, opened.id)
            .unwrap()
            .unwrap()
            .markdown,
        "# Text\n"
    );
    // again: the same project
    assert_eq!(
        open_folder(&other.db, a.folder.path()).unwrap().id,
        opened.id
    );
    let _ = unused;
}

#[test]
fn an_image_that_is_not_used_any_more_goes_unless_the_person_changed_it() {
    for is_changed in [false, true] {
        let a = Linked::new();
        let logo = import_asset(&a.bench.db, a.project, "logo.svg", ICON.into()).unwrap();
        a.add("One", Some(&String::from(logo.key)));
        a.sync();
        let file = a
            .files()
            .into_iter()
            .find(|name| name.contains("assets"))
            .unwrap();
        if is_changed {
            fs::write(a.path(&file), "mine").unwrap();
        }
        let id = projects::get(&a.bench.db, a.project).unwrap().diagram_id;
        undo(&a.bench.db, id).unwrap();
        a.sync();
        assert_eq!(a.path(&file).exists(), is_changed);
    }
}

#[test]
fn a_path_of_somebody_else_never_leaves_the_folder_of_the_images() {
    let a = Linked::new();
    fs::write(a.path("mine.txt"), "mine").unwrap();
    // as in a backup that was made to harm
    a.bench
        .db
        .write::<_, DbError>(|db| {
            db.execute(
                "INSERT INTO synced_files (project_id, path, synced_hash, state)
                 VALUES (?1, 'horizon/assets/../../mine.txt', ?2, 'ok')",
                [a.project.to_string(), hash(b"mine")],
            )?;
            Ok(())
        })
        .unwrap();

    a.add("One", None);
    a.sync();

    assert_eq!(a.text("mine.txt"), "mine");
}

#[test]
fn a_folder_is_linked_once_and_the_same_diagram_is_not_opened_twice() {
    let a = Linked::new();
    a.add("One", None);
    a.sync();
    let db = &a.bench.db;
    let other = projects::create(db, "Other", None).unwrap().id;
    assert!(matches!(link(db, other, &a.path(".")), Err(SyncError::Taken(name)) if name == "Shop"));

    let clone = tempfile::tempdir().unwrap();
    assert!(matches!(
        open_folder(db, clone.path()),
        Err(SyncError::Empty)
    ));
    fs::create_dir(clone.path().join(FOLDER)).unwrap();
    fs::copy(a.path(DIAGRAM), clone.path().join(DIAGRAM)).unwrap();
    assert!(matches!(
        open_folder(db, clone.path()),
        Err(SyncError::SameDiagram(_))
    ));
    link(db, other, clone.path()).unwrap();
    let (state, _) = sync(db, other, None).unwrap().unwrap();
    assert_eq!(state.problems[0].state, FileState::Invalid);

    unlink(db, a.project).unwrap();
    assert!(sync(db, a.project, None).unwrap().is_none());
    assert!(a.path(DIAGRAM).exists());
}

#[test]
fn the_picture_is_written_when_it_changed() {
    let a = Linked::new();
    a.add("One", None);
    for svg in ["<svg/>", "<svg></svg>"] {
        sync(&a.bench.db, a.project, Some(svg)).unwrap();
        assert_eq!(a.text(PICTURE), svg);
    }

    // the picture of the diagram before a pull
    let pulled = a.text(DIAGRAM).replace("One", "Uno");
    fs::write(a.path(DIAGRAM), pulled).unwrap();
    sync(&a.bench.db, a.project, Some("<old/>")).unwrap();
    assert_eq!(a.text(PICTURE), "<svg></svg>");
    // a branch without the diagram
    fs::remove_dir_all(a.path(FOLDER)).unwrap();
    sync(&a.bench.db, a.project, Some("<svg/>")).unwrap();
    assert!(!a.path(FOLDER).exists());
}

#[cfg(unix)]
#[test]
fn symlink_folder() {
    use std::os::unix::fs::symlink;
    let a = Linked::unlinked();
    let outside = tempfile::tempdir().unwrap();
    let way = outside.path().join("way");
    symlink(a.folder.path(), &way).unwrap();
    link(&a.bench.db, a.project, &way).unwrap();
    a.add("One", None);
    a.set_document("mine\n");

    // links inside the folder are never followed
    fs::write(outside.path().join("secret.md"), "secret").unwrap();
    symlink(outside.path().join("secret.md"), a.path("arch.md")).unwrap();
    symlink(outside.path(), a.path(FOLDER)).unwrap();
    assert_eq!(
        a.problems(),
        [
            (DIAGRAM.to_owned(), FileState::Invalid),
            (DOCUMENT.to_owned(), FileState::Invalid)
        ]
    );
    assert_eq!(
        fs::read_to_string(outside.path().join("secret.md")).unwrap(),
        "secret"
    );
    assert!(!outside.path().join("diagram.json").exists());

    fs::remove_file(a.path(FOLDER)).unwrap();
    fs::remove_file(a.path("arch.md")).unwrap();
    a.sync();
    assert!(a.path(DIAGRAM).exists());
}
