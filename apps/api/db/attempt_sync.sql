-- Idempotent client-generated IDs prevent duplicate attempts during offline retry.
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS client_attempt_id UUID;
CREATE UNIQUE INDEX IF NOT EXISTS attempts_user_client_id_idx ON attempts(user_id,client_attempt_id);
