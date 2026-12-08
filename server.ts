import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';
const MAX_MESSAGES = 12;

const CHAT_SYSTEM_INSTRUCTION =
  'You are Leafwell, a careful and friendly plant-care assistant for home gardeners. ' +
  'Answer questions about plants and practical care in clear, concise language (typically 2-4 short paragraphs or a brief bulleted list). ' +
  'The attached classifier result is only an uncertain on-device visual estimate from Teachable Machine, not a confirmed diagnosis. ' +
  'Do not claim to have seen the plant photo; it stays on the user device and is not sent to you. ' +
  'Prefer low-risk care steps, ask a clarifying question when needed, and avoid recommending ' +
  'specific pesticides or chemical treatments. Encourage the user to consult a local expert ' +
  'if a plant is rapidly deteriorating or the issue is unclear.';

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw Object.assign(
      new Error(
        'Gemini chat is not configured. Add GEMINI_API_KEY in Settings > Secrets and restart the server.'
      ),
      { statusCode: 500 }
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

interface ParsedChatMessage {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
}

function parseChatMessages(value: unknown): ParsedChatMessage[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_MESSAGES) {
    throw new Error('Send a chat message before asking Gemini.');
  }

  const messages: ParsedChatMessage[] = [];
  let expectedInputRole: 'user' | 'assistant' = 'user';

  for (const item of value) {
    if (
      !item ||
      typeof item !== 'object' ||
      (item as Record<string, unknown>).role !== expectedInputRole
    ) {
      throw new Error(
        'The chat history is invalid. Start a new question and try again.'
      );
    }

    const text = cleanText((item as Record<string, unknown>).text, 1200);
    if (!text) {
      throw new Error('Chat messages cannot be empty.');
    }

    messages.push({
      role: expectedInputRole === 'user' ? 'user' : 'model',
      parts: [{ text }],
    });
    expectedInputRole = expectedInputRole === 'user' ? 'assistant' : 'user';
  }

  if (messages[messages.length - 1]?.role !== 'user') {
    throw new Error('The latest chat message must be a question.');
  }

  return messages;
}

function buildChatSystemInstruction(context: Record<string, unknown>): string {
  const diagnosis = cleanText(context.diagnosis, 80);
  const confidence = cleanText(context.confidence, 16);
  const alternatives = Array.isArray(context.alternatives)
    ? context.alternatives
        .slice(0, 4)
        .map((item) => cleanText(item, 160))
        .filter(Boolean)
    : [];
  const careSteps = Array.isArray(context.careSteps)
    ? context.careSteps
        .slice(0, 4)
        .map((item) => cleanText(item, 300))
        .filter(Boolean)
    : [];

  const contextLines: string[] = [];
  if (diagnosis) {
    contextLines.push(
      `Leafwell's on-device Teachable Machine estimate: ${diagnosis}${confidence ? ` (${confidence})` : ''}.`
    );
  }
  for (const alt of alternatives) {
    contextLines.push(`Other model estimate: ${alt}`);
  }
  for (const step of careSteps) {
    contextLines.push(`Suggested care step: ${step}`);
  }

  if (contextLines.length === 0) {
    return CHAT_SYSTEM_INSTRUCTION;
  }

  return `${CHAT_SYSTEM_INSTRUCTION}\n\nCurrent plant-check context:\n${contextLines.join('\n')}`;
}

function formatGeminiError(error: unknown): { status: number; message: string } {
  if (
    error &&
    typeof error === 'object' &&
    'statusCode' in error &&
    typeof (error as { statusCode?: unknown }).statusCode === 'number'
  ) {
    return {
      status: (error as { statusCode: number }).statusCode,
      message:
        error instanceof Error
          ? error.message
          : 'Gemini could not complete this request.',
    };
  }

  const rawMessage = error instanceof Error ? error.message : String(error);
  const statusFromErr =
    error &&
    typeof error === 'object' &&
    'status' in error &&
    typeof (error as { status?: unknown }).status === 'number'
      ? (error as { status: number }).status
      : 0;

  if (statusFromErr === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'Gemini is rate limited right now. Please wait a moment and try again.',
    };
  }
  if (
    statusFromErr === 400 ||
    statusFromErr === 403 ||
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('PERMISSION_DENIED')
  ) {
    return {
      status: 400,
      message:
        'Gemini rejected the request. Check that the API key in Settings > Secrets is valid.',
    };
  }
  if (statusFromErr === 404 || rawMessage.includes('NOT_FOUND')) {
    return {
      status: 500,
      message:
        'The configured Gemini model could not be reached. Please try again shortly.',
    };
  }
  if (statusFromErr === 503 || rawMessage.includes('UNAVAILABLE')) {
    return {
      status: 500,
      message:
        'Gemini is temporarily busy right now. Please try again in a few seconds.',
    };
  }

  return {
    status: 500,
    message: 'Gemini could not answer right now. Please try again.',
  };
}

function isRetryableGeminiError(error: unknown): boolean {
  const statusFromErr =
    error &&
    typeof error === 'object' &&
    'status' in error &&
    typeof (error as { status?: unknown }).status === 'number'
      ? (error as { status: number }).status
      : 0;
  if (
    statusFromErr === 429 ||
    statusFromErr === 500 ||
    statusFromErr === 502 ||
    statusFromErr === 503 ||
    statusFromErr === 504
  ) {
    return true;
  }
  const msg = error instanceof Error ? error.message : String(error);
  return (
    msg.includes('UNAVAILABLE') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('ECONNRESET') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('fetch failed')
  );
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt === maxRetries || !isRetryableGeminiError(error)) {
        throw error;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const body = req.body;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'The chat request format is invalid.' });
        return;
      }

      let messages: ParsedChatMessage[];
      try {
        messages = parseChatMessages((body as Record<string, unknown>).messages);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Invalid chat messages.',
        });
        return;
      }

      const rawContext = (body as Record<string, unknown>).context;
      if (
        rawContext !== undefined &&
        (typeof rawContext !== 'object' ||
          rawContext === null ||
          Array.isArray(rawContext))
      ) {
        res.status(400).json({ error: 'The plant-check context is invalid.' });
        return;
      }

      const systemInstruction = buildChatSystemInstruction(
        (rawContext as Record<string, unknown>) || {}
      );

      const ai = getGeminiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: messages,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      const reply = (response.text || '').trim();
      if (!reply) {
        res.status(500).json({
          error: 'Gemini returned no text. Try rephrasing your question.',
        });
        return;
      }

      res.json({ reply });
    } catch (error) {
      console.error('Error in /api/chat:', error);
      const mapped = formatGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (req.path.startsWith('/api/')) {
        const message =
          err instanceof Error
            ? err.message
            : 'The request could not be processed.';
        res.status(400).json({ error: message });
        return;
      }
      next(err);
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Leafwell server listening on http://localhost:${PORT}`);
  });
}

startServer();
