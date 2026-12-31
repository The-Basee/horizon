-- Whether the table of the components in arch.md follows the diagram by itself.
ALTER TABLE projects ADD COLUMN refreshes_table INTEGER NOT NULL DEFAULT 0 CHECK (refreshes_table IN (0, 1));
