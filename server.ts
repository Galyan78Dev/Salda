import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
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

function extractCleanAiError(error: unknown): string {
  const fallback = 'No se pudo conectar con el servicio de IA en este momento. Intenta de nuevo en unos segundos.';
  if (!(error instanceof Error)) return fallback;
  const raw = error.message || '';
  let detail = raw;
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) {
      detail = String(parsed.error.message);
    }
  } catch {
    const match = raw.match(/"message"\s*:\s*"([^"]+)"/);
    if (match?.[1]) {
      detail = match[1];
    }
  }
  const lower = detail.toLowerCase();
  if (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('429') ||
    lower.includes('resource_exhausted')
  ) {
    return 'El servicio gratuito de IA tiene alta demanda temporal. Vuelve a intentarlo en unos segundos.';
  }
  if (lower.includes('api key') || lower.includes('permission') || lower.includes('401') || lower.includes('403')) {
    return 'La clave de Gemini no es válida o no tiene permisos activos.';
  }
  return detail.length > 180 ? fallback : detail || fallback;
}

function isTransientAiError(error: unknown): boolean {
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('429') ||
    msg.includes('unavailable') ||
    msg.includes('resource_exhausted') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('deadline') ||
    msg.includes('timeout')
  );
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithRetryFallback(
  ai: GoogleGenAI,
  params: {
    contents: string;
    config?: Record<string, unknown>;
  }
) {
  const attempts: Array<{ model: string; waitMs: number; dropThinking?: boolean }> = [
    { model: 'gemini-4-hydrogen', waitMs: 0 },
    { model: 'gemini-4-hydrogen', waitMs: 1200 },
    { model: 'gemini-3.5-flash-lite', waitMs: 600, dropThinking: true },
  ];

  let lastError: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    if (attempt.waitMs > 0) {
      await sleep(attempt.waitMs);
    }
    try {
      const nextConfig = { ...(params.config ?? {}) };
      if (attempt.dropThinking) {
        delete nextConfig.thinkingConfig;
      }
      return await ai.models.generateContent({
        model: attempt.model,
        contents: params.contents,
        config: nextConfig,
      });
    } catch (error) {
      lastError = error;
      if (!isTransientAiError(error)) {
        throw error;
      }
    }
  }
  throw lastError;
}

interface CachedBcvRate {
  rate: number;
  eurRate: number;
  parallelRate: number;
  usdtRate: number;
  source: string;
  updatedAt: string;
  isLive: boolean;
  fetchedAtMs: number;
}

let bcvCache: CachedBcvRate | null = null;
const BCV_CACHE_TTL_MS = 15 * 60 * 1000;

