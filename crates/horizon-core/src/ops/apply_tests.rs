use std::time::{Duration, Instant};

use proptest::prelude::*;
use proptest::test_runner::{Config, TestRunner};
use serde_json::{Value, json};

use super::*;
use crate::db::Db;
use crate::model::{Diagram, ItemId};

struct Kit;

impl IconLookup for Kit {
    fn exists(&self, key: &str) -> bool {
        ["go", "postgresql"].contains(&key)
    }

    fn suggest(&self, _: &str) -> Vec<String> {
        (0..7).map(|n| format!("icon-{n}")).collect()
    }
}

struct Bench {
    db: Db,
    id: ItemId,
    _folder: tempfile::TempDir,
}

impl Bench {
    fn new() -> Self {
        let folder = tempfile::tempdir().unwrap();
        let db = Db::open(folder.path()).unwrap();
        let id = new_diagram(&db);
        Self {
            db,
            id,
            _folder: folder,
        }
    }

    fn read(&self) -> (Diagram, u32) {
        {
            let view = read_diagram(&self.db, self.id).unwrap().unwrap();
            (view.diagram, view.revision)
        }
    }

    fn send(&self, operations: Value) -> Result<BatchResult, Vec<OpError>> {
        send(
            &self.db,
            self.id,
            serde_json::from_value(operations).unwrap(),
        )
    }

    fn codes(&self, operations: Value) -> Vec<(Option<u32>, ErrorCode)> {
        let errors = self.send(operations).unwrap_err();
        errors.iter().map(|e| (e.index, e.code)).collect()
    }

    fn undo(&self) -> Option<HistoryStep> {
        undo(&self.db, self.id).unwrap()
    }

    fn redo(&self) -> Option<HistoryStep> {
        redo(&self.db, self.id).unwrap()
    }
}

fn new_diagram(db: &Db) -> ItemId {
    let id = ItemId::new();
    db.write(|t| {
        t.execute(
            "INSERT INTO projects (id, name, created_at, updated_at) VALUES (?1, 'P', 0, 0)",
            [id.to_string()],
        )?;
        t.execute(
            "INSERT INTO diagrams (id, project_id) VALUES (?1, ?1)",
            [id.to_string()],
        )?;
        Ok::<_, crate::db::DbError>(())
    })
    .unwrap();
    id
}

fn request(id: ItemId, operations: Vec<Operation>) -> BatchRequest {
    BatchRequest {
        diagram_id: id,
        actor: Actor::User,
        operations,
        expected_revision: None,
    }
}

fn send(db: &Db, id: ItemId, operations: Vec<Operation>) -> Result<BatchResult, Vec<OpError>> {
    match apply_batch(db, &Kit, request(id, operations)) {
        Ok(result) => Ok(result),
        Err(ApplyError::Refused(errors)) => Err(errors),
        Err(ApplyError::Db(error)) => panic!("{error:?}"),
    }
}

/// Two groups, one in the other, three components and three connections.
fn sample() -> Value {
    json!([
        { "op": "add_group", "ref": "outer", "name": "Outer", "color": "green", "border": "dashed", "direction": "TB" },
        { "op": "add_group", "ref": "inner", "name": "Inner", "group": "outer", "icon": "go" },
        { "op": "add_component", "ref": "api", "name": "API", "icon": "go", "group": "inner", "form": "icon",
          "note": "one", "subtitle": "v2" },
        { "op": "add_component", "ref": "db", "name": "DB", "icon": "postgresql" },
        { "op": "add_component", "ref": "web", "name": "Web", "group": "outer" },
        { "op": "connect", "ref": "sql", "from": "api", "to": "db", "kind": "async", "label": "SQL" },
        { "op": "connect", "ref": "self", "from": "api", "to": "api" },
        { "op": "connect", "ref": "all", "from": "db", "to": "outer", "kind": "relation" },
        { "op": "pin", "target": "web", "position": { "x": -4, "y": 12 } },
        { "op": "set_diagram", "title": "T", "subtitle": "S", "direction": "TB", "show_legend": true }
    ])
}

