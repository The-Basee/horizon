//! What goes through the link: JSON, one message per line.

use std::io;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio::io::{AsyncBufRead, AsyncBufReadExt, AsyncReadExt};

/// Goes up when an older program could not read a message any more.
pub const VERSION: u32 = 1;

/// The largest message, in bytes: a picture fits, an endless line does not.
const LIMIT: u64 = 20 * 1024 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Request {
    pub v: u32,
    pub id: u64,
    pub method: String,
    /// The name the AI client gives itself, for example `claude-code`.
    pub client: String,
    #[serde(default)]
    pub params: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Reply {
    pub v: u32,
    pub id: u64,
    #[serde(flatten)]
    pub outcome: Outcome,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Outcome {
    Ok(Value),
    Error(Failure),
}

/// Written for the agent: what is wrong, and what to try.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, thiserror::Error)]
#[error("{code}: {message}")]
pub struct Failure {
    pub code: String,
    pub message: String,
    #[serde(default, skip_serializing_if = "Value::is_null")]
    pub data: Value,
}

impl Failure {
    pub fn new(code: &str, message: impl Into<String>) -> Self {
        Self {
            code: code.to_owned(),
            message: message.into(),
            data: Value::Null,
        }
    }
}

/// The next line, or nothing at the end.
///
/// # Errors
/// When the link breaks, or the line is longer than the limit.
pub async fn read_line(from: &mut (impl AsyncBufRead + Unpin)) -> io::Result<Option<Vec<u8>>> {
    let mut line = Vec::new();
    from.take(LIMIT + 1).read_until(b'\n', &mut line).await?;
    if line.len() as u64 > LIMIT {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "a message is larger than 20 MB",
        ));
    }
    Ok(if line.is_empty() { None } else { Some(line) })
}

/// The message as one line.
///
/// # Errors
/// When a value has no JSON form.
pub fn to_line(message: &impl Serialize) -> serde_json::Result<Vec<u8>> {
    let mut line = serde_json::to_vec(message)?;
    line.push(b'\n');
    Ok(line)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn the_messages_have_the_form_of_the_contract() {
        let reply = |outcome| {
            serde_json::to_value(Reply {
                v: 1,
                id: 7,
                outcome,
            })
            .unwrap()
        };
        assert_eq!(
            reply(Outcome::Ok(json!([1]))),
            json!({ "v": 1, "id": 7, "ok": [1] })
        );
        assert_eq!(
            reply(Outcome::Error(Failure::new("UNKNOWN_ICON", "no icon"))),
            json!({ "v": 1, "id": 7, "error": { "code": "UNKNOWN_ICON", "message": "no icon" } })
        );
    }

    #[tokio::test]
    async fn a_line_without_an_end_is_refused() {
        let endless = tokio::io::repeat(b'x');
        let error = read_line(&mut tokio::io::BufReader::new(endless))
            .await
            .unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::InvalidData);
    }
}
