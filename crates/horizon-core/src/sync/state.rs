//! What to do with a file, from what is known of its two sides. Dates are never used: git changes them.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum Action {
    Nothing,
    /// The file was removed outside. It comes back with the next change made here.
    Missing,
    Write,
    Load,
    /// Both sides are the same: only the hash is saved.
    Remember,
    Ask,
}

/// `mine` is the hash of the text in the database, `file` of the one in the folder, `synced` of the last text that
/// was the same on both sides.
pub(super) fn action(mine: Option<&str>, file: Option<&str>, synced: Option<&str>) -> Action {
    match (mine, file) {
        (None, None) => Action::Nothing,
        (None, Some(_)) => Action::Load,
        (Some(mine), None) if synced == Some(mine) => Action::Missing,
        (Some(_), None) => Action::Write,
        (Some(mine), Some(file)) if mine == file => {
            if synced == Some(mine) {
                Action::Nothing
            } else {
                Action::Remember
            }
        }
        (Some(mine), Some(_)) if synced == Some(mine) => Action::Load,
        (Some(_), Some(file)) if synced == Some(file) => Action::Write,
        _ => Action::Ask,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn state_table() {
        let (a, b, c) = (Some("a"), Some("b"), Some("c"));
        for (mine, file, synced, expected) in [
            (a, a, a, Action::Nothing),
            (b, a, a, Action::Write),
            (a, b, a, Action::Load),
            (b, b, a, Action::Remember),
            (b, c, a, Action::Ask),
            // the first time
            (None, None, None, Action::Nothing),
            (a, None, None, Action::Write),
            (None, a, None, Action::Load),
            (a, a, None, Action::Remember),
            (a, b, None, Action::Ask),
            // removed outside
            (a, None, a, Action::Missing),
            (b, None, a, Action::Write),
        ] {
            assert_eq!(
                action(mine, file, synced),
                expected,
                "{mine:?} {file:?} {synced:?}"
            );
        }
    }
}
