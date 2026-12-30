// Creates crates/horizon-<name>. Run: node scripts/new-crate.mjs <lib|bin> <kebab-name>
// Rules: guides/desktop/architecture.md
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const [kind, name] = process.argv.slice(2)
if (!['lib', 'bin'].includes(kind) || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name ?? '')) {
  console.error('Usage: node scripts/new-crate.mjs <lib|bin> <kebab-case-name>')
  process.exit(1)
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const crate = `horizon-${name}`
const dir = join(root, 'crates', crate)
if (existsSync(dir)) {
  console.error(`crates/${crate} already exists`)
  process.exit(1)
}

const manifest = `[package]
name = "${crate}"
version.workspace = true
edition.workspace = true
rust-version.workspace = true
publish.workspace = true

[dependencies]

[lints]
workspace = true
`
const library = {
  'src/lib.rs': `//! TODO: say in one line what this crate is for.

/// TODO: replace with the first real function.
#[must_use]
pub fn name() -> &'static str {
    env!("CARGO_PKG_NAME")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn has_a_name() {
        assert_eq!(name(), "${crate}");
    }
}
`,
}
const program = {
  'src/main.rs': `//! TODO: say in one line what this program is for.

use std::process::ExitCode;

fn main() -> ExitCode {
    if std::env::args().nth(1).as_deref() == Some("--version") {
        println!("{} {}", env!("CARGO_PKG_NAME"), env!("CARGO_PKG_VERSION"));
        return ExitCode::SUCCESS;
    }
    eprintln!("Usage: {} --version", env!("CARGO_PKG_NAME"));
    ExitCode::from(2)
}
`,
  'tests/cli.rs': `use std::process::Command;

fn program() -> Command {
    Command::new(env!("CARGO_BIN_EXE_${crate}"))
}

#[test]
fn version_is_printed() {
    let output = program().arg("--version").output().unwrap();

    assert!(output.status.success());
    let text = String::from_utf8(output.stdout).unwrap();
    assert_eq!(text.trim(), concat!("${crate} ", env!("CARGO_PKG_VERSION")));
}

#[test]
fn an_unknown_argument_fails() {
    assert_eq!(program().arg("--nope").status().unwrap().code(), Some(2));
}
`,
}
for (const [path, content] of Object.entries({ 'Cargo.toml': manifest, ...(kind === 'lib' ? library : program) })) {
  mkdirSync(dirname(join(dir, path)), { recursive: true })
  writeFileSync(join(dir, path), content)
}
if (kind === 'lib') {
  const workspace = join(root, 'Cargo.toml')
  const text = readFileSync(workspace, 'utf8')
  writeFileSync(workspace, text.replace('# local crates\n', `# local crates\n${crate} = { path = "crates/${crate}" }\n`))
}
console.log(`Created crates/${crate}.${kind === 'lib' ? ` Use it with \`${crate}.workspace = true\`.` : ''}`)