#[test]
fn a_batch_is_saved_with_every_field() {
    let bench = Bench::new();

    let result = bench.send(sample()).unwrap();

    let (diagram, revision) = bench.read();
    assert_eq!((revision, result.revision), (1, 1));
    assert_eq!(result.created.len(), 8);
    let api = diagram.components.iter().find(|c| c.name == "API").unwrap();
    assert_eq!(api.id, result.created["api"]);
    assert_eq!(api.group_id, Some(result.created["inner"]));
    assert_eq!(
        serde_json::to_value(api).unwrap(),
        json!({ "id": api.id, "name": "API", "subtitle": "v2", "icon": "go", "group": result.created["inner"],
            "form": "icon", "note": "one" })
    );
    let web = diagram.components.iter().find(|c| c.name == "Web").unwrap();
    assert_eq!(web.pin.map(|pin| (pin.x, pin.y)), Some((-4, 12)));
    assert_eq!((diagram.title.as_str(), diagram.show_legend), ("T", true));
    // what is saved respects every rule of a diagram
    assert_eq!(diagram.clone().check(), Ok(diagram));
}

#[test]
fn all_or_nothing() {
    let bench = Bench::new();
    let mut batch: Vec<Value> = (0..10)
        .map(|n| json!({ "op": "add_component", "name": format!("C{n}") }))
        .collect();
    batch[6] = json!({ "op": "add_component", "name": "Seven", "icon": "postgress" });

    let errors = bench.send(json!(batch)).unwrap_err();

    assert_eq!(errors.len(), 1);
    assert_eq!(
        (errors[0].index, errors[0].code),
        (Some(6), ErrorCode::UnknownIcon)
    );
    assert_eq!(errors[0].message, "the icon \"postgress\" does not exist");
    assert_eq!(errors[0].suggestions.len(), 5);
    assert_eq!(bench.read(), (Diagram::default(), 0));
    assert_eq!(bench.undo(), None);
}

#[test]
fn returns_all_errors() {
    let bench = Bench::new();
    let gone = "01931b9e-7c1a-7000-8000-000000000001";

    let found = bench.codes(json!([
        { "op": "add_component", "ref": "bad", "name": " " },
        { "op": "add_component", "name": "A", "icon": "nope", "group": gone },
        { "op": "add_component", "ref": "worse", "name": "B", "icon": "nope" },
        { "op": "connect", "from": "bad", "to": "worse" },
        { "op": "connect", "from": gone, "to": gone },
        { "op": "add_component", "name": "C", "icon": format!("project:{gone}") }
    ]));

    assert_eq!(
        found,
        [
            (Some(0), ErrorCode::InvalidValue),
            (Some(1), ErrorCode::UnknownItem),
            (Some(1), ErrorCode::UnknownIcon),
            (Some(2), ErrorCode::UnknownIcon),
            (Some(4), ErrorCode::UnknownItem),
            (Some(4), ErrorCode::UnknownItem),
            (Some(5), ErrorCode::UnknownIcon),
        ]
    );
}

#[test]
fn cascade_connections() {
    let bench = Bench::new();
    let ids = bench.send(sample()).unwrap().created;
    let before = bench.read().0;

    bench
        .send(json!([{ "op": "remove_component", "target": ids["db"] }]))
        .unwrap();

    let after = bench.read().0;
    let left: Vec<_> = after.connections.iter().map(|c| c.id).collect();
    assert_eq!(left, [ids["self"]]);
    assert_eq!(bench.undo().unwrap().revision, 3);
    assert_eq!(bench.read(), (before, 3));
}

#[test]
fn a_removed_item_cannot_be_used() {
    let bench = Bench::new();
    let ids = bench.send(sample()).unwrap().created;

    let found = bench.codes(json!([
        { "op": "remove_component", "target": ids["db"] },
        { "op": "connect", "from": ids["api"], "to": ids["db"] }
    ]));

    assert_eq!(found, [(Some(1), ErrorCode::UnknownItem)]);
}

