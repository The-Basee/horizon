//! The two ways to work with Horizon, for the clients that show prompts. The skill of Claude Code and the rule of Cursor
//! in `docs/agents/` are made from the same texts.

use rmcp::handler::server::router::prompt::PromptRouter;
use rmcp::model::{PromptMessage, Role};
use rmcp::{prompt, prompt_router};

use crate::tools::Tools;

const DRAW: &str = include_str!("draw.md");
const UPDATE: &str = include_str!("update.md");

#[prompt_router(vis = "pub")]
impl Tools {
    #[prompt(
        title = "Draw the architecture",
        description = "Reads the code, draws its architecture in Horizon, looks at the picture and writes arch.md."
    )]
    async fn draw_architecture(&self) -> Vec<PromptMessage> {
        vec![PromptMessage::new_text(Role::User, DRAW)]
    }

    #[prompt(
        title = "Update the architecture",
        description = "Compares the change in the code with the diagram, and changes only what is no longer true."
    )]
    async fn update_architecture(&self) -> Vec<PromptMessage> {
        vec![PromptMessage::new_text(Role::User, UPDATE)]
    }
}

/// So that `tools` does not know the type.
pub fn router() -> PromptRouter<Tools> {
    Tools::prompt_router()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    const WHEN: &str = "Draws and updates architecture diagrams in Horizon through its MCP server. Use it when the person asks for an \
                        architecture, system design or infrastructure diagram, or when a change in the code makes the diagram or arch.md wrong.";

    /// The same text with the head that each client wants.
    fn files() -> [(&'static str, String); 2] {
        let body = format!(
            "\n# Horizon\n\nThese steps use the tools of the `horizon` MCP server. Without them, ask the person to open Horizon and \
             follow \"Connect an AI agent\".\n\n## When there is no diagram yet\n\n{DRAW}\n## When there is one\n\n{UPDATE}"
        );
        [
            (
                "claude-code/SKILL.md",
                format!("---\nname: horizon\ndescription: {WHEN}\n---\n{body}"),
            ),
            (
                "cursor/horizon.mdc",
                format!("---\ndescription: {WHEN}\nalwaysApply: false\n---\n{body}"),
            ),
        ]
    }

    #[test]
    fn prompts_listed() {
        let names: Vec<_> = router()
            .list_all()
            .into_iter()
            .map(|one| one.name)
            .collect();
        assert_eq!(names, ["draw_architecture", "update_architecture"]);
    }

    /// A tool that is renamed must not stay in the texts.
    #[test]
    fn prompts_name_tools_that_exist() {
        let tools = Tools::tool_router();
        // what is between two marks
        let named = [DRAW, UPDATE].map(|text| text.split('`').skip(1).step_by(2));
        for word in named.into_iter().flatten() {
            assert!(
                word.starts_with('"') || tools.get(word).is_some(),
                "{word} is not a tool"
            );
        }
    }

    #[test]
    fn skill_and_rule_are_equal() {
        let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../docs/agents");
        for (name, fresh) in files() {
            let file = folder.join(name);
            if std::env::var_os("UPDATE_PROMPTS").is_some() {
                std::fs::write(&file, &fresh).unwrap();
            }
            let saved = std::fs::read_to_string(&file).unwrap_or_default();
            assert!(
                saved.replace("\r\n", "\n") == fresh,
                "{name} is out of date: run UPDATE_PROMPTS=1 cargo test -p horizon-mcp prompts"
            );
        }
    }
}
