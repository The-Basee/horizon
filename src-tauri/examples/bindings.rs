//! `pnpm generate:bindings`: writes `src/ipc/bindings.ts` from the registered commands, and
//! `docs/diagram.schema.json` from the types of the diagram file.

use std::path::Path;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
    horizon_lib::export_bindings(&root.join("src/ipc/bindings.ts"))?;
    std::fs::write(
        root.join("docs/diagram.schema.json"),
        horizon_core::model::file_schema(),
    )?;
    Ok(())
}