#[test]
fn a_connection_survives_when_its_old_end_is_removed() {
    let bench = Bench::new();
    let ids = bench.send(sample()).unwrap().created;

    bench
        .send(json!([
            { "op": "update_connection", "target": ids["sql"], "patch": { "to": ids["web"] } },
            { "op": "remove_component", "target": ids["db"] }
        ]))
        .unwrap();

    let after = bench.read().0;
    let sql = after
        .connections
        .iter()
        .find(|c| c.id == ids["sql"])
        .unwrap();
    assert_eq!(sql.target, ids["web"]);
}

#[test]
fn a_removed_group_keeps_or_takes_its_content() {
    let bench = Bench::new();
    let ids = bench.send(sample()).unwrap().created;

    bench
        .send(json!([{ "op": "remove_group", "target": ids["inner"] }]))
        .unwrap();
    let kept = bench.read().0;
    let api = kept.components.iter().find(|c| c.id == ids["api"]).unwrap();
    assert_eq!(api.group_id, Some(ids["outer"]));

    bench.undo().unwrap();
    bench
        .send(json!([{ "op": "remove_group", "target": ids["outer"], "content": "with_content" }]))
        .unwrap();
    let left = bench.read().0;
    assert_eq!((left.groups.len(), left.connections.len()), (0, 0));
    assert_eq!(left.components.len(), 1);
}

#[test]
fn group_cycle_direct_and_deep() {
    let bench = Bench::new();
    let ids = bench.send(sample()).unwrap().created;

    let found = bench.codes(json!([
        { "op": "move_to_group", "target": ids["outer"], "group": ids["outer"] },
        { "op": "move_to_group", "target": ids["outer"], "group": ids["inner"] },
        { "op": "add_group", "ref": "deep", "name": "Deep", "group": ids["inner"] },
        { "op": "move_to_group", "target": ids["outer"], "group": "deep" }
    ]));

    assert_eq!(
        found,
        [0, 1, 3].map(|index| (Some(index), ErrorCode::GroupCycle))
    );
}

#[test]
fn a_group_is_never_connected_to_its_member() {
    let bench = Bench::new();
    let ids = bench.send(sample()).unwrap().created;

    let found = bench.codes(json!([
        { "op": "connect", "from": ids["api"], "to": ids["outer"] },
        { "op": "connect", "from": ids["outer"], "to": ids["outer"] },
        { "op": "update_connection", "target": ids["sql"], "patch": { "to": ids["inner"] } },
        // "all" joins the database and the outer group
        { "op": "move_to_group", "target": ids["db"], "group": ids["inner"] },
        { "op": "add_group", "ref": "box", "name": "Box" },
        { "op": "move_to_group", "target": ids["db"], "group": "box" },
        { "op": "move_to_group", "target": "box", "group": ids["outer"] }
    ]));

    assert_eq!(
        found,
        [0, 1, 2, 3, 6].map(|index| (Some(index), ErrorCode::InvalidValue))
    );
}

#[test]
fn revision_changed() {
    let bench = Bench::new();
    bench.send(sample()).unwrap();
    let operations = vec![Operation::Relayout {}];
    let mut request = request(bench.id, operations);

    request.expected_revision = Some(0);
    let refused = apply_batch(&bench.db, &Kit, request.clone()).unwrap_err();
    let ApplyError::Refused(errors) = refused else {
        panic!("{refused:?}");
    };
    assert_eq!(errors[0].code, ErrorCode::RevisionChanged);
    assert_eq!(errors[0].index, None);

    request.expected_revision = Some(1);
    assert_eq!(apply_batch(&bench.db, &Kit, request).unwrap().revision, 2);
}

#[test]
fn an_empty_batch_changes_nothing() {
    let bench = Bench::new();

    assert_eq!(bench.send(json!([])).unwrap().revision, 0);
    assert_eq!(bench.undo(), None);
}

#[test]
fn an_unknown_diagram_is_refused() {
    let bench = Bench::new();

    let errors = send(&bench.db, ItemId::new(), vec![Operation::Relayout {}]).unwrap_err();

    assert_eq!(errors[0].code, ErrorCode::UnknownItem);
}

