---
name: review-pr
description: Review a pull request against its GitHub issue, the guides and the gate, then submit one GitHub review. Use only when asked to review a PR.
---

# Review a pull request

1. **Gather.** `gh pr view <n>`, `gh pr diff <n>`, `gh pr checks <n>`, the linked ticket (the `Refs` line, read from [the tracker](../../../guides/general/issues.md#tracker)),
   and the guides of every layer in the diff.
2. **Check, in order:** scope (`issue-guardian`), acceptance criteria and tests (`spec-guardian`), architecture
   (`architecture-guardian`), security, then the stack reviewers in `.claude/agents/`, then CI.
3. **Report** one review: `file:line`, what is wrong, the rule with its guide link, the fix. Mark each **must fix**, **should fix** or
   **nit**. Submit with `gh pr review <n> --comment` or `--request-changes`. Never approve and never merge.
