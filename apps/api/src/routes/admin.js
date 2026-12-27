import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireAdmin);

router.get('/overview', async (_req, res, next) => {
  try {
    const [users, questions, attempts] = await Promise.all([
      query('SELECT COUNT(*)::int AS total FROM users'),
      query('SELECT COUNT(*)::int AS total FROM questions'),
      query('SELECT COUNT(*)::int AS total FROM attempts')
    ]);
    return res.json({ users: users.rows[0].total, questions: questions.rows[0].total, attempts: attempts.rows[0].total });
  } catch (error) { return next(error); }
});

router.post('/subjects', async (req, res, next) => {
  try {
    const parsed = z.object({
      code: z.string().trim().min(2).max(30).regex(/^[A-Z0-9_-]+$/),
      name: z.string().trim().min(2).max(120),
      track: z.enum(['natural','social','both']),
      description: z.string().max(1000).optional()
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid subject details.' });
    const { code, name, track, description = '' } = parsed.data;
    const result = await query('INSERT INTO subjects (code,name,track,description,is_published) VALUES ($1,$2,$3,$4,false) RETURNING id,code,name,track,description,is_published', [code,name,track,description]);
    return res.status(201).json({ subject: result.rows[0] });
  } catch (error) { if (error.code === '23505') return res.status(409).json({ error: 'Subject code already exists.' }); return next(error); }
});

router.post('/chapters', async (req, res, next) => {
  try {
    const parsed = z.object({ subjectId: z.string().uuid(), name: z.string().trim().min(2).max(160) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid chapter details.' });
    const result = await query('INSERT INTO chapters (subject_id,name) VALUES ($1,$2) RETURNING id,subject_id,name', [parsed.data.subjectId,parsed.data.name]);
    return res.status(201).json({ chapter: result.rows[0] });
  } catch (error) { return next(error); }
});

router.post('/questions', async (req, res, next) => {
  try {
    const parsed = z.object({
      chapterId: z.string().uuid(),
      prompt: z.string().trim().min(8).max(5000),
      options: z.array(z.string().trim().min(1).max(500)).min(2).max(6),
      correctOption: z.number().int().min(0).max(5),
      explanation: z.string().max(5000).optional(),
      difficulty: z.enum(['easy','medium','hard']).default('medium'),
      sourceLabel: z.string().trim().min(3).max(180)
    }).safeParse(req.body);
    if (!parsed.success || (parsed.success && parsed.data.correctOption >= parsed.data.options.length)) {
      return res.status(400).json({ error: 'Invalid question. Check the options and correct answer.' });
    }
    const q = parsed.data;
    const result = await query(
      'INSERT INTO questions (chapter_id,prompt,options,correct_option,explanation,difficulty,source_label,is_published) VALUES ($1,$2,$3,$4,$5,$6,$7,false) RETURNING id,prompt,source_label,is_published',
      [q.chapterId,q.prompt,JSON.stringify(q.options),q.correctOption,q.explanation || '',q.difficulty,q.sourceLabel]
    );
    return res.status(201).json({ question: result.rows[0] });
  } catch (error) { return next(error); }
});

router.patch('/questions/:id/publish', async (req, res, next) => {
  try {
    const parsed = z.object({ published: z.boolean() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'A published boolean is required.' });
    const result = await query('UPDATE questions SET is_published = $1 WHERE id = $2 RETURNING id,is_published', [parsed.data.published,req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Question not found.' });
    return res.json({ question: result.rows[0] });
  } catch (error) { return next(error); }
});

export default router;