#[test]
fn a_diagram_has_at_most_500_components() {
    let bench = Bench::new();
    let add = |count: usize| -> Value {
        (0..count)
            .map(|n| json!({ "op": "add_component", "name": format!("C{n}") }))
            .collect()
    };
    bench.send(add(499)).unwrap();

    assert_eq!(bench.codes(add(2)), [(None, ErrorCode::TooLong)]);
    bench.send(add(1)).unwrap();
}

#[test]
fn another_group_removes_the_pin() {
    let bench = Bench::new();
    let ids = bench.send(sample()).unwrap().created;
    let pin = || {
        let (diagram, _) = bench.read();
        let web = diagram.components.iter().find(|c| c.name == "Web");
        web.unwrap().pin.map(|pin| (pin.x, pin.y))
    };

    bench
        .send(json!([{ "op": "move_to_group", "target": ids["web"], "group": ids["outer"] }]))
        .unwrap();
    assert_eq!(pin(), Some((-4, 12)), "it did not leave its group");

    bench
        .send(json!([{ "op": "move_to_group", "target": ids["web"], "group": ids["inner"] }]))
        .unwrap();
    assert_eq!(pin(), None);
    bench.undo().unwrap();
    assert_eq!(pin(), Some((-4, 12)));

    // the person can choose the place in the same step
    bench
        .send(json!([
            { "op": "move_to_group", "target": ids["web"], "group": ids["inner"] },
            { "op": "pin", "target": ids["web"], "position": { "x": 8, "y": 16 } },
        ]))
        .unwrap();
    assert_eq!(pin(), Some((8, 16)));
}

#[test]
fn an_agent_never_places_anything() {
    let bench = Bench::new();
    let ids = bench.send(sample()).unwrap().created;
    let mut request = request(
        bench.id,
        serde_json::from_value(json!([{ "op": "unpin", "target": ids["web"] }])).unwrap(),
    );
    request.actor = Actor::agent("Claude Code").unwrap();

    assert!(matches!(
        apply_batch(&bench.db, &Kit, request),
        Err(ApplyError::Refused(_))
    ));
}

#[test]
fn redo_cleared_after_change() {
    let bench = Bench::new();
    let add = |name: &str| json!([{ "op": "add_component", "name": name }]);
    bench.send(add("A")).unwrap();
    bench.send(add("B")).unwrap();
    let both = bench.read().0;

    bench.undo().unwrap();
    bench.undo().unwrap();
    assert_eq!(bench.undo(), None);
    bench.redo().unwrap();
    assert_eq!(bench.redo().unwrap().revision, 6);
    assert_eq!(bench.redo(), None);
    assert_eq!(bench.read(), (both, 6));

    bench.undo().unwrap();
    bench.send(add("C")).unwrap();
    assert_eq!(bench.redo(), None);
    let names: Vec<_> = bench
        .read()
        .0
        .components
        .into_iter()
        .map(|c| c.name)
        .collect();
    assert_eq!(names, ["A", "C"]);
}

#[test]
fn history_limit() {
    let bench = Bench::new();
    for n in 0..203 {
        bench
            .send(json!([{ "op": "set_diagram", "title": format!("{n}") }]))
            .unwrap();
    }

    let undone = std::iter::from_fn(|| bench.undo()).count();

    assert_eq!(undone, 200);
    assert_eq!(bench.read().0.title, "2");
}

#[test]
fn two_threads_same_diagram() {
    let bench = Bench::new();
    std::thread::scope(|scope| {
        for _ in 0..2 {
            scope.spawn(|| {
                for _ in 0..30 {
                    bench
                        .send(json!([{ "op": "add_component", "name": "C" }]))
                        .unwrap();
                }
            });
        }
    });

    let (diagram, revision) = bench.read();
    assert_eq!((diagram.components.len(), revision), (60, 60));
}

