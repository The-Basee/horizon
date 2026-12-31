//! Which links of a document may leave the app.

/// Longer than any address a person writes.
const MAX_BYTES: usize = 4096;

/// Whether the system may open this address: a web page or a mail address. Never a script, a file or another program.
#[must_use]
pub fn may_open(address: &str) -> bool {
    let Some((scheme, rest)) = address.split_once(':') else {
        return false;
    };
    let target = match scheme.to_ascii_lowercase().as_str() {
        "http" | "https" => rest.strip_prefix("//").unwrap_or_default(),
        "mailto" if only_writes(rest) => rest,
        _ => return false,
    };
    !target.is_empty()
        && address.len() <= MAX_BYTES
        && !address
            .chars()
            .any(|c| c.is_control() || c.is_whitespace() || c == '"')
}

/// Some mail programs also read `attach`, and would add a file of the computer to the message.
fn only_writes(mail: &str) -> bool {
    let (_, query) = mail.split_once('?').unwrap_or_default();
    query.is_empty()
        || query.split('&').all(|pair| {
            let key = pair.split('=').next().unwrap_or_default();
            ["to", "cc", "bcc", "subject", "body"]
                .iter()
                .any(|known| key.eq_ignore_ascii_case(known))
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_web_and_mail_leave_the_app() {
        for address in [
            "https://example.com/a?b=c#d",
            "HTTP://example.com",
            "mailto:me@example.com",
            "mailto:me@example.com?Subject=Hello%20you&cc=a@example.com",
        ] {
            assert!(may_open(address), "{address}");
        }
        for address in [
            "javascript:alert(1)",
            "file:///etc/passwd",
            "data:text/html,a",
            "vscode://open",
            "/etc/passwd",
            "arch.md",
            "https:",
            "https://",
            "https:example.com",
            "mailto:",
            "mailto:me@example.com?attach=/etc/passwd",
            "mailto:me@example.com?subject=a&%61ttach=/etc/passwd",
            " https://example.com",
            "https://example.com/\" --run",
            "https://example.com/\n--run",
            "",
        ] {
            assert!(!may_open(address), "{address}");
        }
    }

    #[test]
    fn an_address_has_a_limit() {
        let start = "https://e.com/";
        let longest = format!("{start}{}", "a".repeat(MAX_BYTES - start.len()));

        assert!(may_open(&longest));
        assert!(!may_open(&format!("{longest}a")));
    }
}
