//! The bridge between an AI client and the app. It passes messages and never opens the database.
//! stdout belongs to the protocol: anything else goes to stderr.

mod prompts;
mod tools;

use std::error::Error;
use std::process::ExitCode;

use horizon_mcp::address::Address;
use horizon_mcp::client::{Client, start_the_app};
use rmcp::ServiceExt;
use tools::Tools;

fn main() -> ExitCode {
    match std::env::args().nth(1).as_deref() {
        None => match serve() {
            Ok(()) => ExitCode::SUCCESS,
            Err(error) => {
                eprintln!("{error}");
                ExitCode::FAILURE
            }
        },
        Some("--version") => {
            println!("{} {}", env!("CARGO_PKG_NAME"), env!("CARGO_PKG_VERSION"));
            ExitCode::SUCCESS
        }
        Some(_) => {
            eprintln!(
                "Usage: {} [--version]\nAn AI client starts this program.",
                env!("CARGO_PKG_NAME")
            );
            ExitCode::from(2)
        }
    }
}

#[tokio::main]
async fn serve() -> Result<(), Box<dyn Error>> {
    let tools = Tools::new(Client::new(Address::of_this_person()?, start_the_app));
    let service = tools.serve(rmcp::transport::stdio()).await?;
    service.waiting().await?;
    Ok(())
}
