import express, { type Request, type Response } from 'express';
import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import {
  analyzeCivicImage,
  analyzeDemoSample,
  evaluateSemanticSimilarity,
  generateAdvisoryCityInsights,
  structureVoiceTranscript,
} from './server/geminiService.ts';
import {
  createRateLimiter,
  requireVerifiedAuth,
  securityHeadersMiddleware,
  type AuthenticatedRequest,
} from './server/security.ts';

dotenv.config();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(securityHeadersMiddleware);
app.use(express.json({ limit: '7mb' }));

const globalApiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 90,
  keyFn: (req) => req.ip || 'unknown',
});

const aiUserLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 20,
  keyFn: (req) => (req as AuthenticatedRequest).authUser?.uid || req.ip || 'anon',
});

const demoLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 15,
  keyFn: (req) => `demo:${req.ip || 'anon'}`,
});

app.use('/api', globalApiLimiter);

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'civicpulse-api' });
});

// Public interactive demo endpoint restricted strictly to 3 allowlisted local sample images
const DemoAnalyzeSchema = z.object({
  sampleId: z.enum(['pothole', 'garbage', 'streetlight']),
});

app.post('/api/ai/demo-analyze', demoLimiter, async (req: Request, res: Response) => {
  const parsed = DemoAnalyzeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid sample selection.' });
    return;
  }
  try {
    const analysis = await analyzeDemoSample(parsed.data.sampleId);
    res.json({
      analysis,
      advisoryNotice: 'AI analysis is an advisory observation. Citizens review and confirm details before filing.',
    });
  } catch (err) {
    handleAiError(err, res);
  }
});

// Authenticated Vision Analysis
const AnalyzeImageSchema = z.object({
  base64Data: z.string().min(16).max(7_000_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  userHint: z.string().max(300).optional(),
});

app.post(
  '/api/ai/analyze-image',
  requireVerifiedAuth,
  aiUserLimiter,
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = AnalyzeImageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid image payload or unsupported MIME type.' });
      return;
    }
    try {
      const analysis = await analyzeCivicImage(parsed.data);
      res.json({
        analysis,
        advisoryNotice: 'AI analysis is an advisory observation. Review and edit fields before submitting.',
      });
    } catch (err) {
      handleAiError(err, res);
    }
  }
);

// Authenticated Multilingual Voice Structuring (Hindi & English)
const VoiceStructureSchema = z.object({
  transcript: z.string().min(4).max(1000),
  language: z.enum(['en', 'hi']),
});

app.post(
  '/api/ai/voice-structure',
  requireVerifiedAuth,
  aiUserLimiter,
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = VoiceStructureSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid voice transcript (4–1000 characters).' });
      return;
    }
    try {
      const result = await structureVoiceTranscript(parsed.data);
      res.json(result);
    } catch (err) {
      handleAiError(err, res);
    }
  }
);

// Authenticated Duplicate Semantic Similarity Helper
const SimilaritySchema = z.object({
  candidateTitle: z.string().min(3).max(140),
  candidateDescription: z.string().min(3).max(800),
  candidates: z
    .array(
      z.object({
        complaintId: z.string().min(1).max(128),
        title: z.string().min(1).max(140),
        category: z.string().min(1).max(64),
        ward: z.string().min(1).max(80),
      })
    )
    .min(1)
    .max(5),
});

app.post(
  '/api/ai/similarity',
  requireVerifiedAuth,
  aiUserLimiter,
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = SimilaritySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid similarity comparison payload.' });
      return;
    }
    try {
      const result = await evaluateSemanticSimilarity(parsed.data);
      res.json(result);
    } catch (err) {
      handleAiError(err, res);
    }
  }
);

// Authenticated Predictive City Intelligence Advisory (requires >= 5 historical records)
const CityInsightsSchema = z.object({
  sampleSize: z.number().int().min(0).max(10000),
  hotspots: z
    .array(
      z.object({
        ward: z.string().min(1).max(80),
        topCategoryLabel: z.string().min(1).max(80),
        incidentCount: z.number().int().min(0),
        unresolvedCount: z.number().int().min(0),
      })
    )
    .max(10),
  slowestDepartments: z
    .array(
      z.object({
        name: z.string().min(1).max(100),
        avgHours: z.number().min(0),
        slaHours: z.number().min(1),
        openCount: z.number().int().min(0),
      })
    )
    .max(8),
});

app.post(
  '/api/ai/city-insights',
  requireVerifiedAuth,
  aiUserLimiter,
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = CityInsightsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid city intelligence payload.' });
      return;
    }
    if (parsed.data.sampleSize < 5) {
      res.status(422).json({
        error: 'Insufficient historical data (minimum 5 records required) to generate predictive insights.',
        insufficientData: true,
      });
      return;
    }
    try {
      const insights = await generateAdvisoryCityInsights(parsed.data);
      res.json({
        ...insights,
        advisoryForecast: true,
        sampleSize: parsed.data.sampleSize,
      });
    } catch (err) {
      handleAiError(err, res);
    }
  }
);

function handleAiError(err: unknown, res: Response): void {
  const msg = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
  if (msg.startsWith('INVALID_IMAGE:')) {
    res.status(400).json({ error: msg.slice('INVALID_IMAGE:'.length) });
    return;
  }
  if (msg === 'TRANSCRIPT_TOO_SHORT') {
    res.status(400).json({ error: 'Spoken transcript is too short to structure.' });
    return;
  }
  if (msg === 'GEMINI_API_KEY_MISSING') {
    res.status(503).json({
      error: 'Gemini AI service is not configured yet. You can continue with manual entry.',
      code: 'AI_UNAVAILABLE',
    });
    return;
  }
  res.status(502).json({
    error: 'AI analysis could not be completed right now. Please review or enter details manually.',
    code: 'AI_UPSTREAM_ERROR',
  });
}

async function startServer() {
  const PORT = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CivicPulse server listening on port ${PORT}`);
  });
}

startServer();
