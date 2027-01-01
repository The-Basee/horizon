//! A diagram in the tables, and back.

use rusqlite::{Connection as Sqlite, OptionalExtension, Row, named_params, types::Type};
use serde::{Serialize, de::DeserializeOwned};
use serde_json::Value;

use super::DbError;
use crate::model::{Component, Connection, Diagram, Group, ItemId, Point};
use crate::ops::Patch;

/// The diagram and its revision. The lists are sorted by id, like in `diagram.json`.
/// `None` when it does not exist, or when its project is in the trash.
pub(crate) fn load(db: &Sqlite, id: ItemId) -> Result<Option<(Diagram, u32)>, DbError> {
    let key = id.to_string();
    let header = db
        .prepare_cached(
            "SELECT title, subtitle, direction, show_legend, revision
             FROM diagrams d JOIN projects p ON p.id = d.project_id
             WHERE d.id = ?1 AND p.deleted_at IS NULL",
        )?
        .query_row([&key], |row| {
            let diagram = Diagram {
                title: row.get("title")?,
                subtitle: row.get("subtitle")?,
                direction: word(row, "direction")?,
                show_legend: row.get("show_legend")?,
                ..Diagram::default()
            };
            Ok((diagram, row.get("revision")?))
        })
        .optional()?;
    let Some((mut diagram, revision)) = header else {
        return Ok(None);
    };
    diagram.groups = db
        .prepare_cached(
            "SELECT id, parent_id, name, asset_id, color, border, direction
             FROM groups WHERE diagram_id = ?1 ORDER BY id",
        )?
        .query_map([&key], |row| {
            Ok(Group {
                id: word(row, "id")?,
                name: row.get("name")?,
                parent_id: word(row, "parent_id")?,
                asset: word(row, "asset_id")?,
                color: word(row, "color")?,
                border: word(row, "border")?,
                direction: word(row, "direction")?,
            })
        })?
        .collect::<Result<_, _>>()?;
    diagram.components = db
        .prepare_cached(
            "SELECT id, group_id, name, subtitle, asset_id, form, size, note, pinned_x, pinned_y
             FROM components WHERE diagram_id = ?1 ORDER BY id",
        )?
        .query_map([&key], |row| {
            let (x, y): (Option<i32>, Option<i32>) = (row.get("pinned_x")?, row.get("pinned_y")?);
            Ok(Component {
                id: word(row, "id")?,
                name: row.get("name")?,
                subtitle: row.get("subtitle")?,
                asset: word(row, "asset_id")?,
                group_id: word(row, "group_id")?,
                form: word(row, "form")?,
                size: row.get("size")?,
                note: row.get("note")?,
                pin: x.zip(y).map(|(x, y)| Point { x, y }),
            })
        })?
        .collect::<Result<_, _>>()?;
    diagram.connections = db
        .prepare_cached(
            "SELECT id, source_id, target_id, kind, label FROM connections WHERE diagram_id = ?1 ORDER BY id",
        )?
        .query_map([&key], |row| {
            Ok(Connection {
                id: word(row, "id")?,
                source: word(row, "source_id")?,
                target: word(row, "target_id")?,
                kind: word(row, "kind")?,
                label: row.get("label")?,
            })
        })?
        .collect::<Result<_, _>>()?;
    Ok(Some((diagram, revision)))
}

