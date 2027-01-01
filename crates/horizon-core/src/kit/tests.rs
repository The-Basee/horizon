use std::fs;
use std::time::{Duration, Instant};

use rusqlite::params;
use serde_json::{Value, json};
use tempfile::TempDir;

use super::*;
use crate::ops::{Actor, ApplyError, BatchRequest, apply_batch, parse, read_diagram};
use crate::projects;

/// A kit file and a database, in one folder.
pub(crate) struct Bench {
    pub kit: Kit,
    pub db: Db,
    _folder: TempDir,
}

impl Bench {
    /// The kit is written as `kit-build` does, with its tables, but with the key in place of the picture.
    fn new(packs: &[(&str, Vec<Value>)]) -> Self {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("kit.db");
        let mut connection = Connection::open(&file).unwrap();
        let t = connection.transaction().unwrap();
        t.execute_batch(include_str!("../../../../kit/build/src/schema.sql"))
            .unwrap();
        let texts = |value: &Value| -> Vec<String> {
            serde_json::from_value(value.clone()).unwrap_or_default()
        };
        for (pack, entries) in packs {
            // only the logos of the technologies have an owner
            t.execute(
                "INSERT INTO packs VALUES (?1, upper(?1), ?1 = 'tech')",
                [pack],
            )
            .unwrap();
            for entry in entries {
                let text = |field: &str| entry[field].as_str().unwrap();
                t.execute(
                    "INSERT INTO assets VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'light', 's', 'MIT', NULL)",
                    params![
                        text("key"),
                        pack,
                        text("category"),
                        text("name"),
                        texts(&entry["aliases"]).join("\n"),
                        text("key").as_bytes(),
                        entry["dark"].as_str().map(str::as_bytes),
                    ],
                )
                .unwrap();
                for old in texts(&entry["renamed_from"]) {
                    t.execute("INSERT INTO renamed VALUES (?1, ?2)", [&old, text("key")])
                        .unwrap();
                }
            }
        }
        t.execute("INSERT INTO assets_fts (assets_fts) VALUES ('rebuild')", [])
            .unwrap();
        t.commit().unwrap();
        connection.close().unwrap();
        Self {
            kit: Kit::open(&file).unwrap(),
            db: Db::open(&folder.path().join("data")).unwrap(),
            _folder: folder,
        }
    }

    /// The icons Horizon ships.
    pub fn real() -> Self {
        let packs = ["generic", "illustrations", "interface", "tech"].map(|pack| {
            let file = format!(
                "{}/../../kit/packs/{pack}/pack.json",
                env!("CARGO_MANIFEST_DIR")
            );
            let content: Value = serde_json::from_str(&fs::read_to_string(file).unwrap()).unwrap();
            (pack, content["entries"].as_array().unwrap().clone())
        });
        Self::new(&packs)
    }

    fn names(&self, text: &str, project: Option<ItemId>) -> Vec<String> {
        let hits = self.kit.search(&self.db, text, project, 50).unwrap();
        hits.into_iter().map(|hit| hit.name).collect()
    }

    fn project(&self) -> ItemId {
        projects::create(&self.db, "A", None).unwrap().id
    }

    /// An icon the person added.
    pub fn import(&self, project: ItemId, name: &str, aliases: &str) -> AssetKey {
        let id = ItemId::new();
        self.sql(&format!(
            "INSERT INTO assets (id, project_id, name, aliases, mime, data_light, sha256)
             VALUES ('{id}', '{project}', '{name}', '{aliases}', 'image/png', x'666f6f', '')"
        ));
        AssetKey::Project(id)
    }

    fn sql(&self, sql: &str) {
        self.db
            .write(|t| t.execute_batch(sql).map_err(DbError::from))
            .unwrap();
    }

    /// Adds a component with each of these icons.
    pub fn draw(&self, project: ItemId, icons: &[&str]) -> Result<(), ApplyError> {
        for icon in icons {
            let operation = json!({ "op": "add_component", "name": "A", "icon": icon });
            let request = BatchRequest {
                diagram_id: projects::open(&self.db, project).unwrap().diagram_id,
                actor: Actor::User,
                operations: parse(vec![operation]).unwrap(),
                expected_revision: None,
            };
            apply_batch(&self.db, &self.kit, request)?;
        }
        Ok(())
    }
}

