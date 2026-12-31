-- What a person draws over a diagram: one JSON list, read and saved whole. The layout never touches it.
CREATE TABLE drawings (
  diagram_id TEXT PRIMARY KEY REFERENCES diagrams ON DELETE CASCADE,
  marks TEXT NOT NULL
) STRICT;
