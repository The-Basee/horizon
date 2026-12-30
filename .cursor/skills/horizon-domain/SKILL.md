---
name: horizon-domain
description: The Horizon product rules in short form - components, groups, connections, batches of operations, pins, the five layout rules, kit, import, arch.md, linked folder, export, agents. Use when code touches any product rule.
---

# Horizon product rules (short form)

Full rules: [domain-rules](../../../guides/general/domain-rules.md). `horizon-core` decides; the interface and the MCP server show and pass on.

- **Items**: a component (`card`, `icon`, `illustration`) or a group (`solid` or `dashed` border). A connection joins any two items.
  Kinds: `request` (default), `async`, `two_way`, `relation`, never told apart by colour alone.
- **Limits**: name 80, subtitle 120, label 60, note 500 characters; 500 operations in a batch; 500 components.
- **Batch**: every change, from the person or an agent, is a list of operations. All or nothing, one undo step, `revision` + 1, with its
  author. A `ref` lives inside one batch only.
- **Positions**: only `pin` takes one, and only the person pins. Never a size, a colour value or an arrow path in an operation.
- **Layout**: no overlap; a group holds its members only; no arrow through a component; no label covered or cut; arrows spaced. Same input,
  same output. Pins always stay. A failure keeps the last picture.
- **Groups**: deleting one keeps its members. A group never contains itself.
- **Kit**: an unknown icon is an error with suggestions, never a guess. Each asset has a source and a licence.
- **Import**: SVG, PNG, JPG, WebP, 5 MB each. An SVG is cleaned before it is saved or shown.
- **Folder**: `arch.md`, `horizon/diagram.svg`, `horizon/diagram.json`; same diagram, same bytes. Never overwrite what the person wrote.
- **Export**: PNG 1×/2×/4×, SVG, PDF, with icons and fonts inside. It looks like the canvas.
- **Agents**: describe, never draw. They write only in the linked folder and never delete a project.
- **App**: works offline, makes no network request, no account, no AI inside.

The look: the Figma design, linked in each page issue. Not decided: a light theme (D0.1), the layout engine (L0.3), the app in the background (A0.1). Ask, do not guess.
