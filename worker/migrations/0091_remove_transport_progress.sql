-- Remove only retired transport data from account saves. Property data and tables are untouched.
UPDATE playboard_saves
SET payload=json_remove(payload,'$.logistics'), revision=revision+1
WHERE json_valid(payload)=1 AND json_type(payload,'$.logistics') IS NOT NULL;