fn icon(key: &str, name: &str, aliases: &[&str]) -> Value {
    json!({ "key": key, "name": name, "category": "database", "aliases": aliases })
}

/// A technology of the list is found by its name and by every other name.
#[test]
fn coverage_is_valid() {
    let file = concat!(env!("CARGO_MANIFEST_DIR"), "/../../kit/coverage.json");
    let list: Vec<Value> = serde_json::from_str(&fs::read_to_string(file).unwrap()).unwrap();
    let distinct = |field: &str| {
        let values: HashSet<_> = list.iter().map(|entry| entry[field].as_str()).collect();
        assert!(!values.contains(&None), "{field}");
        values.len()
    };
    assert_eq!([list.len(), distinct("name"), distinct("expect")], [200; 3]);

    let Bench { kit, db, .. } = &Bench::real();
    let mut found = 0;
    for entry in &list {
        let key = entry["expect"].as_str().unwrap();
        if !kit.exists(key) {
            continue;
        }
        found += 1;
        let queries = entry["queries"].as_array().unwrap();
        for text in queries.iter().chain([&entry["name"]]) {
            let text = text.as_str().unwrap();
            let first = kit.search(db, text, None, 3).unwrap();
            let is_found = first
                .iter()
                .any(|hit| hit.key == AssetKey::Kit(key.to_owned()));
            assert!(is_found, "{text} does not give {key}: {first:?}");
        }
    }
    assert!(found >= 190, "{found} of 200");
}

#[test]
fn table_of_searches() {
    let bench = Bench::real();
    let table: Vec<_> = include_str!("searches.txt")
        .lines()
        .filter(|line| !line.starts_with('#'))
        .map(|line| line.split_once(" | ").unwrap())
        .collect();
    assert!(table.len() >= 60);

    let wrong: Vec<String> = table
        .into_iter()
        .filter_map(|(text, expected)| {
            let names = bench.names(text, None);
            (names.first().map(String::as_str) != Some(expected))
                .then(|| format!("{text}: {names:?}, not {expected}"))
        })
        .collect();

    assert!(wrong.is_empty(), "{wrong:#?}");
}

#[test]
fn generic_first() {
    let bench = Bench::real();
    let project = bench.project();
    for (text, key) in [
        ("database", "database"),
        ("queue", "queue"),
        ("user", "user"),
        ("load balancer", "load-balancer"),
    ] {
        let hits = bench.kit.search(&bench.db, text, Some(project), 5).unwrap();
        assert_eq!(hits[0].key, AssetKey::Kit(key.to_owned()), "{hits:?}");
        assert_eq!(hits[0].pack.as_deref(), Some("generic"));
    }
}

#[test]
fn jetstream_is_found_by_its_own_name() {
    let bench = Bench::real();

    assert_eq!(bench.names("jetstream", None)[0], "NATS JetStream");
    assert_eq!(bench.names("nats", None)[0], "NATS");
}

#[test]
fn an_interface_icon_is_found_by_its_tags_after_the_names() {
    let bench = Bench::new(&[
        (
            "interface",
            vec![icon("lucide:cylinder", "Cylinder", &["storage"])],
        ),
        ("tech", vec![icon("bucket", "Object storage", &[])]),
    ]);

    assert_eq!(bench.names("storage", None), ["Object storage", "Cylinder"]);
    // a tag is not a name: an agent that writes it did not ask for this icon
    assert_eq!(bench.kit.named(&["storage".to_owned()]), [None]);
}

#[test]
fn a_typing_error_is_in_the_first_three() {
    let names = Bench::real().names("postgrse", None);

    assert!(names.iter().take(3).any(|name| name == "PostgreSQL"));
}

