import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/subjects', async (_req, res, next) => {
  try {
    const result = await query('SELECT id, code, name, track, description FROM subjects WHERE is_published = true ORDER BY sort_order, name');
    return res.json({ subjects: result.rows });
  } catch (error) { return next(error); }
});

router.get('/subjects/:subjectId/questions', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT q.id, q.prompt, q.options, q.difficulty, q.source_label, q.grade_level, q.curriculum_version, q.language, q.source_type, q.source_year, c.name AS chapter_name
       FROM questions q JOIN chapters c ON c.id = q.chapter_id JOIN subjects s ON s.id = c.subject_id
       WHERE (c.subject_id::text = $1 OR s.code = $1)
         AND s.is_published = true AND q.is_published = true
       ORDER BY q.created_at DESC LIMIT 100`,
      [req.params.subjectId]
    );
    return res.json({ questions: result.rows });
  } catch (error) { return next(error); }
});

// Correctness is always computed on the server; never trust a client-supplied score.
router.post('/attempts', requireAuth, async (req, res, next) => {
  try {
    const parsed = z.object({
      questionId: z.string().uuid(),
      selectedOption: z.number().int().min(0).max(5),
      durationSeconds: z.number().int().min(0).max(3600).default(0),
      clientAttemptId: z.string().uuid().optional()
    }).safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: 'Invalid attempt payload.' });
    const { questionId, selectedOption, durationSeconds } = parsed.data;
    const clientAttemptId = parsed.data.clientAttemptId || randomUUID();

    const existing = await query(
      'SELECT a.id,a.question_id,a.selected_option,a.is_correct,a.created_at,q.correct_option,q.explanation,q.options FROM attempts a JOIN questions q ON q.id=a.question_id WHERE a.user_id=$1 AND a.client_attempt_id=$2',
      [req.user.sub, clientAttemptId]
    );
    if (existing.rows[0]) {
      const prior = existing.rows[0];
      if (prior.question_id !== questionId || prior.selected_option !== selectedOption) {
        return res.status(409).json({ error: 'This attempt ID was already used for a different answer.' });
      }
      return res.json({ attempt: { id: prior.id, created_at: prior.created_at }, isCorrect: prior.is_correct, correctOption: prior.correct_option, explanation: prior.explanation, replayed: true });
    }

    const question = await query(
      'SELECT correct_option, explanation, options FROM questions WHERE id = $1 AND is_published = true',
      [questionId]
    );
    if (!question.rows[0]) return res.status(404).json({ error: 'Question not found.' });
    const { correct_option: correctOption, explanation, options } = question.rows[0];
    if (selectedOption >= options.length) return res.status(400).json({ error: 'Selected option is outside the available answers.' });
    const isCorrect = selectedOption === correctOption;
    const result = await query(
      'INSERT INTO attempts (user_id, question_id, selected_option, is_correct, duration_seconds, client_attempt_id) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (user_id,client_attempt_id) DO NOTHING RETURNING id,created_at',
      [req.user.sub, questionId, selectedOption, isCorrect, durationSeconds, clientAttemptId]
    );
    if (!result.rows[0]) {
      const prior = await query(
        'SELECT id,question_id,selected_option,is_correct,created_at FROM attempts WHERE user_id=$1 AND client_attempt_id=$2',
        [req.user.sub, clientAttemptId]
      );
      if (!prior.rows[0] || prior.rows[0].question_id !== questionId || prior.rows[0].selected_option !== selectedOption) {
        return res.status(409).json({ error: 'This attempt ID conflicts with an existing answer.' });
      }
      return res.json({ attempt: { id: prior.rows[0].id, created_at: prior.rows[0].created_at }, isCorrect: prior.rows[0].is_correct, correctOption, explanation, replayed: true });
    }
    return res.status(201).json({ attempt: result.rows[0], isCorrect, correctOption, explanation, replayed: false });
  } catch (error) { return next(error); }
});

router.get('/progress', requireAuth, async (req, res, next) => {
  try {
    const result = await query(
      `WITH completed AS (
         SELECT is_correct FROM attempts WHERE user_id = $1
         UNION ALL
         SELECT a.is_correct FROM exam_session_answers a JOIN exam_sessions e ON e.id=a.exam_session_id
         WHERE e.user_id=$1 AND e.status='submitted'
       )
       SELECT COUNT(*)::int AS answered, COUNT(*) FILTER (WHERE is_correct)::int AS correct,
              COALESCE(ROUND(100.0 * COUNT(*) FILTER (WHERE is_correct) / NULLIF(COUNT(*),0)),0)::int AS accuracy
       FROM completed`,
      [req.user.sub]
    );
    return res.json({ progress: result.rows[0] });
  } catch (error) { return next(error); }
});

export default router;
