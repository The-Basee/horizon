-- The side of the picture of a component, when the person changed it. Every component is now drawn as a picture with its
-- name under it, so the places that were saved for cards are computed again.
ALTER TABLE components ADD COLUMN size INTEGER;
UPDATE components SET size = 36 WHERE form = 'icon';
DELETE FROM layouts;
