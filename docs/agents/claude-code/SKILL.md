---
name: horizon
description: Draws and updates architecture diagrams in Horizon through its MCP server. Use it when the person asks for an architecture, system design or infrastructure diagram, or when a change in the code makes the diagram or arch.md wrong.
---

# Horizon

These steps use the tools of the `horizon` MCP server. Without them, ask the person to open Horizon and follow "Connect an AI agent".

## When there is no diagram yet

Draw the architecture of this project in Horizon.

1. Read first: the README, the manifests, the configuration of the containers and of the deployment, then the entry points. If there is no code, use what the person described. Ask one question only when two readings would give two different systems.
2. List what runs or holds data, and what talks to what: applications, services, databases, queues, external services. Leave out libraries, folders and classes. Put in only what you read or were told. Find the real technology of each part: its language or framework, its database, its broker, its provider. When the request is vague, draw the usual parts of such a system with the technologies most used for them, and say which ones you assumed.
3. Call `open_project` with the name of the system and `"create": true`. If the project already has a diagram, stop here and follow the update instead.
4. Call `search_kit` once, with every technology and a general word for each one that can be missing. Use the logo of the technology whenever there is one: a service written in Go has the icon of Go. A general icon is only for what has no technology, such as a person.
5. Call `edit_diagram` once with everything: the components and the connections. A name is what the team says ("Orders API"), a subtitle is the technology ("Go"), and a label says what passes ("SQL", "events"). Every component talks to something.
6. Call `check_diagram`, then `render_diagram`. Compare the picture with your list: nothing missing, nothing invented, the right icons. Correct it in one more batch. Two rounds are enough.
7. Call `get_document`, then `update_document`: what the system does, its main flows, and what the diagram cannot show. Keep the text that is already there.
8. Tell the person in a few lines what you drew and what you assumed.

## When there is one

Bring the Horizon diagram of this project up to date with the code.

1. Call `open_project`, then `get_diagram` and `get_document`.
2. Read what changed: the difference with the main branch, or the last commits. Without a repository, use what the person says.
3. Compare. Only these matter for the diagram: a part that was added, removed or renamed, a technology that was replaced, and a connection that is new or gone. When nothing of this changed, say so and change nothing.
4. Call `search_kit` once for the new technologies, if there are any.
5. Call `edit_diagram` once with only the differences. Use the ids of `get_diagram`. For a technology that is replaced, change the component and keep it: its connections and its place stay. Do not rename, move or tidy what did not change, and keep what the person drew even when the code does not show it.
6. Call `check_diagram`, then `render_diagram`, and correct what is wrong.
7. With `update_document`, change only the sections that are no longer true.
8. Tell the person in a few lines what changed in the diagram and why.