#[test]
fn an_answer_has_the_four_fields() {
    let bench = Bench::real();
    let project = bench.project();
    let key = bench.import(project, "Zebra", "");

    let find = |text| bench.kit.search(&bench.db, text, Some(project), 1).unwrap();

    assert_eq!(
        serde_json::to_value(find("pg")).unwrap(),
        json!([{ "key": "postgresql", "name": "PostgreSQL", "category": "database", "pack": "tech" }])
    );
    assert_eq!(
        serde_json::to_value(find("zebra")).unwrap(),
        json!([{ "key": key, "name": "Zebra", "category": null, "pack": null }])
    );
}

#[test]
fn the_better_match_is_first() {
    let bench = Bench::new(&[(
        "tech",
        vec![
            icon("typo", "Strem", &[]),
            icon("words", "Pipe", &["my stream"]),
            icon("word", "Big streams", &[]),
            icon("alias", "Pump", &["streamer"]),
            icon("name", "Streamlit", &[]),
            icon("exact", "Topic", &["stream"]),
        ],
    )]);

    // six kinds of match, but typing errors only count when there are few results
    assert_eq!(
        bench.names("stream", None),
        ["Topic", "Streamlit", "Pump", "Big streams", "Pipe"]
    );
    assert_eq!(bench.names("strem", None), ["Strem", "Topic"]);
}

#[test]
fn equal_matches_are_alphabetical() {
    let bench = Bench::new(&[(
        "tech",
        vec![
            icon("b", "Data B", &[]),
            icon("c", "data c", &[]),
            icon("a", "Data A", &[]),
        ],
    )]);

    assert_eq!(bench.names("data", None), ["Data A", "Data B", "data c"]);
}

#[test]
fn typing_errors_need_four_letters_and_two_need_eight() {
    let bench = Bench::real();

    assert_eq!(bench.names("gut", None), [""; 0]);
    assert_eq!(bench.names("rdsi", None), [""; 0]);
    assert_eq!(bench.names("grafnaa", None), ["Grafana"]);
    assert_eq!(bench.names("garfnaa", None), [""; 0]);
    assert_eq!(bench.names("garfnaaa", None), [""; 0]);
    assert_eq!(bench.names("prmoethues", None), ["Prometheus"]);
}

#[test]
fn special_characters_are_safe() {
    let bench = Bench::real();

    for text in [
        "\"", "*", "-", "++", "(", "^", ":", "\0", "\"\"", "%", "'", "\u{301}",
    ] {
        assert_eq!(bench.names(text, None), [""; 0], "{text:?}");
    }
    for text in [
        "redis\"",
        "\"redis",
        "redis*",
        "-redis",
        "name:redis",
        "NEAR(redis)",
        "redis OR",
        "redis AND NOT",
        "redis\0",
        "{redis}",
        "^redis",
        "a\"b*c-d",
    ] {
        let hits = bench.kit.search(&bench.db, text, None, 50);
        assert!(hits.is_ok(), "{text:?}: {hits:?}");
    }
    assert_eq!(bench.names("\"redis\"*", None), ["Redis"]);
    assert_eq!(bench.names(&"redis ".repeat(1000), None), [""; 0]);
}

#[test]
fn one_letter_finds_the_names_that_start_with_it() {
    let bench = Bench::real();

    let names = bench.names("G", None);

    assert!(names.contains(&"Grafana".to_owned()));
    assert!(
        names
            .iter()
            .all(|name| name.to_lowercase().starts_with('g'))
    );
}

#[test]
fn an_old_key_still_works() {
    let mut valkey = icon("valkey", "Valkey", &[]);
    valkey["renamed_from"] = json!(["redis-fork"]);
    let bench = Bench::new(&[("tech", vec![icon("other", "Other", &[]), valkey])]);
    let project = bench.project();

    assert_eq!(bench.names("redis-fork", None), ["Valkey"]);
    bench.draw(project, &["redis-fork", "valkey"]).unwrap();
    assert_eq!(bench.names("", Some(project)), ["Valkey"]);

    let asked = AssetKey::from("redis-fork".to_owned());
    let data = bench
        .kit
        .assets(&bench.db, std::slice::from_ref(&asked))
        .unwrap();
    assert_eq!(data[0].key, asked);
    assert_eq!(data[0].light, picture::data_uri("image/svg+xml", b"valkey"));
}

