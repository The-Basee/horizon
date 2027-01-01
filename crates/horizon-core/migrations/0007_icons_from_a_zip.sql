-- The official icons of the clouds that a person downloaded, for every project. A diagram names one by its key, as it
-- does for the icons that the app ships.
CREATE TABLE cloud_icons (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  aliases TEXT NOT NULL,
  category TEXT NOT NULL,
  mime TEXT NOT NULL,
  data BLOB NOT NULL,
  source TEXT NOT NULL,
  terms_url TEXT NOT NULL
) STRICT;
-- The folder of a ZIP that an image was in.
ALTER TABLE assets ADD COLUMN category TEXT;
-- A ZIP has thousands of images, and each one is searched in the project before it is added.
CREATE INDEX assets_hash ON assets (project_id, sha256);
