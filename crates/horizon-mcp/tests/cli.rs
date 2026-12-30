use std::process::Command;

fn program() -> Command {
    Command::new(env!("CARGO_BIN_EXE_horizon-mcp"))
}

#[test]
fn version_is_printed() {
    let output = program().arg("--version").output().unwrap();

    assert!(output.status.success());
    let text = String::from_utf8(output.stdout).unwrap();
    assert_eq!(
        text.trim(),
        concat!("horizon-mcp ", env!("CARGO_PKG_VERSION"))
    );
}

#[test]
fn an_unknown_argument_fails() {
    assert_eq!(program().arg("--nope").status().unwrap().code(), Some(2));
}
