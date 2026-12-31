-- The places of the last revisions, so that undo brings back the picture as it was, and so that a new layout can stay
-- close to the last one. A row without places means that everything must be placed again. What was saved is not kept:
-- it is computed from the diagram, and gives the same places.
DROP TABLE layouts;
CREATE TABLE layouts (
  diagram_id TEXT NOT NULL REFERENCES diagrams ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  diagram TEXT,
  geometry TEXT,
  PRIMARY KEY (diagram_id, revision),
  CHECK ((diagram IS NULL) = (geometry IS NULL))
) STRICT;
