-- Subject catalogue based on the FDRE Ministry of Education's current senior-secondary fact sheet.
-- This is a subject catalogue only, not an official Grade 12 national-exam blueprint.
INSERT INTO subjects (code, name, track, description, sort_order, is_published) VALUES
('ENGLISH', 'English', 'both', 'Senior-secondary common subject: reading, grammar, vocabulary and writing.', 1, true),
('MATH', 'Mathematics', 'both', 'Senior-secondary common subject: mathematical reasoning and problem solving.', 2, true),
('PHYSICS', 'Physics', 'natural', 'Natural Sciences stream subject.', 3, true),
('CHEMISTRY', 'Chemistry', 'natural', 'Natural Sciences stream subject.', 4, true),
('BIOLOGY', 'Biology', 'natural', 'Natural Sciences stream subject.', 5, true),
('ICT', 'Information Technology', 'both', 'Information Technology subject listed for both senior-secondary streams.', 6, true),
('AGRICULTURE', 'Agriculture', 'natural', 'Natural Sciences stream subject listed in the current MoE fact sheet.', 7, true),
('GEOGRAPHY', 'Geography', 'social', 'Social Sciences stream subject.', 8, true),
('HISTORY', 'History', 'social', 'Social Sciences stream subject.', 9, true),
('ECONOMICS', 'Economics', 'social', 'Social Sciences stream subject.', 10, true)
ON CONFLICT (code) DO NOTHING;