/// Writes the differences and the new revision, inside the transaction of the caller.
pub(crate) fn save(db: &Sqlite, id: ItemId, patch: &Patch, revision: u32) -> Result<(), DbError> {
    let diagram = id.to_string();
    // a group can be written before the group that holds it: the links are checked at the end
    db.execute_batch("PRAGMA defer_foreign_keys = ON")?;
    for id in &patch.removed {
        let id = id.to_string();
        db.prepare_cached("DELETE FROM connections WHERE id = ?1")?
            .execute([&id])?;
        db.prepare_cached("DELETE FROM items WHERE id = ?1")?
            .execute([&id])?;
    }
    for group in &patch.groups {
        add_item(db, &diagram, group.id, "group")?;
        db.prepare_cached(
            "INSERT INTO groups (id, diagram_id, parent_id, name, asset_id, color, border, direction)
             VALUES (:id, :diagram, :parent, :name, :asset, :color, :border, :direction)
             ON CONFLICT (id) DO UPDATE SET parent_id = :parent, name = :name, asset_id = :asset,
               color = :color, border = :border, direction = :direction",
        )?
        .execute(named_params! {
            ":id": group.id.to_string(),
            ":diagram": diagram,
            ":parent": text(&group.parent_id),
            ":name": group.name,
            ":asset": text(&group.asset),
            ":color": text(&group.color),
            ":border": text(&group.border),
            ":direction": text(&group.direction),
        })?;
    }
    for component in &patch.components {
        add_item(db, &diagram, component.id, "component")?;
        db.prepare_cached(
            "INSERT INTO components
               (id, diagram_id, group_id, name, subtitle, asset_id, form, size, note, pinned_x, pinned_y)
             VALUES (:id, :diagram, :group, :name, :subtitle, :asset, :form, :size, :note, :x, :y)
             ON CONFLICT (id) DO UPDATE SET group_id = :group, name = :name, subtitle = :subtitle,
               asset_id = :asset, form = :form, size = :size, note = :note, pinned_x = :x, pinned_y = :y",
        )?
        .execute(named_params! {
            ":id": component.id.to_string(),
            ":diagram": diagram,
            ":group": text(&component.group_id),
            ":name": component.name,
            ":subtitle": component.subtitle,
            ":asset": text(&component.asset),
            ":form": text(&component.form),
            ":size": component.size,
            ":note": component.note,
            ":x": component.pin.map(|pin| pin.x),
            ":y": component.pin.map(|pin| pin.y),
        })?;
    }
    for connection in &patch.connections {
        db.prepare_cached(
            "INSERT INTO connections (id, diagram_id, source_id, target_id, kind, label)
             VALUES (:id, :diagram, :source, :target, :kind, :label)
             ON CONFLICT (id) DO UPDATE SET source_id = :source, target_id = :target, kind = :kind,
               label = :label",
        )?
        .execute(named_params! {
            ":id": connection.id.to_string(),
            ":diagram": diagram,
            ":source": connection.source.to_string(),
            ":target": connection.target.to_string(),
            ":kind": text(&connection.kind),
            ":label": connection.label,
        })?;
    }
    if let Some(header) = &patch.header {
        db.prepare_cached(
            "UPDATE diagrams SET title = :title, subtitle = :subtitle, direction = :direction,
               show_legend = :show_legend WHERE id = :id",
        )?
        .execute(named_params! {
            ":id": diagram,
            ":title": header.title,
            ":subtitle": header.subtitle,
            ":direction": text(&header.direction),
            ":show_legend": header.show_legend,
        })?;
    }
    db.prepare_cached("UPDATE diagrams SET revision = ?2 WHERE id = ?1")?
        .execute((&diagram, revision))?;
    Ok(())
}

fn add_item(db: &Sqlite, diagram: &str, id: ItemId, kind: &str) -> Result<(), DbError> {
    db.prepare_cached("INSERT OR IGNORE INTO items (id, diagram_id, type) VALUES (?1, ?2, ?3)")?
        .execute((id.to_string(), diagram, kind))?;
    Ok(())
}

/// The word that JSON uses for this value: the tables and the file have the same ones.
pub(crate) fn text<T: Serialize>(value: &T) -> Option<String> {
    match serde_json::to_value(value) {
        Ok(Value::String(word)) => Some(word),
        _ => None,
    }
}

pub(crate) fn word<T: DeserializeOwned>(row: &Row, column: &str) -> rusqlite::Result<T> {
    let value: Option<String> = row.get(column)?;
    serde_json::from_value(value.map_or(Value::Null, Value::String)).map_err(|error| {
        let index = row.as_ref().column_index(column).unwrap_or_default();
        rusqlite::Error::FromSqlConversionFailure(index, Type::Text, Box::new(error))
    })
}