#[test]
fn project_first_when_equal() {
    let bench = Bench::real();
    let (project, other) = (bench.project(), bench.project());
    let key = bench.import(project, "Redis", "");
    let first = |project| {
        let hits = bench.kit.search(&bench.db, "redis", project, 1).unwrap();
        hits[0].key.clone()
    };

    assert_eq!(first(Some(project)), key);
    for project in [None, Some(other)] {
        assert_eq!(first(project), AssetKey::Kit("redis".to_owned()));
    }
}

#[test]
fn a_project_icon_is_before_an_equal_match_with_an_earlier_name() {
    let bench = Bench::real();
    let project = bench.project();
    bench.import(project, "Regis", "");

    let names = bench.names("re", Some(project));

    assert_eq!(names[..3], ["Regis", "React", "Redis"]);
}

#[test]
fn spaces_do_not_count_from_any_word_of_the_name() {
    let name = "Amazon Simple Storage Service";
    let bench = Bench::new(&[("aws", vec![icon("aws:amazon-s3", name, &[])])]);

    for text in [
        "simple storage",
        "simplestorage",
        "simple-sto",
        "storage serv",
        "service",
    ] {
        assert_eq!(bench.names(text, None), [name], "{text}");
    }
}

#[test]
fn a_project_icon_is_found_in_every_way() {
    let bench = Bench::new(&[("tech", vec![icon("redis", "Redis", &["cache"])])]);
    let project = bench.project();
    bench.import(project, "Billing Zebra", "ledger\nmoney box");

    for text in [
        "billing zebra",
        "bill",
        "ledger",
        "money b",
        "zeb",
        "ledger zebra",
        "box",
        "zebra box",
        "billnig zebra",
    ] {
        assert_eq!(
            bench.names(text, Some(project)),
            ["Billing Zebra"],
            "{text}"
        );
    }

    bench.sql("DELETE FROM assets");
    assert_eq!(bench.names("ledger", Some(project)), [""; 0]);
}

#[test]
fn used_icons_come_first_among_equal_matches() {
    let bench = Bench::real();
    let (project, other) = (bench.project(), bench.project());
    assert_eq!(
        bench.names("re", Some(project))[..5],
        ["React", "Redis", "Remix", "Render", "Resend"]
    );

    bench.draw(project, &["resend"]).unwrap();
    bench.draw(other, &["redis"]).unwrap();

    assert_eq!(
        bench.names("re", Some(project))[..5],
        ["Resend", "Redis", "React", "Remix", "Render"]
    );
    assert_eq!(
        bench.names("re", Some(other))[..5],
        ["Redis", "Resend", "React", "Remix", "Render"]
    );
    // a better match stays before a used one
    bench.draw(project, &["github"]).unwrap();
    assert_eq!(bench.names("git", Some(project))[..2], ["Git", "GitHub"]);
}

#[test]
fn only_the_last_twenty_icons_are_recent_and_an_answer_has_at_most_a_hundred() {
    let entries = (100..250).map(|n| icon(&format!("k{n}"), &format!("Kit {n}"), &[]));
    let bench = Bench::new(&[("tech", entries.collect())]);
    let used: Vec<String> = (200..221).map(|n| format!("k{n}")).collect();
    let used: Vec<&str> = used.iter().map(String::as_str).collect();
    bench.draw(bench.project(), &used).unwrap();

    let hits = bench.kit.search(&bench.db, "kit", None, 1000).unwrap();

    assert_eq!(hits.len(), 100);
    assert_eq!(
        hits[0].name, "Kit 201",
        "the first of the 21 is not recent any more"
    );
    assert_eq!((&*hits[19].name, &*hits[20].name), ("Kit 220", "Kit 100"));
}

