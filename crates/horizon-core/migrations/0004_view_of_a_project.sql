-- How a project was last looked at: what is shown, and how much of the width the document takes beside the canvas.
ALTER TABLE projects ADD COLUMN view TEXT NOT NULL DEFAULT 'canvas' CHECK (view IN ('document', 'both', 'canvas'));
ALTER TABLE projects ADD COLUMN document_width INTEGER NOT NULL DEFAULT 28 CHECK (document_width BETWEEN 25 AND 75);
