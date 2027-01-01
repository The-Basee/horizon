Bring the Horizon diagram of this project up to date with the code.

1. Call `open_project`, then `get_diagram` and `get_document`.
2. Read what changed: the difference with the main branch, or the last commits. Without a repository, use what the person says.
3. Compare. Only these matter for the diagram: a part that was added, removed or renamed, a technology that was replaced, and a connection that is new or gone. When nothing of this changed, say so and change nothing.
4. Call `search_kit` once for the new technologies, if there are any.
5. Call `edit_diagram` once with only the differences. Use the ids of `get_diagram`. For a technology that is replaced, change the component and keep it: its connections and its place stay. Do not rename, move or tidy what did not change, and keep what the person drew even when the code does not show it.
6. Call `check_diagram`, then `render_diagram`, and correct what is wrong.
7. With `update_document`, change only the sections that are no longer true.
8. Tell the person in a few lines what changed in the diagram and why.
