# Principles

## When sources disagree

The higher one wins:

1. Security, correctness and accessibility.
2. The owner's explicit instruction in the conversation.
3. The issue (Scope, Out of scope, Acceptance criteria) and [domain-rules](domain-rules.md).
4. The stack guides, then these general guides.
5. Project skills (short forms of the guides).
6. Vendored community skills: generic advice that never overrides 1 to 5.
7. Existing code: evidence of intent, not an authority.

A real contradiction is never resolved silently: stop, ask the owner, fix the document.

## Engineering rules

1. **Smallest complete change.** Build what the issue asks, not what might be needed later. Delete rather than add.
2. **The core is the source of truth.** The interface and the MCP server show and ask; `horizon-core` decides and checks every change.
3. **Product rules are pure and tested**: functions without IO, with a test at each boundary.
4. **One rule in one place.** A shape, a constant or a calculation is never written twice.
5. **The stack is fixed.** No new package or crate, second state library, UI kit, canvas or layout engine without the owner ([PRD V0 §6](../../PRD-V0.md#6-tech-stack)).
6. **Use the generators.** Features and crates are never created by hand.
7. **Reuse before writing**: look for the function, component or command that already exists.
8. **Errors are handled at boundaries** and typed; no silent `catch`.
9. **Fix the root cause** in the shared code, not the symptom in one caller.
