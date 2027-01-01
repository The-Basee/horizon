# Changes

What changed in each version, for the people who use Horizon.

## 0.1.0, not released yet

The first version: system design diagrams on your computer, without an account.

- **Draw** by hand, by typing `api > postgres: SQL`, or with an AI agent. Horizon places everything and draws the arrows.
- **Kit** of 2,400 icons, found by typing. Import your own as SVG, PNG, JPG, WebP or a ZIP.
- **Document**: `arch.md` beside the diagram, both saved in the folder of your project if you link one.
- **Export** to PNG, SVG and PDF, copy as an image, and Mermaid in both directions.
- **Agents**: an MCP server comes with the app. [Connect your agent](docs/guides/agents.md).

### Known limits

- Only a dark theme.
- The installers are not signed, so each system shows a warning: [install Horizon](docs/install.md).
- No automatic update: install the new version over the old one. Your projects stay.
- At most 500 components in a diagram.
- The icons of AWS, Azure and Google Cloud need a download of your own: their terms do not allow us to ship them.
- One person at a time in a diagram.
- Nobody has tried the app with VoiceOver or NVDA yet: [accessibility](docs/accessibility.md).
