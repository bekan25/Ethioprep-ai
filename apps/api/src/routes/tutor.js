import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Safe baseline: deterministic tutoring response until a provider is configured.
router.post('/chat', requireAuth, async (req, res) => {
  const message = String(req.body?.message || '').trim();
  const language = ['en', 'om', 'am'].includes(req.body?.language) ? req.body.language : 'en';
  if (!message || message.length > 2000) return res.status(400).json({ error: 'Message must be between 1 and 2,000 characters.' });
  if (!process.env.AI_API_KEY) {
    const responses = {
      en: 'AI tutoring is not connected yet. I can still help you study: break the question into smaller parts, identify the key concept, and try one step at a time. The AI provider will be enabled after secure credentials are configured.',
      om: 'AI Tutor ammaaf hin walqabanne. Haa ta’u malee, gaaffii kee kutaa xixiqqaatti qoodi, yaada ijoo adda baasi, tarkaanfii tokko tokkoon yaali. AI yeroo API key nageenyaan qophaa’u ni banama.',
      am: 'የAI አስተማሪ ገና አልተገናኘም። ጥያቄዎን ወደ ትንንሽ ክፍሎች ይከፋፍሉ፣ ዋናውን ሀሳብ ይለዩ።'
    };
    return res.json({ reply: responses[language], mode: 'setup-required' });
  }
  return res.status(501).json({ error: 'An AI provider adapter must be configured and tested before this endpoint can generate answers.' });
});

export default router;
