-- Add curriculum provenance and editorial review metadata to existing question banks.
ALTER TABLE questions ADD COLUMN IF NOT EXISTS grade_level SMALLINT NOT NULL DEFAULT 12;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS curriculum_version VARCHAR(80) NOT NULL DEFAULT 'Ethiopian Grade 12';
ALTER TABLE questions ADD COLUMN IF NOT EXISTS language VARCHAR(8) NOT NULL DEFAULT 'en';
ALTER TABLE questions ADD COLUMN IF NOT EXISTS source_type VARCHAR(30) NOT NULL DEFAULT 'original';
ALTER TABLE questions ADD COLUMN IF NOT EXISTS source_year SMALLINT;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS review_status VARCHAR(20) NOT NULL DEFAULT 'pending';
ALTER TABLE questions ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS review_notes TEXT NOT NULL DEFAULT '';

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='questions_grade_level_check') THEN
    ALTER TABLE questions ADD CONSTRAINT questions_grade_level_check CHECK (grade_level BETWEEN 9 AND 12);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='questions_language_check') THEN
    ALTER TABLE questions ADD CONSTRAINT questions_language_check CHECK (language IN ('en','om','am'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='questions_source_type_check') THEN
    ALTER TABLE questions ADD CONSTRAINT questions_source_type_check CHECK (source_type IN ('original','official_past_exam','adapted','teacher_created'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='questions_review_status_check') THEN
    ALTER TABLE questions ADD CONSTRAINT questions_review_status_check CHECK (review_status IN ('pending','approved','rejected'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='questions_source_year_check') THEN
    ALTER TABLE questions ADD CONSTRAINT questions_source_year_check CHECK (source_year IS NULL OR source_year BETWEEN 1990 AND 2100);
  END IF;
END $$;
-- Existing published questions must be reviewed again before they remain in the public bank.
UPDATE questions SET is_published=false WHERE review_status <> 'approved';
CREATE INDEX IF NOT EXISTS questions_review_status_idx ON questions(review_status, is_published);
