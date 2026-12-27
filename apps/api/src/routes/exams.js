import { Router } from 'express';
import { z } from 'zod';
import { pool, query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

router.post('/', async (req, res, next) => {
  try {
    const parsed = z.object({
      subjectId: z.string().uuid().optional(),
      questionCount: z.number().int().min(5).max(100).default(20),
      durationMinutes: z.number().int().min(5).max(180).default(30),
      difficulty: z.enum(['easy','medium','hard','mixed']).default('mixed')
    }).safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: 'Invalid exam settings.' });
    const { subjectId, questionCount, durationMinutes, difficulty } = parsed.data;
    const params = [];
    let where = 'q.is_published = true AND s.is_published = true';
    if (subjectId) { params.push(subjectId); where += ` AND c.subject_id = $${params.length}`; }
    if (difficulty !== 'mixed') { params.push(difficulty); where += ` AND q.difficulty = $${params.length}`; }
    params.push(questionCount);
    const selected = await query(
      `SELECT q.id FROM questions q JOIN chapters c ON c.id=q.chapter_id JOIN subjects s ON s.id=c.subject_id
       WHERE ${where} ORDER BY random() LIMIT $${params.length}`, params
    );
    if (selected.rows.length < 5) return res.status(409).json({ error: 'Not enough published questions for this exam. Please choose another subject or difficulty.' });
    const ids = selected.rows.map(row => row.id);
    const result = await query(
      `INSERT INTO exam_sessions (user_id, question_ids, duration_minutes, status, expires_at)
       VALUES ($1,$2,$3,'in_progress',NOW()+make_interval(mins => $3))
       RETURNING id, duration_minutes, started_at, expires_at`,
      [req.user.sub, ids, durationMinutes]
    );
    const questions = await query(
      'SELECT id,prompt,options,difficulty,source_label,grade_level,curriculum_version,language,source_type,source_year FROM questions WHERE id = ANY($1::uuid[])',
      [ids]
    );
    const byId = new Map(questions.rows.map(row => [row.id, row]));
    return res.status(201).json({ exam: result.rows[0], questions: ids.map(id => byId.get(id)).filter(Boolean) });
  } catch (error) { return next(error); }
});

router.post('/:examId/submit', async (req, res, next) => {
  const parsed = z.object({ answers: z.array(z.object({ questionId: z.string().uuid(), selectedOption: z.number().int().min(0).max(5) })).min(1).max(100) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid exam answers.' });
  if (!pool) return res.status(503).json({ error: 'Database is not configured.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const sessionResult = await client.query(
      'SELECT id,question_ids,status,expires_at FROM exam_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE',
      [req.params.examId, req.user.sub]
    );
    const session = sessionResult.rows[0];
    if (!session) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Exam not found.' }); }
    if (session.status !== 'in_progress') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This exam has already been submitted.' }); }
    if (new Date(session.expires_at).getTime() < Date.now()) {
      await client.query("UPDATE exam_sessions SET status='expired' WHERE id=$1", [session.id]);
      await client.query('COMMIT');
      return res.status(409).json({ error: 'Exam time has expired. Start a new practice exam.' });
    }
    const allowed = new Set(session.question_ids);
    const unique = new Map();
    for (const answer of parsed.data.answers) {
      if (!allowed.has(answer.questionId)) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'An answer does not belong to this exam.' }); }
      unique.set(answer.questionId, answer.selectedOption);
    }
    const keys = [...unique.keys()];
    const correctRows = await client.query('SELECT id,correct_option,explanation,options FROM questions WHERE id=ANY($1::uuid[])', [keys]);
    const correctById = new Map(correctRows.rows.map(row => [row.id,row]));
    let correct = 0;
    for (const [questionId, selectedOption] of unique) {
      const item = correctById.get(questionId);
      if (!item) continue;
      if (selectedOption >= item.options.length) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'A selected option is outside the available answers.' }); }
      const isCorrect = selectedOption === item.correct_option;
      if (isCorrect) correct++;
      await client.query(
        'INSERT INTO exam_session_answers (exam_session_id,question_id,selected_option,is_correct) VALUES ($1,$2,$3,$4)',
        [session.id,questionId,selectedOption,isCorrect]
      );
    }
    const total = session.question_ids.length;
    const score = Math.round((correct / total) * 100);
    const updated = await client.query(
      `UPDATE exam_sessions SET status='submitted',submitted_at=NOW(),correct_count=$2,answered_count=$3,score=$4
       WHERE id=$1 RETURNING id,status,correct_count,answered_count,score,started_at,submitted_at`,
      [session.id,correct,unique.size,score]
    );
    await client.query('COMMIT');
    return res.json({ result: updated.rows[0], totalQuestions: total });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    return next(error);
  } finally { client.release(); }
});


router.get('/:examId/review', async (req, res, next) => {
  try {
    const session = await query(
      "SELECT id,status,correct_count,answered_count,score FROM exam_sessions WHERE id=$1 AND user_id=$2",
      [req.params.examId, req.user.sub]
    );
    if (!session.rows[0]) return res.status(404).json({ error: 'Exam not found.' });
    if (session.rows[0].status !== 'submitted') return res.status(409).json({ error: 'Submit the exam before viewing answer explanations.' });
    const answers = await query(
      `SELECT q.id AS question_id,q.prompt,q.options,q.correct_option,q.explanation,q.source_label,q.grade_level,q.curriculum_version,q.language,q.source_type,q.source_year,
              a.selected_option,a.is_correct
       FROM exam_session_answers a JOIN questions q ON q.id=a.question_id
       WHERE a.exam_session_id=$1
       ORDER BY array_position((SELECT question_ids FROM exam_sessions WHERE id=$1),q.id)`,
      [req.params.examId]
    );
    return res.json({ exam: session.rows[0], answers: answers.rows });
  } catch (error) { return next(error); }
});

router.get('/history', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT id,status,correct_count,answered_count,score,started_at,submitted_at
       FROM exam_sessions WHERE user_id=$1 ORDER BY started_at DESC LIMIT 50`,
      [req.user.sub]
    );
    return res.json({ exams: result.rows });
  } catch (error) { return next(error); }
});

export default router;
