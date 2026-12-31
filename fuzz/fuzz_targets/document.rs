//! `arch.md`: the sections, and the address of a link.
#![no_main]

use horizon_core::document::{may_open, replace_section, sections};
use libfuzzer_sys::fuzz_target;

fuzz_target!(|text: &str| {
    for section in sections(text) {
        assert!(text.get(section.range.clone()).is_some());
        let _ = replace_section(text, &section.title, "new");
    }
    let _ = may_open(text);
});
