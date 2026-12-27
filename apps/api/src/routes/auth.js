import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { pool, query } from '../db.js';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(72)
});
const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1).max(72) });
const REFRESH_COOKIE = 'ethioprep_refresh';
const cookieOptions = {
  httpOnly: true,
  secure: config.nodeEnv === 'production',
  sameSite: 'lax',
  path: '/api/auth'
};

function hashToken(value) {
  return createHash('sha256').update(value).digest('hex');
}

function readRefreshCookie(req) {
  const cookieHeader = req.headers.cookie || '';
  const entry = cookieHeader.split(';').map(value => value.trim()).find(value => value.startsWith(REFRESH_COOKIE + '='));
  if (!entry) return '';
  try { return decodeURIComponent(entry.slice(REFRESH_COOKIE.length + 1)); } catch { return ''; }
}

function issueToken(user) {
  if (!config.jwtSecret) throw new Error('JWT_SECRET is not configured.');
  return jwt.sign({ sub: String(user.id), role: user.role, name: user.name }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

function setRefreshCookie(res, rawToken) {
  res.cookie(REFRESH_COOKIE, rawToken, {
    ...cookieOptions,
    maxAge: config.refreshTokenDays * 24 * 60 * 60 * 1000
  });
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, cookieOptions);
}

async function createSession(user, res) {
  const rawToken = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + config.refreshTokenDays * 24 * 60 * 60 * 1000);
  await query(
    'INSERT INTO user_sessions (user_id,refresh_token_hash,expires_at) VALUES ($1,$2,$3)',
    [user.id, hashToken(rawToken), expiresAt]
  );
  setRefreshCookie(res, rawToken);
  return issueToken(user);
}

router.post('/register', async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Please provide a valid name, email and password (8+ characters).' });
    const { name, email, password } = parsed.data;
    const passwordHash = await bcrypt.hash(password, 12);
    const result = await query(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email, role',
      [name, email.toLowerCase(), passwordHash]
    );
    const user = result.rows[0];
    const token = await createSession(user, res);
    return res.status(201).json({ token, user });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'An account with this email already exists.' });
    return next(error);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Enter a valid email and password.' });
    const result = await query('SELECT id, name, email, role, password_hash FROM users WHERE email = $1', [parsed.data.email.toLowerCase()]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(parsed.data.password, user.password_hash))) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }
    const { password_hash: _, ...safeUser } = user;
    const token = await createSession(safeUser, res);
    return res.json({ token, user: safeUser });
  } catch (error) { return next(error); }
});

// Exchange a still-valid legacy bearer token for a revocable refresh-cookie session.
router.post('/upgrade', requireAuth, async (req, res, next) => {
  try {
    const result = await query('SELECT id,name,email,role FROM users WHERE id=$1', [req.user.sub]);
    if (!result.rows[0]) return res.status(401).json({ error: 'Account not found.' });
    const user = result.rows[0];
    const token = await createSession(user, res);
    return res.json({ token, user });
  } catch (error) { return next(error); }
});

router.post('/refresh', async (req, res, next) => {
  const rawToken = readRefreshCookie(req);
  if (!rawToken || !pool) {
    clearRefreshCookie(res);
    return res.status(401).json({ error: 'A valid session is required.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const found = await client.query(
      `SELECT s.id AS session_id,u.id,u.name,u.email,u.role
       FROM user_sessions s JOIN users u ON u.id=s.user_id
       WHERE s.refresh_token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>NOW()
       FOR UPDATE OF s`,
      [hashToken(rawToken)]
    );
    if (!found.rows[0]) {
      await client.query('ROLLBACK');
      clearRefreshCookie(res);
      return res.status(401).json({ error: 'Session expired. Please sign in again.' });
    }

    const user = found.rows[0];
    await client.query('UPDATE user_sessions SET revoked_at=NOW(),last_used_at=NOW() WHERE id=$1', [user.session_id]);
    const nextRawToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + config.refreshTokenDays * 24 * 60 * 60 * 1000);
    await client.query(
      'INSERT INTO user_sessions (user_id,refresh_token_hash,expires_at) VALUES ($1,$2,$3)',
      [user.id, hashToken(nextRawToken), expiresAt]
    );
    await client.query('COMMIT');
    setRefreshCookie(res, nextRawToken);
    const safeUser = { id: user.id, name: user.name, email: user.email, role: user.role };
    return res.json({ token: issueToken(safeUser), user: safeUser });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    return next(error);
  } finally {
    client.release();
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const rawToken = readRefreshCookie(req);
    if (rawToken) await query('UPDATE user_sessions SET revoked_at=NOW() WHERE refresh_token_hash=$1 AND revoked_at IS NULL', [hashToken(rawToken)]);
    clearRefreshCookie(res);
    return res.status(204).end();
  } catch (error) { return next(error); }
});


