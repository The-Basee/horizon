# Git and commits

## Branches

| Branch | Holds |
| --- | --- |
| `develop` | the integration branch, every pull request targets it |
| `main` | released code |
| `feat/<issue>-<slug>`, `fix/<slug>`, `chore/<slug>` | one piece of work, from `develop` |

Never push to `main`, `develop`, `staging` or `prod`. One part of an issue, one branch, one pull request.

## Commits

`<type>(<scope>): <description>`, at most 100 characters, imperative (**checked** by `.githooks/commit-msg`).
Types: `build`, `chore`, `ci`, `docs`, `feat`, `fix`, `hotfix`, `perf`, `refactor`, `revert`, `style`, `test`.

```
feat(orders): cancel an open order
fix(auth): end every session on password change
```

No `Co-Authored-By` or "generated with" lines (**checked**).

## Pull requests

- To `develop`, with `Refs #12` (GitHub) or `Refs ENG-12` (other trackers) and the template filled in: what changed, how to verify.
- The author squash-merges after approval. An AI session never merges.

## For AI sessions

- Commit and push only when the owner asks.
- Never `--no-verify`, never force-push, never rewrite pushed history.
- Never commit secrets or a real env file (**checked** by `.githooks/pre-commit`).
