import { Router } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();
const MAX_BYTES = 10 * 1024 * 1024;
const allowed = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/jpeg', 'image/png', 'image/webp'
]);

const cloud = () => {
  let fromUrl = {};
  if (process.env.CLOUDINARY_URL) {
    try {
      const parsed = new URL(process.env.CLOUDINARY_URL);
      if (parsed.protocol === 'cloudinary:') {
        fromUrl = {
          cloudName: parsed.hostname,
          apiKey: decodeURIComponent(parsed.username),
          apiSecret: decodeURIComponent(parsed.password)
        };
      }
    } catch {
      // Keep credentials empty; callers return a safe configuration error.
    }
  }
  return {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || fromUrl.cloudName || '',
    apiKey: process.env.CLOUDINARY_API_KEY || fromUrl.apiKey || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || fromUrl.apiSecret || ''
  };
};

const sign = (params, secret) => createHash('sha1')
  .update(Object.keys(params).sort().map(key => key + '=' + params[key]).join('&') + secret)
  .digest('hex');

function expectedResourceType(mimeType) {
  return mimeType.startsWith('image/') ? 'image' : 'raw';
}

// Accept only a secure delivery URL for this exact Cloudinary cloud, resource type,
// and public ID. A hostname suffix check alone would accept attacker-controlled hosts.
function isConfiguredCloudinaryAsset(fileUrl, publicId, mimeType, cloudName) {
  try {
    const url = new URL(fileUrl);
    if (url.protocol !== 'https:' || url.hostname !== 'res.cloudinary.com' ||
        url.port || url.username || url.password || url.search || url.hash) return false;

    const segments = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    const resourceType = expectedResourceType(mimeType);
    if (segments.length < 5 || segments[0] !== cloudName ||
        segments[1] !== resourceType || segments[2] !== 'upload') return false;

    let assetSegments = segments.slice(3);
    if (/^v\\d+$/.test(assetSegments[0] || '')) assetSegments = assetSegments.slice(1);
    if (!assetSegments.length) return false;

    let urlPublicId = assetSegments.join('/');
    // Cloudinary may append a delivery-format extension to image URLs even when
    // the uploaded public_id has no extension.
    if (resourceType === 'image' && !/\\.[a-z0-9]{2,5}$/i.test(publicId)) {
      urlPublicId = urlPublicId.replace(/\\.(?:jpg|jpeg|png|webp|gif|avif)$/i, '');
    }
    return urlPublicId === publicId;
  } catch {
    return false;
  }
}

