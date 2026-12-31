//! Who is writing in a document now, so that an agent does not change it under their hands.

use std::collections::HashMap;
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use horizon_core::model::ItemId;

/// An agent waits for this long at most. Then its text is saved, and the editor asks which one to keep.
const LONGEST: Duration = Duration::from_secs(30);

/// The projects whose document has letters that are not saved, and since when.
#[derive(Default)]
pub struct Typing(Mutex<HashMap<ItemId, Instant>>);

impl Typing {
    pub fn set(&self, project: ItemId, is_typing: bool) {
        self.set_at(project, is_typing.then(Instant::now));
    }

    fn set_at(&self, project: ItemId, since: Option<Instant>) {
        let mut typing = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        match since {
            Some(since) => typing.insert(project, since),
            None => typing.remove(&project),
        };
    }

    pub fn is_typing(&self, project: ItemId) -> bool {
        let typing = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        typing
            .get(&project)
            .is_some_and(|since| since.elapsed() < LONGEST)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_person_who_types_is_not_interrupted_for_30_seconds() {
        let typing = Typing::default();
        let project = |last: char| {
            ItemId::try_from(format!("01931b9e-7c1a-7000-8000-00000000000{last}")).unwrap()
        };
        assert!(!typing.is_typing(project('1')));

        typing.set(project('1'), true);
        assert!(typing.is_typing(project('1')));
        assert!(!typing.is_typing(project('2')));
        typing.set(project('1'), false);
        assert!(!typing.is_typing(project('1')));

        typing.set_at(project('1'), Instant::now().checked_sub(LONGEST));
        assert!(!typing.is_typing(project('1')));
    }
}
