import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/subjects', async (_req, res, next) => {
  try {
    const result = await query('SELECT id, name, code, track, description FROM subjects WHERE is_published = true ORDER BY sort_order, name');
    return res.json({ subjects: result.rows });
  } catch (error) { return next(error); }
});

router.get('/subjects/:subjectId/questions', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT q.id, q.prompt, q.options, q.explanation, q.difficulty, q.source_label,
              c.name AS chapter_name
       FROM questions q JOIN chapters c ON c.id = q.chapter_id
       WHERE c.subject_id = $1 AND q.is_published = true
       ORDER BY q.created_at DESC LIMIT 100`,
      [req.params.subjectId]
    );
    return res.json({ questions: result.rows.map(({ explanation, ...q }) => ({ ...q, explanation: null })) });
  } catch (error) { return next(error); }
});

router.post('/attempts', requireAuth, async (req, res, next) => {
  try {
    const { questionId, selectedOption, isCorrect, durationSeconds } = req.body || {};
    if (!questionId || !Number.isInteger(selectedOption) || typeof isCorrect !== 'boolean') {
      return res.status(400).json({ error: 'Invalid attempt payload.' });
    }
    const result = await query(
      'INSERT INTO attempts (user_id, question_id, selected_option, is_correct, duration_seconds) VALUES ($1,$2,$3,$4,$5) RETURNING id, created_at',
      [req.user.sub, questionId, selectedOption, isCorrect, Math.max(0, Math.min(Number(durationSeconds) || 0, 3600))]
    );
    return res.status(201).json({ attempt: result.rows[0] });
  } catch (error) { return next(error); }
});

router.get('/progress', requireAuth, async (req, res, next) => {
  try {
    const result = await query(
      `SELECT COUNT(*)::int AS answered,
              COUNT(*) FILTER (WHERE is_correct)::int AS correct,
              COALESCE(ROUND(100.0 * COUNT(*) FILTER (WHERE is_correct) / NULLIF(COUNT(*),0)),0)::int AS accuracy
       FROM attempts WHERE user_id = $1`,
      [req.user.sub]
    );
    return res.json({ progress: result.rows[0] });
  } catch (error) { return next(error); }
});

export default router;
