-- Finds the last version and the oldest ones without reading their texts, which can have 1 MB each.
DROP INDEX document_versions_project;
CREATE INDEX document_versions_project ON document_versions (project_id, id, actor, created_at);
