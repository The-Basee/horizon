//! What an AI client sees. A tool checks the shape of a call and passes it to the app.

use horizon_mcp::client::Client;
use rmcp::handler::server::router::tool::ToolRouter;
use rmcp::model::{CallToolResult, ContentBlock, Implementation, ServerCapabilities, ServerConfig};
use rmcp::service::RequestContext;
use rmcp::{RoleServer, ServerHandler, tool, tool_handler, tool_router};
use serde_json::Value;

pub struct Tools {
    app: Client,
    tool_router: ToolRouter<Self>,
}

#[tool_router]
impl Tools {
    pub fn new(app: Client) -> Self {
        Self {
            app,
            tool_router: Self::tool_router(),
        }
    }

    #[tool(
        description = "Lists the diagram projects of the person in Horizon, the last opened first. \
                       Use it to find the project to read or change."
    )]
    async fn list_projects(&self, context: RequestContext<RoleServer>) -> CallToolResult {
        self.pass(&context, "list_projects", Value::Null).await
    }

    async fn pass(
        &self,
        context: &RequestContext<RoleServer>,
        method: &str,
        params: Value,
    ) -> CallToolResult {
        let client = context
            .client_info()
            .map_or_else(|| "agent".to_owned(), |client| client.name);
        match self.app.call(&client, method, params).await {
            Ok(answer) => CallToolResult::success(vec![ContentBlock::text(answer.to_string())]),
            Err(failure) => CallToolResult::error(vec![ContentBlock::text(failure.to_string())]),
        }
    }
}

#[tool_handler(router = self.tool_router)]
impl ServerHandler for Tools {
    fn get_info(&self) -> ServerConfig {
        ServerConfig::new(ServerCapabilities::builder().enable_tools().build())
            .with_server_info(Implementation::new(
                env!("CARGO_PKG_NAME"),
                env!("CARGO_PKG_VERSION"),
            ))
            .with_instructions("Horizon draws architecture diagrams on the computer of the person.")
    }
}