#[test]
fn five_hundred_operations_are_quick() {
    let bench = Bench::new();
    let mut batch = vec![json!({ "op": "add_group", "ref": "g", "name": "G" })];
    for n in 0..166 {
        batch.push(
            json!({ "op": "add_component", "ref": format!("c{n}"), "name": "C", "icon": "go" }),
        );
        batch.push(json!({ "op": "connect", "from": format!("c{n}"), "to": "c0" }));
        batch.push(json!({ "op": "move_to_group", "target": format!("c{n}"), "group": "g" }));
    }
    let batch = json!(batch);

    // the best of three: another test can hold the processor or the disk
    let best = (0..3).map(|_| {
        let start = Instant::now();
        bench.send(batch.clone()).unwrap();
        start.elapsed()
    });

    let best = best.min().unwrap();
    assert!(best < Duration::from_millis(200), "{best:?}");
}

#[test]
fn a_layout_is_kept_for_its_revision_only() {
    let bench = Bench::new();
    let geometry = || read_diagram(&bench.db, bench.id).unwrap().unwrap().geometry;
    bench.send(sample()).unwrap();

    save_layout(&bench.db, bench.id, 0, "{\"old\":1}").unwrap();
    assert_eq!(geometry(), None);
    save_layout(&bench.db, bench.id, 1, "{}").unwrap();
    save_layout(&bench.db, bench.id, 1, "{\"new\":1}").unwrap();
    assert_eq!(geometry().as_deref(), Some("{\"new\":1}"));

    bench.send(json!([{ "op": "relayout" }])).unwrap();
    assert_eq!(geometry(), None);
}

#[test]
fn undo_restores_geometry() {
    let bench = Bench::new();
    let view = || read_diagram(&bench.db, bench.id).unwrap().unwrap();
    let save = |places: &str| {
        save_layout(&bench.db, bench.id, view().revision, places).unwrap();
    };
    bench.send(sample()).unwrap();
    save("1");
    let first = view().diagram;

    bench
        .send(json!([{ "op": "add_component", "name": "Cache" }]))
        .unwrap();
    // the new layout starts from the last one
    let previous = view().previous.unwrap();
    assert_eq!((view().geometry, &previous.diagram), (None, &first));
    assert_eq!(previous.geometry, "1");
    save("2");
    bench.send(json!([{ "op": "relayout" }])).unwrap();
    // and this one from nothing
    assert_eq!((view().geometry, view().previous), (None, None));
    save("3");

    for places in ["2", "1"] {
        bench.undo().unwrap();
        assert_eq!(view().geometry.as_deref(), Some(places));
    }
    for places in ["2", "3"] {
        bench.redo().unwrap();
        assert_eq!(view().geometry.as_deref(), Some(places));
    }
}

#[test]
fn unpin_all_then_undo() {
    let bench = Bench::new();
    let view = || read_diagram(&bench.db, bench.id).unwrap().unwrap();
    let ids = bench.send(sample()).unwrap().created;
    let pin = |x: i32| json!({ "op": "pin", "target": ids["db"], "position": { "x": x, "y": 16 } });
    bench.send(json!([pin(-8)])).unwrap();
    save_layout(&bench.db, bench.id, 2, "\"pinned\"").unwrap();
    let before = view();

    bench
        .send(json!([{ "op": "unpin", "target": ids["db"] }, { "op": "relayout" }]))
        .unwrap();
    assert_ne!(view().diagram, before.diagram);
    assert_eq!(view().geometry, None);

    bench.undo().unwrap();
    assert_eq!(view().diagram, before.diagram);
    assert_eq!(view().geometry, before.geometry);
}

#[test]
fn only_the_last_layouts_are_kept() {
    let bench = Bench::new();
    for revision in 0..60 {
        save_layout(&bench.db, bench.id, revision, "{}").unwrap();
        bench
            .send(json!([{ "op": "set_diagram", "title": revision.to_string() }]))
            .unwrap();
    }

    let count: u32 = (bench.db)
        .read(|db| {
            db.query_row("SELECT count(*) FROM layouts", [], |row| row.get(0))
                .map_err(Into::<crate::db::DbError>::into)
        })
        .unwrap();
    assert_eq!(count, 50);
}