router.post('/password-reset/request', async (req, res, next) => {
  try {
    const parsed = z.object({ email: z.string().trim().email().max(160) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (!config.resendApiKey || !config.emailFrom || !config.webAppUrl) {
      return res.status(503).json({ error: 'Password reset email is not configured yet.' });
    }

    const result = await query('SELECT id,email FROM users WHERE email=$1', [parsed.data.email.toLowerCase()]);
    const user = result.rows[0];
    if (user) {
      const rawToken = randomBytes(32).toString('base64url');
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await query(
        'INSERT INTO password_reset_tokens (user_id,token_hash,expires_at) VALUES ($1,$2,$3)',
        [user.id, hashToken(rawToken), expiresAt]
      );
      const baseUrl = config.webAppUrl.split(',')[0].trim().replace(/\/$/, '');
      const resetUrl = baseUrl + '/?resetToken=' + encodeURIComponent(rawToken);
      try {
        const sent = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + config.resendApiKey,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            from: config.emailFrom,
            to: [user.email],
            subject: 'Reset your EthioPrep AI password',
            html: `<p>We received a request to reset your EthioPrep AI password.</p><p><a href="${resetUrl}">Choose a new password</a></p><p>This link expires in 30 minutes and can be used once. If you did not request this, ignore this email.</p>`
          })
        });
        if (!sent.ok) {
          await query('UPDATE password_reset_tokens SET used_at=NOW() WHERE token_hash=$1', [hashToken(rawToken)]);
          console.error('Password reset email provider returned status:', sent.status);
        }
      } catch (emailError) {
        await query('UPDATE password_reset_tokens SET used_at=NOW() WHERE token_hash=$1', [hashToken(rawToken)]);
        console.error('Password reset email delivery failed:', emailError.message);
      }
    }
    return res.status(202).json({ message: 'If an account exists for that email, a password reset link will be sent.' });
  } catch (error) { return next(error); }
});

router.post('/password-reset/confirm', async (req, res, next) => {
  const parsed = z.object({
    token: z.string().min(30).max(200),
    password: z.string().min(8).max(72)
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'The reset link or new password is invalid.' });
  if (!pool) return res.status(503).json({ error: 'Password reset is temporarily unavailable.' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const found = await client.query(
      'SELECT id,user_id FROM password_reset_tokens WHERE token_hash=$1 AND used_at IS NULL AND expires_at>NOW() FOR UPDATE',
      [hashToken(parsed.data.token)]
    );
    if (!found.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'This password reset link is invalid or has expired.' });
    }
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    await client.query('UPDATE users SET password_hash=$1 WHERE id=$2', [passwordHash, found.rows[0].user_id]);
    await client.query('UPDATE password_reset_tokens SET used_at=NOW() WHERE id=$1', [found.rows[0].id]);
    await client.query('UPDATE user_sessions SET revoked_at=NOW() WHERE user_id=$1 AND revoked_at IS NULL', [found.rows[0].user_id]);
    await client.query('COMMIT');
    clearRefreshCookie(res);
    return res.json({ message: 'Password updated. Please sign in again.' });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    return next(error);
  } finally {
    client.release();
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const result = await query('SELECT id, name, email, role, created_at FROM users WHERE id = $1', [req.user.sub]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Account not found.' });
    return res.json({ user: result.rows[0] });
  } catch (error) { return next(error); }
});

export default router;
