# Rust

The version is pinned in `rust-toolchain.toml`. `clippy` runs with warnings as errors, `rustfmt` decides the format.

```rust
#[derive(Debug, thiserror::Error)]
pub enum RenameError {
    #[error("a name cannot be empty")]
    Empty,
    #[error("no project {0}")]
    NotFound(ProjectId),
    #[error(transparent)]
    Database(#[from] DbError),
}

pub fn rename(store: &mut Store, id: ProjectId, name: &str) -> Result<Project, RenameError> {
    let name = name.trim();
    if name.is_empty() {
        return Err(RenameError::Empty);
    }
    let mut project = store.project(id)?.ok_or(RenameError::NotFound(id))?;
    project.name = name.to_owned();
    store.save(&project)?;
    Ok(project)
}
```

| Instead of | Write |
| --- | --- |
| `unwrap()` (**checked**) | `?` with a typed error |
| `expect("...")` | allowed only when a bug is the one cause, and the text says why it cannot happen |
| `Result<T, String>` | an enum with `thiserror` |
| `anyhow` in a library | the crate's own error |
| `clone()` to please the compiler | borrow; clone at the last moment if ownership is really needed |
| `&String`, `&Vec<T>` | `&str`, `&[T]` |
| `bool` arguments | an enum with two named values |
| `String` or `i64` for an id | a new type: `struct ProjectId(...)` |
| `#[allow(...)]` | fix it, or `#[expect(..., reason = "...")]` with the owner's agreement |

- No `unsafe` (**checked**).
- Make wrong states impossible to write: an enum with data rather than a struct with optional fields.
- A `match` on our own enum lists every case, without `_`, so that a new case is a compile error.
- Public items have a `///` comment that says what they do and when they fail.
- Time, randomness and the disk are passed in, so that a rule gives the same answer each time in a test.
- Threads and async only where the wait is real. Never hold a lock across an `.await` or a call into unknown code.

Related: [testing](testing.md), [database](database.md). Skills `rust-best-practices`, `rust-async-patterns`.
