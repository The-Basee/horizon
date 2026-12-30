//! `pnpm generate:bindings`: writes `src/ipc/bindings.ts` from the registered commands.

use std::path::Path;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let target = Path::new(env!("CARGO_MANIFEST_DIR")).join("../src/ipc/bindings.ts");
    horizon_lib::export_bindings(&target)?;
    Ok(())
}
