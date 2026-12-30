//! The 20 reference architectures of `benchmarks/` are valid, and cover every difficulty of the layout.

use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::path::{Path, PathBuf};

use horizon_core::model::{Diagram, ItemId, Kind, read_file, write_file};
use serde::Deserialize;

/// What the 20 files must contain together, as in `benchmarks/README.md`.
const DIFFICULTIES: [&str; 8] = [
    "arabic",
    "fan-15",
    "group-connection",
    "long-label",
    "loop",
    "nested-3",
    "parallel",
    "self",
];

#[derive(Deserialize)]
struct Entry {
    components: usize,
    connections: usize,
    #[serde(rename = "_covers")]
    covers: BTreeSet<String>,
}

fn folder() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../benchmarks")
}

/// Each file by its name, as text. The index is not a diagram.
fn texts() -> std::io::Result<BTreeMap<String, String>> {
    let mut texts = BTreeMap::new();
    for entry in std::fs::read_dir(folder())? {
        let path = entry?.path();
        let name = path.file_stem().unwrap_or_default().to_string_lossy();
        if path
            .extension()
            .is_some_and(|extension| extension == "json")
            && name != "index"
        {
            let text = std::fs::read_to_string(&path)?.replace("\r\n", "\n");
            texts.insert(name.into_owned(), text);
        }
    }
    Ok(texts)
}

fn diagrams() -> BTreeMap<String, Diagram> {
    let read = |(name, text): (String, String)| match read_file(&text) {
        Ok(diagram) => (name, diagram),
        Err(error) => panic!("{name}: {error}"),
    };
    texts()
        .expect("benchmarks/ can be read")
        .into_iter()
        .map(read)
        .collect()
}

fn index() -> BTreeMap<String, Entry> {
    let text = std::fs::read_to_string(folder().join("index.json")).expect("the index can be read");
    serde_json::from_str(&text).expect("the index has a size and a list for each file")
}

/// The difficulties that are really in a diagram.
fn difficulties(diagram: &Diagram) -> BTreeSet<String> {
    let parents: HashMap<ItemId, Option<ItemId>> = diagram
        .groups
        .iter()
        .map(|group| (group.id, group.parent_id))
        .collect();
    let depth = |id: ItemId| {
        std::iter::successors(Some(id), |id| parents.get(id).copied().flatten()).count()
    };
    let connections = &diagram.connections;
    let ends = |id| {
        connections
            .iter()
            .filter(|connection| connection.source == id || connection.target == id)
            .count()
    };
    let mut pairs = HashSet::new();
    let labels = || {
        connections
            .iter()
            .filter_map(|connection| connection.label.as_deref())
    };
    let is_arabic = |c: char| ('\u{600}'..='\u{6FF}').contains(&c);

    let found = [
        labels().any(|label| label.chars().any(is_arabic)),
        diagram
            .components
            .iter()
            .any(|component| ends(component.id) >= 15),
        connections.iter().any(|connection| {
            parents.contains_key(&connection.source) || parents.contains_key(&connection.target)
        }),
        labels().any(|label| label.chars().count() >= 40),
        has_loop(diagram),
        diagram.groups.iter().any(|group| depth(group.id) >= 3),
        connections.iter().any(|connection| {
            let (a, b) = (connection.source, connection.target);
            !pairs.insert((a.min(b), a.max(b)))
        }),
        connections
            .iter()
            .any(|connection| connection.source == connection.target),
    ];
    std::iter::zip(DIFFICULTIES, found)
        .filter(|(_, found)| *found)
        .map(|(name, _)| name.to_owned())
        .collect()
}

/// True when arrows come back to their start through 3 items or more. Two items that answer each other are `parallel`.
fn has_loop(diagram: &Diagram) -> bool {
    let arrows: Vec<(ItemId, ItemId)> = diagram
        .connections
        .iter()
        .flat_map(|connection| {
            let (from, to) = (connection.source, connection.target);
            match connection.kind {
                Kind::Request | Kind::Async => vec![(from, to)],
                Kind::TwoWay => vec![(from, to), (to, from)],
                Kind::Relation => vec![],
            }
        })
        .filter(|(from, to)| from != to)
        .collect();
    arrows.iter().any(|&(start, second)| {
        // back from the second item to the start, without the direct way
        let mut seen = HashSet::from([second]);
        let mut next = vec![second];
        while let Some(item) = next.pop() {
            for &(from, to) in &arrows {
                if from != item || (from, to) == (second, start) {
                    continue;
                }
                if to == start {
                    return true;
                }
                if seen.insert(to) {
                    next.push(to);
                }
            }
        }
        false
    })
}

/// `read_file` is stricter than `docs/diagram.schema.json`, which is made from the same types.
#[test]
fn all_valid() {
    let texts = texts().unwrap();
    assert_eq!(texts.len(), 20);

    for (name, text) in texts {
        let diagram = read_file(&text).unwrap_or_else(|error| panic!("{name}: {error}"));
        assert!(
            write_file(&diagram) == text,
            "{name} is not written as the app writes it"
        );
    }
}

#[test]
fn sizes_match_index() {
    let (diagrams, index) = (diagrams(), index());
    assert!(diagrams.keys().eq(index.keys()));

    let mut sizes = BTreeMap::new();
    for (name, diagram) in &diagrams {
        let components = diagram.components.len();
        assert_eq!(components, index[name].components, "{name}");
        assert_eq!(diagram.connections.len(), index[name].connections, "{name}");
        assert!(diagram.connections.len() <= 60, "{name}");

        let size = &name[..1];
        let range = match size {
            "s" => 5..=10,
            "m" => 11..=25,
            _ => 26..=40,
        };
        assert!(
            range.contains(&components),
            "{name} has {components} components"
        );
        *sizes.entry(size).or_insert(0) += 1;
    }
    assert_eq!(sizes, BTreeMap::from([("s", 5), ("m", 10), ("l", 5)]));
}

#[test]
fn every_difficulty_covered() {
    let index = index();
    let mut covered = BTreeSet::new();
    let mut wrong = Vec::new();
    for (name, diagram) in diagrams() {
        let found = difficulties(&diagram);
        if found != index[&name].covers {
            wrong.push(format!("{name} has {found:?}"));
        }
        covered.extend(found);
    }
    assert!(
        wrong.is_empty(),
        "the index says something else: {wrong:#?}"
    );
    assert!(covered.iter().eq(DIFFICULTIES.iter()));
}

#[test]
fn no_pins() {
    for (name, diagram) in diagrams() {
        assert!(
            diagram
                .components
                .iter()
                .all(|component| component.pin.is_none()),
            "{name}"
        );
    }
}