#[test]
fn an_empty_text_gives_the_last_icons_used() {
    let bench = Bench::real();
    let (project, other) = (bench.project(), bench.project());
    assert_eq!(bench.names("", Some(project)), [""; 0]);
    let logo = bench.import(other, "Logo", "");

    bench.draw(project, &["redis", "go", "redis"]).unwrap();
    bench.draw(other, &["kafka", &String::from(logo)]).unwrap();

    assert_eq!(bench.names(" ", Some(project)), ["Kafka", "Redis", "Go"]);
    assert_eq!(
        bench.names("", Some(other)),
        ["Logo", "Kafka", "Redis", "Go"]
    );
    let hits = bench.kit.search(&bench.db, "", None, 2).unwrap();
    assert_eq!(hits.len(), 2);
    projects::delete(&bench.db, other).unwrap();
    assert_eq!(bench.names("", None), ["Redis", "Go"]);
}

#[test]
fn pictures_are_read_by_key() {
    let mut redis = icon("redis", "Redis", &[]);
    redis["dark"] = json!("night");
    let bench = Bench::new(&[("tech", vec![redis])]);
    let logo = bench.import(bench.project(), "Logo", "");
    let keys = [
        logo.clone(),
        AssetKey::Kit("nothing".to_owned()),
        AssetKey::Project(ItemId::new()),
        AssetKey::Kit("redis".to_owned()),
        logo.clone(),
    ];

    let data = bench.kit.assets(&bench.db, &keys).unwrap();

    assert_eq!(
        serde_json::to_value(data).unwrap(),
        json!([
            { "key": logo, "light": "data:image/png;base64,Zm9v", "dark": null, "background": "none" },
            { "key": "redis", "light": "data:image/svg+xml;base64,cmVkaXM=",
              "dark": "data:image/svg+xml;base64,bmlnaHQ=", "background": "light" },
        ])
    );
}

#[test]
fn a_batch_takes_the_icons_of_the_kit_and_suggests_the_closest() {
    let bench = Bench::real();
    let project = bench.project();

    bench.draw(project, &["postgresql"]).unwrap();
    let error = bench.draw(project, &["postgress"]).unwrap_err();

    let ApplyError::Refused(problems) = error else {
        panic!("{error:?}");
    };
    assert_eq!(problems[0].suggestions, ["postgresql"]);
    let diagram = projects::open(&bench.db, project).unwrap().diagram_id;
    let view = read_diagram(&bench.db, diagram).unwrap().unwrap();
    assert_eq!(view.diagram.components.len(), 1);
}

#[test]
fn a_file_that_is_not_a_kit_is_an_error() {
    let folder = tempfile::tempdir().unwrap();
    let file = folder.path().join("kit.db");

    assert!(matches!(Kit::open(&file), Err(KitError::Unreadable(_))));
    assert!(!file.exists(), "it is never created");
    fs::write(&file, "not a database, but long enough to be read as one").unwrap();
    assert!(matches!(Kit::open(&file), Err(KitError::Unreadable(_))));
}

#[test]
fn five_thousand_in_30_ms() {
    let entries = (0..5000)
        .map(|n| {
            let name = format!("Amazon Simple Service {n}");
            icon(
                &format!("aws:amazon-{n}"),
                &name,
                &["cloud", &format!("ass{n}")],
            )
        })
        .collect();
    let bench = Bench::new(&[("aws", entries)]);
    let project = bench.project();
    bench
        .draw(project, &["aws:amazon-7", "aws:amazon-8"])
        .unwrap();

    // the promise is for the app people install: without optimisation the same search is about 5 times slower
    let most = Duration::from_millis(if cfg!(debug_assertions) { 90 } else { 30 });
    // every icon, one icon, all the words, and typing errors compared with every name
    for text in [
        "amazon",
        "ass4999",
        "service cloud",
        "amazno simple servcie 42",
        "nothing at all",
    ] {
        let time = || {
            let start = Instant::now();
            bench
                .kit
                .search(&bench.db, text, Some(project), 20)
                .unwrap();
            start.elapsed()
        };
        // the fastest of a few: another program can slow one down
        let fastest = (0..5).map(|_| time()).min().unwrap();
        println!("{text}: {fastest:?}");
        assert!(fastest <= most, "{text}: {fastest:?}");
    }
}

