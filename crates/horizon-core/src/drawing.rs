//! What a person draws and writes over a diagram. It is not a part of the diagram: agents and `diagram.json` do not
//! have it, and a new layout never moves it.

use rusqlite::{Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::db::{Db, DbError};
use crate::model::{Color, ItemId, Point};
use crate::ops::touch;
use crate::projects::now;

const MAX_MARKS: usize = 2_000;
const MAX_POINTS: usize = 5_000;
const MAX_TEXT: usize = 2_000;
const MAX_BYTES: usize = 8 * 1024 * 1024;
/// How far from the middle of the canvas.
const FARTHEST: i32 = 1_000_000;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct Mark {
    /// Made by the interface, only to tell the marks of one drawing apart.
    pub id: String,
    pub color: Color,
    pub shape: Shape,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Shape {
    /// The way of the pointer.
    Pencil { points: Vec<Point> },
    /// `bend` is the point that pulls the line between its ends. A straight line does not use it.
    Arrow {
        line: Line,
        start: Point,
        bend: Point,
        end: Point,
        /// False: a line. The first drawings did not have it.
        #[serde(default = "with_head")]
        head: bool,
        /// What each end holds on to. Without it, the end stays at its point.
        #[serde(default)]
        from: Option<Attached>,
        #[serde(default)]
        to: Option<Attached>,
    },
    /// Between two opposite corners, then turned around its middle by `angle` degrees.
    Figure {
        form: Figure,
        start: Point,
        end: Point,
        #[serde(default)]
        angle: i32,
    },
    /// `at` is the top left of the first line.
    Text { at: Point, text: String },
}

/// A place on a figure, a component or a group.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct Attached {
    pub id: String,
    /// In thousandths of its size from its top left, before it is turned.
    pub at: Point,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum Line {
    Straight,
    Elbow,
    Curved,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum Figure {
    Rectangle,
    Diamond,
    Ellipse,
}

fn with_head() -> bool {
    true
}

#[derive(Debug, thiserror::Error)]
pub enum DrawingError {
    #[error("this diagram does not exist, or its project is in the trash")]
    NotFound,
    #[error("{0}")]
    Refused(&'static str),
    #[error(transparent)]
    Db(#[from] DbError),
}

impl From<rusqlite::Error> for DrawingError {
    fn from(error: rusqlite::Error) -> Self {
        Self::Db(error.into())
    }
}

/// Empty when nothing was drawn.
///
/// # Errors
/// When the diagram does not exist, or what is saved cannot be read.
pub fn read(db: &Db, diagram: ItemId) -> Result<Vec<Mark>, DrawingError> {
    db.read(|db| Ok(read_in(db, diagram)))?
}

pub(crate) fn read_in(db: &Connection, diagram: ItemId) -> Result<Vec<Mark>, DrawingError> {
    if !exists(db, diagram)? {
        return Err(DrawingError::NotFound);
    }
    let marks: Option<String> = db
        .prepare_cached("SELECT marks FROM drawings WHERE diagram_id = ?1")?
        .query_row([diagram.to_string()], |row| row.get(0))
        .optional()?;
    // an error and not an empty drawing: the next save would erase what is there
    marks.map_or_else(
        || Ok(Vec::new()),
        |marks| serde_json::from_str(&marks).map_err(|_| DrawingError::Db(DbError::Damaged)),
    )
}

/// Replaces the whole drawing.
///
/// # Errors
/// When the diagram does not exist, or a mark is outside the limits.
pub fn save(db: &Db, diagram: ItemId, marks: &[Mark]) -> Result<(), DrawingError> {
    db.write(|db| write(db, diagram, marks))
}

/// The same, inside the transaction of the caller.
pub(crate) fn write(db: &Connection, diagram: ItemId, marks: &[Mark]) -> Result<(), DrawingError> {
    check(marks)?;
    let json = serde_json::to_string(marks).map_err(|_| DrawingError::Refused("not a drawing"))?;
    if json.len() > MAX_BYTES {
        return Err(DrawingError::Refused("a drawing has at most 8 MB"));
    }
    if !exists(db, diagram)? {
        return Err(DrawingError::NotFound);
    }
    db.prepare_cached(
        "INSERT INTO drawings (diagram_id, marks) VALUES (?1, ?2)
         ON CONFLICT (diagram_id) DO UPDATE SET marks = excluded.marks",
    )?
    .execute((diagram.to_string(), json))?;
    Ok(touch(db, diagram, now())?)
}

fn exists(db: &Connection, diagram: ItemId) -> Result<bool, DbError> {
    Ok(db
        .prepare_cached(
            "SELECT 1 FROM diagrams d JOIN projects p ON p.id = d.project_id
             WHERE d.id = ?1 AND p.deleted_at IS NULL",
        )?
        .exists([diagram.to_string()])?)
}

pub(crate) fn check(marks: &[Mark]) -> Result<(), DrawingError> {
    if marks.len() > MAX_MARKS {
        return Err(DrawingError::Refused("a drawing has at most 2,000 marks"));
    }
    for Mark { id, shape, .. } in marks {
        let points = match shape {
            Shape::Pencil { points } => points.as_slice(),
            Shape::Arrow {
                start, bend, end, ..
            } => &[*start, *bend, *end],
            Shape::Figure { start, end, .. } => &[*start, *end],
            Shape::Text { at, text } => {
                if text.chars().count() > MAX_TEXT {
                    return Err(DrawingError::Refused("a text has at most 2,000 letters"));
                }
                &[*at]
            }
        };
        if id.len() > 36 || points.is_empty() || points.len() > MAX_POINTS {
            return Err(DrawingError::Refused("a line has 1 to 5,000 points"));
        }
        let is_far = |value: i32| !(-FARTHEST..=FARTHEST).contains(&value);
        if points
            .iter()
            .any(|point| is_far(point.x) || is_far(point.y))
        {
            return Err(DrawingError::Refused("this is too far on the canvas"));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::projects;

    fn at(x: i32, y: i32) -> Point {
        Point { x, y }
    }

    fn drawing() -> Vec<Mark> {
        let mark = |id: &str, shape| Mark {
            id: id.to_owned(),
            color: Color::Slate,
            shape,
        };
        vec![
            mark(
                "a",
                Shape::Pencil {
                    points: vec![at(0, 0), at(5, -3)],
                },
            ),
            mark(
                "b",
                Shape::Arrow {
                    line: Line::Elbow,
                    start: at(0, 0),
                    bend: at(50, 20),
                    end: at(100, 40),
                    head: false,
                    from: Some(Attached {
                        id: "d".to_owned(),
                        at: at(500, 0),
                    }),
                    to: None,
                },
            ),
            mark(
                "d",
                Shape::Figure {
                    form: Figure::Ellipse,
                    start: at(0, 0),
                    end: at(60, -60),
                    angle: 30,
                },
            ),
            mark(
                "c",
                Shape::Text {
                    at: at(9, 9),
                    text: "test\nمرحبا".to_owned(),
                },
            ),
        ]
    }

    #[test]
    fn a_drawing_is_kept_copied_and_deleted_with_its_project() {
        let folder = tempfile::tempdir().unwrap();
        let db = Db::open(folder.path()).unwrap();
        let project = projects::create(&db, "Shop", None).unwrap();
        assert_eq!(read(&db, project.diagram_id).unwrap(), []);

        save(&db, project.diagram_id, &drawing()).unwrap();
        assert_eq!(read(&db, project.diagram_id).unwrap(), drawing());

        let copy = projects::duplicate(&db, project.id).unwrap();
        save(&db, project.diagram_id, &[]).unwrap();
        assert_eq!(read(&db, copy.diagram_id).unwrap(), drawing());

        projects::delete(&db, copy.id).unwrap();
        let gone = read(&db, copy.diagram_id);
        assert!(matches!(gone, Err(DrawingError::NotFound)));
    }

    #[test]
    fn an_arrow_of_the_first_drawings_has_its_head() {
        let arrow = r#"{"type":"arrow","line":"straight","start":{"x":0,"y":0},"bend":{"x":1,"y":1},"end":{"x":2,"y":2}}"#;
        let shape: Shape = serde_json::from_str(arrow).unwrap();
        assert!(matches!(shape, Shape::Arrow { head: true, .. }));
    }

    #[test]
    fn what_is_too_large_is_refused_and_changes_nothing() {
        let folder = tempfile::tempdir().unwrap();
        let db = Db::open(folder.path()).unwrap();
        let diagram = projects::create(&db, "Shop", None).unwrap().diagram_id;
        save(&db, diagram, &drawing()).unwrap();

        let text = |at, text: String| Mark {
            id: "t".to_owned(),
            color: Color::Red,
            shape: Shape::Text { at, text },
        };
        let line = |points| Mark {
            id: "p".to_owned(),
            color: Color::Red,
            shape: Shape::Pencil { points },
        };
        for marks in [
            vec![text(at(0, 0), "a".repeat(MAX_TEXT + 1))],
            vec![text(at(FARTHEST + 1, 0), "a".to_owned())],
            vec![line(vec![])],
            vec![line(vec![at(0, 0); MAX_POINTS + 1])],
            vec![line(vec![at(0, 0)]); MAX_MARKS + 1],
        ] {
            let refused = save(&db, diagram, &marks);
            assert!(matches!(refused, Err(DrawingError::Refused(_))));
        }
        assert_eq!(read(&db, diagram).unwrap(), drawing());
    }
}
