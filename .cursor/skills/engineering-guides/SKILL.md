---
name: engineering-guides
description: Which guide, project skill and community skill to load for a Horizon task. Use at the start of any change.
---

# Engineering guides map

Rules live in `guides/` (index: [guides/README.md](../../../guides/README.md)); the hooks also name the guides of a file when you open it.
Community skills add depth, but **the guides win** where they differ ([ai-workflow](../../../guides/general/ai-workflow.md)).

| Task | Guides | Project skill | Community skills |
| --- | --- | --- | --- |
| any change | [principles](../../../guides/general/principles.md), [domain-rules](../../../guides/general/domain-rules.md), [scope](../../../guides/general/scope-and-issues.md) | `horizon-domain`, `implement-issue` | — |
| rule or model in the core | [architecture](../../../guides/desktop/architecture.md), [rust](../../../guides/desktop/rust.md) | `desktop-slice` | `rust-best-practices`, `rust-testing` |
| table, migration, query | [database](../../../guides/desktop/database.md) | — | `rust-best-practices` |
| command, event, bindings | [commands-and-ipc](../../../guides/desktop/commands-and-ipc.md) | `desktop-slice` | `tauri-v2`, `rust-async-patterns` |
| window, tray, permission, installer | [security](../../../guides/desktop/security.md), [architecture](../../../guides/desktop/architecture.md) | — | `tauri-v2`, `security-and-hardening` |
| MCP tool, agent socket | [agents-and-mcp](../../../guides/desktop/agents-and-mcp.md), [security](../../../guides/desktop/security.md) | `horizon-domain` | `rust-async-patterns`, `api-and-interface-design` |
| canvas, drawing, layout | [canvas-and-layout](../../../guides/desktop/canvas-and-layout.md), [react](../../../guides/desktop/react.md) | `horizon-domain` | `react-flow`, `performance-optimization` |
| screen, component, hook, store | [feature-modules](../../../guides/desktop/feature-modules.md), [react](../../../guides/desktop/react.md), [naming](../../../guides/desktop/naming-and-style.md) | `desktop-slice` | `vercel-react-best-practices`, `vercel-composition-patterns` |
| look, keyboard, accessibility | [ui](../../../guides/desktop/ui.md) | — | `shadcn`, `tailwind-design-system`, `accessibility`, `web-design-guidelines`, `frontend-design` |
| types | [typescript](../../../guides/desktop/typescript.md) | — | `typescript-advanced-types` |
| tests | [testing](../../../guides/desktop/testing.md) | — | `vitest`, `rust-testing`, `tdd` |
| imported file, SVG | [security](../../../guides/desktop/security.md), [domain-rules](../../../guides/general/domain-rules.md#kit-and-import) | `horizon-domain` | `security-and-hardening` |
| build, packages | [quality-gates](../../../guides/general/quality-gates.md) | — | `vite`, `pnpm` |
| a bug | [testing](../../../guides/desktop/testing.md) | — | `systematic-debugging` |
| structure of the code | [architecture](../../../guides/desktop/architecture.md) | — | `codebase-design`, `improve-codebase-architecture` |
| commit, pull request, review | [git-and-commits](../../../guides/general/git-and-commits.md), [definition-of-done](../../../guides/general/definition-of-done.md) | `review-pr`, `review-issue`, `new-issue` | `git-commit`, `code-review-and-quality` |

What was decided and what is still open: [product-decisions](../../../guides/general/product-decisions.md).
