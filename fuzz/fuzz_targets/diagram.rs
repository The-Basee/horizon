//! `diagram.json`: what is accepted is written, then read as the same diagram.
#![no_main]

use horizon_core::model::{read_file, write_file};
use libfuzzer_sys::fuzz_target;

fuzz_target!(|text: &str| {
    if let Ok(diagram) = read_file(text) {
        let written = write_file(&diagram);
        let again = read_file(&written).expect("our own file is refused");
        assert_eq!(write_file(&again), written);
    }
});