#[test]
fn a_layout_has_a_limit_and_is_json() {
    let bench = Bench::new();
    let longest = format!("\"{}\"", "a".repeat(MAX_GEOMETRY_BYTES - 2));

    save_layout(&bench.db, bench.id, 0, &longest).unwrap();
    for refused in [format!("{longest} "), "{".to_owned()] {
        assert!(matches!(
            save_layout(&bench.db, bench.id, 0, &refused),
            Err(ApplyError::Refused(_))
        ));
    }
}

#[test]
fn the_last_changes_are_told_in_words() {
    let bench = Bench::new();
    let ids = bench.send(sample()).unwrap().created;
    let last = || {
        recent_changes(&bench.db, bench.id, 1)
            .unwrap()
            .remove(0)
            .text
    };
    assert_eq!(last(), "Added API and 4 more");

    for (operation, text) in [
        (
            json!({ "op": "connect", "from": ids["web"], "to": ids["db"] }),
            "Connected Web to DB",
        ),
        (
            json!({ "op": "disconnect", "target": ids["self"] }),
            "Disconnected API from API",
        ),
        (
            json!({ "op": "update_connection", "target": ids["sql"], "patch": { "label": "TCP" } }),
            "Changed the connection from API to DB",
        ),
        (
            json!({ "op": "pin", "target": ids["db"], "position": { "x": 1, "y": 1 } }),
            "Moved DB",
        ),
        (
            json!({ "op": "update_component", "target": ids["db"], "patch": { "name": "Data" } }),
            "Changed Data",
        ),
        (
            json!({ "op": "update_group", "target": ids["inner"], "patch": { "color": "red" } }),
            "Changed Inner",
        ),
        (
            json!({ "op": "remove_component", "target": ids["db"] }),
            "Removed Data",
        ),
        (
            json!({ "op": "set_diagram", "title": "New" }),
            "Changed the diagram",
        ),
        (json!({ "op": "relayout" }), "Tidied up"),
    ] {
        bench.send(json!([operation])).unwrap();
        assert_eq!(last(), text);
    }

    bench.undo().unwrap();
    bench.undo().unwrap();
    let changes = recent_changes(&bench.db, bench.id, 3).unwrap();
    let texts: Vec<_> = changes.iter().map(|change| change.text.as_str()).collect();
    assert_eq!(texts, ["Removed Data", "Changed Inner", "Changed Data"]);
    assert_eq!(changes[0].actor, "user");
}

#[test]
fn undo_and_redo_name_what_they_change_and_who_made_it() {
    let bench = Bench::new();
    bench
        .send(json!([{ "op": "add_component", "name": "API" }]))
        .unwrap();
    let request = BatchRequest {
        diagram_id: bench.id,
        actor: Actor::agent("Claude Code").unwrap(),
        operations: serde_json::from_value(json!([
            { "op": "add_component", "name": "Redis" },
            { "op": "add_component", "name": "Worker" }
        ]))
        .unwrap(),
        expected_revision: None,
    };
    apply_batch(&bench.db, &Kit, request).unwrap();

    let undone = bench.undo().unwrap();
    assert_eq!(undone.change.actor, "agent:Claude Code");
    assert_eq!(undone.change.text, "Added Redis and 1 more");
    assert_eq!(undone.changed_ids.len(), 2);
    assert_eq!(bench.undo().unwrap().change.actor, "user");
    assert_eq!(bench.redo().unwrap().change.text, "Added API");
    assert_eq!(bench.redo().unwrap().change, undone.change);
}

