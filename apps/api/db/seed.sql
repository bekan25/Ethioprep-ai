-- Illustrative starter content only; not official past-exam questions.
INSERT INTO subjects (code, name, track, description, sort_order, is_published) VALUES
('MATH', 'Mathematics', 'both', 'Core mathematical reasoning and problem solving.', 1, true),
('ENGLISH', 'English', 'both', 'Reading, grammar, vocabulary and writing.', 2, true),
('PHYSICS', 'Physics', 'natural', 'Concepts, laws and quantitative applications.', 3, true),
('CHEMISTRY', 'Chemistry', 'natural', 'Matter, reactions and chemical calculations.', 4, true),
('BIOLOGY', 'Biology', 'natural', 'Living systems and biological processes.', 5, true),
('ECONOMICS', 'Economics', 'social', 'Microeconomics, macroeconomics and development.', 6, true),
('HISTORY', 'History', 'social', 'Historical events, sources and interpretation.', 7, true),
('GEOGRAPHY', 'Geography', 'social', 'Physical and human geography.', 8, true)
ON CONFLICT (code) DO NOTHING;
