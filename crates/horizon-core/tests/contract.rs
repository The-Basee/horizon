//! The examples of `docs/contract.md` are true.

use std::collections::BTreeSet;
use std::path::Path;

use horizon_core::{model, ops};
use serde_json::Value;

#[test]
fn the_examples_of_the_contract_are_valid() {
    let page = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../docs/contract.md");
    let page = std::fs::read_to_string(page).unwrap().replace("\r\n", "\n");
    let examples: Vec<&str> = page
        .split("```json\n")
        .skip(1)
        .map(|rest| rest.split("```").next().unwrap())
        .collect();
    let [file, batch, error] = examples.as_slice() else {
        panic!(
            "the page has a file, a batch and an error, not {} examples",
            examples.len()
        );
    };

    assert_eq!(model::write_file(&model::read_file(file).unwrap()), *file);

    let operations: Vec<ops::Operation> = serde_json::from_str(batch).unwrap();
    ops::check(operations).unwrap();
    let batch: Vec<Value> = serde_json::from_str(batch).unwrap();
    let names: BTreeSet<_> = batch
        .iter()
        .map(|operation| operation["op"].as_str().unwrap())
        .collect();
    assert_eq!(names.len(), 14);

    let expected = ops::OpError {
        index: Some(3),
        code: model::ErrorCode::UnknownIcon,
        message: "the icon \"postgress\" does not exist".to_owned(),
        suggestions: vec!["postgresql".to_owned()],
    };
    assert_eq!(
        serde_json::from_str::<Value>(error).unwrap(),
        serde_json::to_value(expected).unwrap()
    );
}