/// Turns numbers into an operation on items that exist, or on the ones this batch creates.
fn operation(index: usize, [op, a, b, c]: [usize; 4], diagram: &Diagram) -> Value {
    let pick = |ids: Vec<ItemId>, n: usize| ids.get(n % ids.len().max(1)).copied();
    let groups = || diagram.groups.iter().map(|g| g.id).collect::<Vec<_>>();
    let components = || diagram.components.iter().map(|x| x.id).collect::<Vec<_>>();
    let connections = diagram.connections.iter().map(|x| x.id).collect();
    let new = format!("n{index}");
    // now and then an item of this batch, when there is one
    let any = |n: usize| {
        if n.is_multiple_of(3) && index > 0 {
            json!(format!("n{}", n % index))
        } else {
            json!(pick([components(), groups()].concat(), n))
        }
    };
    let (group, component) = (json!(pick(groups(), a)), json!(pick(components(), a)));
    let text = [Value::Null, json!("x"), json!("é 👩‍💻")][c % 3].clone();
    let icon = [Value::Null, json!("go")][c % 2].clone();
    let side = ["LR", "TB"][c % 2];
    match op % 15 {
        0 | 1 => {
            json!({ "op": "add_component", "ref": new, "name": "New", "group": pick(groups(), b),
            "icon": icon, "note": text })
        }
        2 => {
            json!({ "op": "add_group", "ref": new, "name": "New", "group": pick(groups(), b), "direction": side })
        }
        3 | 4 => {
            json!({ "op": "connect", "ref": new, "from": any(a), "to": any(b), "label": text })
        }
        5 => json!({ "op": "update_component", "target": component,
            "patch": { "name": "Other", "subtitle": text, "icon": icon, "form": "icon" } }),
        6 => json!({ "op": "remove_component", "target": component }),
        7 => json!({ "op": "update_group", "target": group,
            "patch": { "name": "Other", "color": "red", "icon": icon, "border": "dashed", "direction": null } }),
        8 => json!({ "op": "remove_group", "target": group,
            "content": (["keep_members", "with_content"][c % 2]) }),
        9 | 10 => json!({ "op": "move_to_group", "target": any(a), "group": pick(groups(), b) }),
        11 => json!({ "op": "update_connection", "target": pick(connections, a),
            "patch": { "from": any(b), "kind": "two_way", "label": text } }),
        12 => json!({ "op": "disconnect", "target": pick(connections, a) }),
        13 => json!({ "op": "pin", "target": component, "position": { "x": b, "y": c } }),
        _ => json!({ "op": "set_diagram", "title": "Other", "subtitle": text, "direction": side }),
    }
}

/// Any batch: refused, it changes nothing; without its wrong operations, undo and redo are exact.
#[test]
fn undo_restores_exactly() {
    let bench = Bench::new();
    // 500 diagrams: waiting for the disk each time would only make the test slow
    bench
        .db
        .read(|c| Ok(c.execute_batch("PRAGMA synchronous = OFF")?))
        .unwrap();
    let batches = proptest::collection::vec(any::<[u16; 4]>(), 1..25);
    let applied = std::cell::Cell::new(0);

    TestRunner::new(Config {
        cases: 500,
        failure_persistence: None,
        ..Config::default()
    })
    .run(&(batches.clone(), batches), |(first, second)| {
        let id = new_diagram(&bench.db);
        let read = || read_diagram(&bench.db, id).unwrap().unwrap().diagram;
        send(&bench.db, id, serde_json::from_value(sample()).unwrap()).unwrap();
        for numbers in [first, second] {
            let before = read();
            let values = numbers.iter().enumerate();
            let mut batch: Vec<Operation> = values
                .filter_map(|(index, numbers)| {
                    let value = operation(index, numbers.map(usize::from), &before);
                    // there may be no item left to point to
                    serde_json::from_value(value).ok()
                })
                .collect();
            while let Err(errors) = send(&bench.db, id, batch.clone()) {
                prop_assert_eq!(&read(), &before);
                let wrong: Vec<_> = errors.iter().filter_map(|e| e.index).collect();
                prop_assert!(!wrong.is_empty());
                let mut index = 0;
                batch.retain(|_| {
                    index += 1;
                    !wrong.contains(&(index - 1))
                });
            }
            if batch.is_empty() {
                continue;
            }
            applied.set(applied.get() + batch.len());
            let after = read();
            prop_assert_eq!(after.clone().check(), Ok(after.clone()));
            undo(&bench.db, id).unwrap();
            prop_assert_eq!(&read(), &before);
            redo(&bench.db, id).unwrap();
            prop_assert_eq!(&read(), &after);
        }
        Ok(())
    })
    .unwrap();
    assert!(applied.get() > 5000, "only {} were accepted", applied.get());
}