#[test]
fn a_name_finds_its_icon_only_when_it_is_exact() {
    let bench = Bench::real();
    let names = [
        "PostgreSQL",
        "postgres",
        "K8S",
        "Postgre",
        "Orders",
        "C",
        "",
    ];
    let found = bench.kit.named(&names.map(str::to_owned));
    let keys: Vec<_> = found
        .into_iter()
        .map(|key| key.map(String::from).unwrap_or_default())
        .collect();
    assert_eq!(
        keys,
        ["postgresql", "postgresql", "kubernetes", "", "", "", ""]
    );
}

#[test]
fn an_agent_sees_each_illustration_by_its_name() {
    let bench = Bench::real();
    let KitList { icons, .. } = bench.kit.list(&bench.db, None).unwrap();
    let mut drawn = icons;
    drawn.retain(|icon| icon.pack.as_deref() == Some(ILLUSTRATIONS));
    assert_eq!(drawn.len(), 30);

    // an agent is given 3 icons for a text
    let hidden: Vec<_> = drawn
        .iter()
        .filter(|icon| {
            let hits = bench.kit.search(&bench.db, &icon.name, None, 3).unwrap();
            hits.iter().all(|hit| hit.key != icon.key)
        })
        .map(|icon| &icon.name)
        .collect();
    assert!(hidden.is_empty(), "{hidden:?}");
}

#[test]
fn an_illustration_is_found_after_its_equals_and_never_given_to_a_name() {
    let bench = Bench::new(&[
        (
            "illustrations",
            vec![
                icon("illustration:phone", "Phone", &[]),
                icon("illustration:doctor", "Doctor", &[]),
            ],
        ),
        ("interface", vec![icon("lucide:phone", "Phone", &[])]),
        ("tech", vec![icon("phone", "Phone", &[])]),
    ]);

    let hits = bench.kit.search(&bench.db, "phone", None, 5).unwrap();
    let packs: Vec<_> = hits.iter().filter_map(|hit| hit.pack.as_deref()).collect();
    assert_eq!(packs, ["tech", "interface", "illustrations"]);
    assert_eq!(bench.names("doctor", None), ["Doctor"]);
    assert_eq!(bench.kit.named(&["doctor".to_owned()]), [None]);
}

#[test]
fn the_list_has_every_icon_and_only_those_of_the_project() {
    let bench = Bench::new(&[
        ("generic", vec![icon("user", "User", &[])]),
        (
            "tech",
            vec![icon("redis", "Redis", &[]), icon("go", "Go", &[])],
        ),
    ]);
    let project = bench.project();
    let own = bench.import(project, "Our logo", "");
    bench.import(bench.project(), "Theirs", "");

    let KitList { packs, icons } = bench.kit.list(&bench.db, Some(project)).unwrap();

    let packs: Vec<_> = packs
        .iter()
        .map(|pack| (&*pack.id, &*pack.name, pack.has_trademarks))
        .collect();
    assert_eq!(
        packs,
        [
            ("tech", "TECH", true),
            ("generic", "GENERIC", false),
            ("clouds", "Clouds", true)
        ]
    );
    let names: Vec<_> = icons.iter().map(|icon| &*icon.name).collect();
    assert_eq!(names, ["User", "Redis", "Go", "Our logo"]);
    assert_eq!(icons[1].licence.as_deref(), Some("MIT"));
    assert_eq!((&icons[3].key, &icons[3].pack), (&own, &None));
    assert_eq!(bench.kit.list(&bench.db, None).unwrap().icons.len(), 3);
}

#[test]
fn only_a_logo_is_a_technology() {
    let bench = Bench::real();
    let technology = |key: &str| bench.kit.technology(&AssetKey::Kit(key.to_owned()));
    assert_eq!(technology("postgresql").as_deref(), Some("PostgreSQL"));
    for generic in ["user", "no such icon"] {
        assert_eq!(technology(generic), None);
    }
    let added = bench.import(bench.project(), "Our logo", "");
    assert_eq!(bench.kit.technology(&added), None);
}
