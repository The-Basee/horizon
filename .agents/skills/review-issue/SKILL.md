---
name: review-issue
description: Find the open pull request for a ticket and review it. Use when asked to review an issue or ticket.
---

# Review an issue

1. Find the PR: `gh pr list --state open --search "<id> in:body"` (the one that says `Refs <id>`).
2. None: tell the owner. Several: ask which.
3. Run the `review-pr` skill on it.