async function fetchJsonWithTimeout(url: string, timeoutMs = 4500): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function resolveOfficialBcvRate(): Promise<CachedBcvRate> {
  const now = Date.now();
  if (bcvCache && now - bcvCache.fetchedAtMs < BCV_CACHE_TTL_MS) {
    return bcvCache;
  }

  let usdRate = 0;
  let eurRate = 0;
  let parallelRate = 0;
  let source = 'BCV Oficial (dolarapi)';
  let updatedAt = new Date().toISOString();

  const [usdRes, eurRes, parRes] = await Promise.allSettled([
    fetchJsonWithTimeout('https://ve.dolarapi.com/v1/dolares/oficial'),
    fetchJsonWithTimeout('https://ve.dolarapi.com/v1/euros/oficial'),
    fetchJsonWithTimeout('https://ve.dolarapi.com/v1/dolares/paralelo'),
  ]);

  if (usdRes.status === 'fulfilled') {
    const data = usdRes.value as { promedio?: number; fechaActualizacion?: string };
    const r = Number(data?.promedio);
    if (Number.isFinite(r) && r > 1) {
      usdRate = Math.round(r * 100) / 100;
      updatedAt = data?.fechaActualizacion || updatedAt;
    }
  }

  if (eurRes.status === 'fulfilled') {
    const data = eurRes.value as { promedio?: number };
    const r = Number(data?.promedio);
    if (Number.isFinite(r) && r > 1) {
      eurRate = Math.round(r * 100) / 100;
    }
  }

  if (parRes.status === 'fulfilled') {
    const data = parRes.value as { promedio?: number };
    const r = Number(data?.promedio);
    if (Number.isFinite(r) && r > 1) {
      parallelRate = Math.round(r * 100) / 100;
    }
  }

  if (usdRate <= 1) {
    try {
      const data = (await fetchJsonWithTimeout(
        'https://pydolarve.org/api/v1/dollar?page=bcv'
      )) as {
        monitors?: {
          usd?: { price?: number; last_update?: string };
          bcv?: { price?: number; last_update?: string };
        };
        price?: number;
      };
      const rawRate = Number(
        data?.monitors?.usd?.price ?? data?.monitors?.bcv?.price ?? data?.price
      );
      if (Number.isFinite(rawRate) && rawRate > 1) {
        usdRate = Math.round(rawRate * 100) / 100;
        source = 'BCV Oficial (pydolarve)';
        updatedAt =
          data?.monitors?.usd?.last_update ??
          data?.monitors?.bcv?.last_update ??
          updatedAt;
      }
    } catch {
      // Fallback below
    }
  }

  if (usdRate > 1) {
    const resolvedEur = eurRate > 1 ? eurRate : Math.round(usdRate * 1.085 * 100) / 100;
    const resolvedParallel =
      parallelRate > 1 ? parallelRate : Math.round(usdRate * 1.15 * 100) / 100;
    bcvCache = {
      rate: usdRate,
      eurRate: resolvedEur,
      parallelRate: resolvedParallel,
      usdtRate: resolvedParallel,
      source,
      updatedAt,
      isLive: true,
      fetchedAtMs: now,
    };
    return bcvCache;
  }

  if (bcvCache) {
    return { ...bcvCache, isLive: false };
  }

  return {
    rate: 52,
    eurRate: 56.5,
    parallelRate: 60,
    usdtRate: 59.5,
    source: 'Tasa de respaldo local',
    updatedAt: new Date().toISOString(),
    isLive: false,
    fetchedAtMs: now,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/bcv-rate', async (req, res) => {
    if (req.query.refresh === '1') {
      bcvCache = null;
    }
    const info = await resolveOfficialBcvRate();
    res.json({
      rate: info.rate,
      eurRate: info.eurRate,
      parallelRate: info.parallelRate,
      usdtRate: info.usdtRate,
      source: info.source,
      updatedAt: info.updatedAt,
      isLive: info.isLive,
    });
  });

  app.post('/api/ai/analyze', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'No se detectó la clave de Gemini en el servidor. Configura GEMINI_API_KEY en Settings > Secrets para activar el asesor IA.',
        });
        return;
      }

      const {
        debts = [],
        accounts = [],
        paydays = [],
        strategy = 'avalancha',
        monthlyExtraBudget = 0,
        alertDaysBefore = 3,
        exchangeRate = 52,
        today = new Date().toISOString().slice(0, 10),
      } = req.body ?? {};

      const prompt = `Eres un asesor financiero personal experto en organización de deudas (Cashea, Krece, UBII, tarjetas de crédito, apps personalizadas y préstamos en Bs y USD) en Venezuela y Latinoamérica.
Analiza el estado financiero actual del usuario (fecha actual: ${today}, tasa BCV actual: Bs ${Number(exchangeRate).toFixed(2)}/$) y genera un plan claro en español, práctico y accionable en 1 toque.

Estrategia elegida: ${strategy === 'avalancha' ? 'Avalancha (mayor interés primero)' : 'Bola de nieve (menor saldo primero)'}
Presupuesto extra mensual disponible para acelerar pagos: $${Number(monthlyExtraBudget).toFixed(2)}
Días de anticipación deseados para recordatorios: ${Number(alertDaysBefore)} días

Deudas registradas (cada una tiene "id", "title", "currency", "installmentAmount", "remainingAmount", "linkedAccountId"):
${JSON.stringify(debts, null, 2)}

Cuentas y tarjetas de crédito:
${JSON.stringify(accounts, null, 2)}

Días de cobro configurados:
${JSON.stringify(paydays, null, 2)}

Instrucciones:
1. En "summary", resume en 2-3 frases concretas la prioridad inmediata, el riesgo de mora si existe y cómo alinear las cuotas con los próximos días de cobro.
2. En "recommendedOrder", lista los nombres exactos de las deudas activas en el orden óptimo de pago.
3. En "reminders", genera entre 2 y 4 recordatorios ejecutables en 1 toque con fechas exactas (YYYY-MM-DD), urgencia ("alta", "media" o "baja"), "debtId" (el "id" exacto de la deuda activa), "accountId" (el "id" de la cuenta recomendada), "suggestedAmountUsd" (monto en USD de la cuota recomendada) y "advice" explicando qué cuenta o cobro usar.
4. En "actionTips", entrega 3 consejos directos basados en los montos reales (por ejemplo, evitar intereses de tarjeta o aprovechar cuotas 0% de Cashea sin caer en mora).`;

      const response = await generateWithRetryFallback(ai, {
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              recommendedOrder: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              reminders: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    dueDate: { type: Type.STRING },
                    urgency: { type: Type.STRING },
                    advice: { type: Type.STRING },
                    debtId: { type: Type.STRING },
                    accountId: { type: Type.STRING },
                    suggestedAmountUsd: { type: Type.NUMBER },
                  },
                  required: ['title', 'dueDate', 'urgency', 'advice'],
                },
              },
              actionTips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['summary', 'recommendedOrder', 'reminders', 'actionTips'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json({
        ...parsed,
        generatedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Gemini analyze error:', error);
      res.status(502).json({
        error: extractCleanAiError(error),
      });
    }
  });

  app.post('/api/ai/ask', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'No se detectó la clave de Gemini en el servidor. Configura GEMINI_API_KEY en Settings > Secrets.',
        });
        return;
      }

      const { question, context } = req.body ?? {};
      if (!question || typeof question !== 'string' || !question.trim()) {
        res.status(400).json({ error: 'Escribe una pregunta válida para el asesor.' });
        return;
      }

      const response = await generateWithRetryFallback(ai, {
        contents: `Contexto financiero actual del usuario:\n${JSON.stringify(context ?? {})}\n\nPregunta del usuario: ${question.trim()}`,
        config: {
          systemInstruction:
            'Responde en español, de forma directa y concisa (máximo 120 palabras), usando únicamente los datos reales proporcionados del usuario.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      res.json({ answer: (response.text ?? '').trim() });
    } catch (error) {
      console.error('Gemini ask error:', error);
      res.status(502).json({ error: extractCleanAiError(error) });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    // Vite 8 injects /@vite/client with an unconditional WebSocket transport even when
    // hmr/ws are false in middlewareMode. Swapping the WebSocket transport for a no-op
    // async transport prevents both "WebSocket closed without opened." and
    // "SendBeforeConnectError" (from vite-plugin-pwa dev SW registration) while keeping
    // updateStyle, removeStyle, injectQuery, createHotContext, and ErrorOverlay intact.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          return next();
        }
        const noopTransport =
          'const transport = { connect: async () => {}, disconnect: async () => {}, send: async () => {}, invoke: async () => undefined };';
        const patched = result.code.replace(
          /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
          noopTransport
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Salda server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