async function deleteCloudinaryAsset({ publicId, mimeType }) {
  const { cloudName, apiKey, apiSecret } = cloud();
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary storage is not configured; the material was not deleted.');
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const params = { invalidate: true, public_id: publicId, timestamp };
  const signature = sign(params, apiSecret);
  const body = new URLSearchParams({
    public_id: publicId,
    timestamp: String(timestamp),
    invalidate: 'true',
    api_key: apiKey,
    signature
  });
  const resourceType = expectedResourceType(mimeType);
  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/destroy`,
    { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body }
  );
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.result !== 'ok' && result.result !== 'not found') {
    throw new Error('Cloudinary could not delete the stored file; the material record was kept.');
  }
}

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const values = [];
    let where = 'WHERE m.is_published = true';
    if (req.user.role === 'admin') where = 'WHERE true';
    if (req.query.subjectId) {
      values.push(req.query.subjectId);
      where += ' AND m.subject_id=$' + values.length;
    }
    const result = await query(
      `SELECT m.id,m.title,m.description,m.file_url,m.file_name,m.mime_type,m.file_size,m.is_published,m.created_at,s.name AS subject_name,c.name AS chapter_name
       FROM study_materials m JOIN subjects s ON s.id=m.subject_id LEFT JOIN chapters c ON c.id=m.chapter_id ${where}
       ORDER BY m.created_at DESC LIMIT 200`, values
    );
    return res.json({ materials: result.rows });
  } catch (error) { return next(error); }
});

router.post('/upload-signature', requireAdmin, (req, res) => {
  const parsed = z.object({
    fileName: z.string().trim().min(1).max(180),
    mimeType: z.string().min(1).max(120),
    fileSize: z.number().int().positive().max(MAX_BYTES)
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid file details. Maximum file size is 10 MB.' });
  if (!allowed.has(parsed.data.mimeType)) return res.status(415).json({ error: 'Allowed files: PDF, DOCX, PPTX, JPG, PNG and WEBP.' });
  const { cloudName, apiKey, apiSecret } = cloud();
  if (!cloudName || !apiKey || !apiSecret) return res.status(503).json({ error: 'File storage is not configured. Ask the administrator to add Cloudinary environment variables.' });
  const resourceType = expectedResourceType(parsed.data.mimeType);
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'ethioprep/study-materials';
  const publicId = randomUUID() + (resourceType === 'raw' ? '-' + parsed.data.fileName.replace(/[^a-zA-Z0-9._-]/g, '_') : '');
  const params = { folder, public_id: publicId, timestamp };
  return res.json({
    cloudName, apiKey, timestamp, folder, publicId, resourceType,
    signature: sign(params, apiSecret),
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
    maxBytes: MAX_BYTES
  });
});

router.post('/', requireAdmin, async (req, res, next) => {
  try {
    const parsed = z.object({
      title: z.string().trim().min(3).max(180),
      description: z.string().trim().max(1500).optional().default(''),
      subjectId: z.string().uuid(),
      chapterId: z.string().uuid().nullable().optional(),
      fileUrl: z.string().url().max(2000),
      publicId: z.string().min(8).max(300),
      fileName: z.string().trim().min(1).max(180),
      mimeType: z.string().min(1).max(120),
      fileSize: z.number().int().positive().max(MAX_BYTES)
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Please check the material details and file size.' });
    const m = parsed.data;
    if (!allowed.has(m.mimeType)) return res.status(415).json({ error: 'Unsupported file type.' });
    const { cloudName } = cloud();
    if (!cloudName || !isConfiguredCloudinaryAsset(m.fileUrl, m.publicId, m.mimeType, cloudName)) {
      return res.status(400).json({ error: 'The file URL must match the configured Cloudinary account, resource type and public ID.' });
    }
    const subject = await query('SELECT id FROM subjects WHERE id=$1', [m.subjectId]);
    if (!subject.rows[0]) return res.status(404).json({ error: 'Subject not found.' });
    if (m.chapterId) {
      const chapter = await query('SELECT id FROM chapters WHERE id=$1 AND subject_id=$2', [m.chapterId,m.subjectId]);
      if (!chapter.rows[0]) return res.status(400).json({ error: 'The selected chapter does not belong to this subject.' });
    }
    const result = await query(
      `INSERT INTO study_materials (title,description,subject_id,chapter_id,file_url,cloudinary_public_id,file_name,mime_type,file_size,uploaded_by,is_published)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,false)
       RETURNING id,title,description,subject_id,chapter_id,file_url,file_name,mime_type,file_size,is_published,created_at`,
      [m.title,m.description,m.subjectId,m.chapterId || null,m.fileUrl,m.publicId,m.fileName,m.mimeType,m.fileSize,req.user.sub]
    );
    return res.status(201).json({ material: result.rows[0] });
  } catch (error) { return next(error); }
});

router.patch('/:id/publish', requireAdmin, async (req, res, next) => {
  try {
    const parsed = z.object({ published: z.boolean() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'A published boolean is required.' });
    const result = await query('UPDATE study_materials SET is_published=$1 WHERE id=$2 RETURNING id,is_published', [parsed.data.published,req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Material not found.' });
    return res.json({ material: result.rows[0] });
  } catch (error) { return next(error); }
});

router.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    const existing = await query(
      'SELECT id,cloudinary_public_id,mime_type FROM study_materials WHERE id=$1',
      [req.params.id]
    );
    const material = existing.rows[0];
    if (!material) return res.status(404).json({ error: 'Material not found.' });

    // Delete the remote asset first. If Cloudinary fails, preserve the DB record so
    // administrators can retry instead of silently losing the reference.
    await deleteCloudinaryAsset({ publicId: material.cloudinary_public_id, mimeType: material.mime_type });
    const result = await query('DELETE FROM study_materials WHERE id=$1 RETURNING id', [material.id]);
    if (!result.rows[0]) return res.status(409).json({ error: 'The material changed during deletion. Refresh and try again.' });
    return res.json({ deleted: true, cloudinaryDeleted: true });
  } catch (error) {
    if (error.message?.startsWith('Cloudinary')) return res.status(502).json({ error: error.message });
    return next(error);
  }
});

export { isConfiguredCloudinaryAsset };
export default router;
