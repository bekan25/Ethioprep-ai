import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireAdmin);

router.get('/overview', async (_req, res, next) => {
  try {
    const [users, questions, attempts, exams, subjects] = await Promise.all([
      query('SELECT COUNT(*)::int AS total FROM users'),
      query('SELECT COUNT(*)::int AS total FROM questions'),
      query('SELECT COUNT(*)::int AS total FROM attempts'),
      query("SELECT COUNT(*)::int AS total FROM exam_sessions WHERE status='submitted'"),
      query('SELECT COUNT(*)::int AS total FROM subjects')
    ]);
    return res.json({ users: users.rows[0].total, questions: questions.rows[0].total, attempts: attempts.rows[0].total, exams: exams.rows[0].total, subjects: subjects.rows[0].total });
  } catch (error) { return next(error); }
});

router.get('/subjects', async (_req, res, next) => {
  try {
    const result = await query('SELECT s.id,s.code,s.name,s.track,s.description,s.is_published,COUNT(DISTINCT c.id)::int AS chapters,COUNT(DISTINCT q.id)::int AS questions FROM subjects s LEFT JOIN chapters c ON c.subject_id=s.id LEFT JOIN questions q ON q.chapter_id=c.id GROUP BY s.id ORDER BY s.sort_order,s.name');
    return res.json({ subjects: result.rows });
  } catch (error) { return next(error); }
});

router.get('/questions', async (req, res, next) => {
  try {
    const parsed = z.object({ status: z.enum(['all','published','draft']).default('all'), limit: z.coerce.number().int().min(1).max(200).default(100) }).safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid question filters.' });
    const values = [parsed.data.limit];
    let filter = '';
    if (parsed.data.status !== 'all') { values.unshift(parsed.data.status === 'published'); filter = 'WHERE q.is_published=$1'; }
    const result = await query(`SELECT q.id,q.prompt,q.options,q.difficulty,q.source_label,q.is_published,q.created_at,c.name AS chapter_name,s.name AS subject_name FROM questions q JOIN chapters c ON c.id=q.chapter_id JOIN subjects s ON s.id=c.subject_id ${filter} ORDER BY q.created_at DESC LIMIT $${values.length}`, values);
    return res.json({ questions: result.rows });
  } catch (error) { return next(error); }
});

router.post('/subjects', async (req, res, next) => {
  try {
    const parsed = z.object({ code: z.string().trim().min(2).max(30).regex(/^[A-Z0-9_-]+$/), name: z.string().trim().min(2).max(120), track: z.enum(['natural','social','both']), description: z.string().max(1000).optional() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid subject details.' });
    const { code, name, track, description = '' } = parsed.data;
    const result = await query('INSERT INTO subjects (code,name,track,description,is_published) VALUES ($1,$2,$3,$4,false) RETURNING id,code,name,track,description,is_published', [code,name,track,description]);
    return res.status(201).json({ subject: result.rows[0] });
  } catch (error) { if (error.code === '23505') return res.status(409).json({ error: 'Subject code already exists.' }); return next(error); }
});

router.patch('/subjects/:id/publish', async (req, res, next) => {
  try {
    const parsed = z.object({ published: z.boolean() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'A published boolean is required.' });
    const result = await query('UPDATE subjects SET is_published=$1 WHERE id=$2 RETURNING id,is_published', [parsed.data.published,req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Subject not found.' });
    return res.json({ subject: result.rows[0] });
  } catch (error) { return next(error); }
});

router.get('/subjects/:subjectId/chapters', async (req, res, next) => {
  try {
    const result = await query('SELECT id,subject_id,name,sort_order FROM chapters WHERE subject_id=$1 ORDER BY sort_order,name', [req.params.subjectId]);
    return res.json({ chapters: result.rows });
  } catch (error) { return next(error); }
});

router.post('/chapters', async (req, res, next) => {
  try {
    const parsed = z.object({ subjectId: z.string().uuid(), name: z.string().trim().min(2).max(160) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid chapter details.' });
    const result = await query('INSERT INTO chapters (subject_id,name) VALUES ($1,$2) RETURNING id,subject_id,name', [parsed.data.subjectId,parsed.data.name]);
    return res.status(201).json({ chapter: result.rows[0] });
  } catch (error) { if(error.code==='23505') return res.status(409).json({error:'Chapter already exists for this subject.'}); return next(error); }
});

router.post('/questions', async (req, res, next) => {
  try {
    const parsed = z.object({ chapterId: z.string().uuid(), prompt: z.string().trim().min(8).max(5000), options: z.array(z.string().trim().min(1).max(500)).min(2).max(6), correctOption: z.number().int().min(0).max(5), explanation: z.string().max(5000).optional(), difficulty: z.enum(['easy','medium','hard']).default('medium'), sourceLabel: z.string().trim().min(3).max(180) }).safeParse(req.body);
    if (!parsed.success || parsed.data.correctOption >= parsed.data.options.length) return res.status(400).json({ error: 'Invalid question. Check the options and correct answer.' });
    const q = parsed.data;
    const result = await query('INSERT INTO questions (chapter_id,prompt,options,correct_option,explanation,difficulty,source_label,is_published) VALUES ($1,$2,$3,$4,$5,$6,$7,false) RETURNING id,prompt,source_label,is_published', [q.chapterId,q.prompt,JSON.stringify(q.options),q.correctOption,q.explanation || '',q.difficulty,q.sourceLabel]);
    return res.status(201).json({ question: result.rows[0] });
  } catch (error) { return next(error); }
});

router.patch('/questions/:id/publish', async (req, res, next) => {
  try {
    const parsed = z.object({ published: z.boolean() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'A published boolean is required.' });
    const result = await query('UPDATE questions SET is_published=$1 WHERE id=$2 RETURNING id,is_published', [parsed.data.published,req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Question not found.' });
    return res.json({ question: result.rows[0] });
  } catch (error) { return next(error); }
});
export default router;
