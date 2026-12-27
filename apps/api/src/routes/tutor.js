import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const schema = z.object({
  message: z.string().trim().min(1).max(2000),
  language: z.enum(['en','om','am']).default('en')
});

router.post('/chat', requireAuth, async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Message must be between 1 and 2,000 characters and use a supported language.' });
  const { message, language } = parsed.data;
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) {
    const responses = {
      en: 'AI tutoring is not connected yet. You can continue using the question bank and examination practice while the administrator configures the AI provider.',
      om: 'AI Tutor ammaaf hin walqabanne. Yeroo bulchaan AI provider qopheessutti, gaaffilee shaakalaa fi qormaata itti fufuu dandeessa.',
      am: 'የAI አስተማሪ ገና አልተገናኘም። አስተዳዳሪው እስኪያዘጋጅ ድረስ የልምምድ ጥያቄዎችን እና ፈተናዎችን ይጠቀሙ።'
    };
    return res.json({ reply: responses[language], mode: 'setup-required' });
  }
  const baseUrl = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env.AI_MODEL || 'gpt-4o-mini';
  const languageNames = { en: 'English', om: 'Afaan Oromoo', am: 'Amharic' };
  try {
    const upstream = await fetch(baseUrl + '/chat/completions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        temperature: 0.35,
        max_tokens: 900,
        messages: [
          { role: 'system', content: 'You are EthioPrep AI, a careful Grade 12 Ethiopian university entrance examination tutor. Explain concepts step by step, use clear examples, ask one short check-for-understanding question, and never claim generated practice questions are official past exam questions. Reply in ' + languageNames[language] + '. If uncertain, say so.' },
          { role: 'user', content: message }
        ]
      }),
      signal: AbortSignal.timeout(25000)
    });
    if (!upstream.ok) {
      console.error('AI provider returned HTTP', upstream.status);
      return res.status(502).json({ error: 'The AI tutor provider is temporarily unavailable. Please try again.' });
    }
    const payload = await upstream.json();
    const reply = payload?.choices?.[0]?.message?.content;
    if (typeof reply !== 'string' || !reply.trim()) return res.status(502).json({ error: 'The AI tutor returned an empty response.' });
    return res.json({ reply: reply.trim(), mode: 'provider', model });
  } catch (error) {
    console.error('AI tutor request failed:', error.name || 'Error');
    return res.status(502).json({ error: 'The AI tutor could not be reached. Please try again later.' });
  }
});

export default router;
