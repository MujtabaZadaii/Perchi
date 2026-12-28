import {
  CITIES,
  NUMBER_WORDS,
  canonicalizeText,
  derivableAmounts,
  normalizePhone,
  paymentCues,
  type Draft,
  type PaymentKind,
} from './order';

/**
 * Free on-device AI assist. No hosted API, no key, no spending:
 *  1. Chrome Prompt API (Gemini Nano) when the browser already has it.
 *  2. Transformers.js + Qwen3-0.6B (q4f16, WebGPU) only after the user
 *     explicitly opts in to the ~580 MB download.
 * Rules always run first and instantly; AI only fills missing fields, and
 * every AI field is validated against the customer's own words before use.
 */

export interface AiFields {
  name?: string;
  phone?: string;
  city?: string;
  address?: string;
  items?: string;
  qty?: number;
  amount?: number;
  advance?: number;
  payment?: PaymentKind;
}

export const TRANSFORMERS_CDN_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.0';
export const TRANSFORMERS_MODEL_ID = 'onnx-community/Qwen3-0.6B-ONNX';
export const TRANSFORMERS_MODEL_SIZE = '~580 MB';

export const AI_JSON_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: ['string', 'null'] },
    phone: { type: ['string', 'null'] },
    city: { type: ['string', 'null'] },
    address: { type: ['string', 'null'] },
    items: { type: ['string', 'null'] },
    qty: { type: ['number', 'null'] },
    amount: { type: ['number', 'null'] },
    advance: { type: ['number', 'null'] },
    payment: { type: ['string', 'null'], enum: ['COD', 'Advance', 'Paid', null] },
  },
  required: ['name', 'phone', 'city', 'address', 'items', 'qty', 'amount', 'advance', 'payment'],
  additionalProperties: false,
} as const;

const SYSTEM_PROMPT = [
  'You extract one shop order from a customer chat message written in English or Roman Urdu.',
  'Return JSON only, with keys: name, phone, city, address, items, qty, amount, advance, payment.',
  'Use null for anything not explicitly present. Never invent a phone number, amount, name or address.',
  'Amounts are in Pakistani rupees: hazar = 1000, lakh = 100000, sau = 100.',
  '"2000 hazar" means 2000 (the unit is repeated). "do hazar" = 2000, "dhai hazar" = 2500,',
  '"dedh hazar" = 1500, "sawa lakh" = 125000, "paune do hazar" = 1750, "bayana" is advance paid,',
  '"baqi" is the remaining amount. amount is the order total; advance is money already sent.',
  'payment is "COD" only if cash on delivery is stated, "Advance" only if advance/bayana/JazzCash/Easypaisa is stated,',
  '"Paid" only if full payment is stated, otherwise null.',
  "Copy name, city, address and items using the customer's own words.",
].join(' ');

export function buildAiMessages(
  text: string,
  missing: string[],
): { role: string; content: string }[] {
  const focus = missing.length ? ` Fields still missing: ${missing.join(', ')}.` : '';
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: `Customer message:\n"""\n${text}\n"""${focus}\nReturn the JSON object only. /no_think`,
    },
  ];
}

export function buildAiPrompt(text: string, missing: string[]): string {
  return buildAiMessages(text, missing)
    .map((m) => m.content)
    .join('\n\n');
}

/** Parse model output (object, JSON string, or text containing a JSON object). */
export function parseAiJson(raw: unknown): Record<string, unknown> | null {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const parsed: unknown = JSON.parse(cleaned.slice(start, end + 1));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function sourceTokens(source: string): Set<string> {
  return new Set(
    canonicalizeText(source)
      .toLowerCase()
      .match(/[a-z]+|\d+[a-z]?|[a-z]\d+/g) ?? [],
  );
}

function tokensPresent(value: string, tokens: Set<string>): boolean {
  const parts =
    canonicalizeText(value)
      .toLowerCase()
      .match(/[a-z]+|\d+[a-z]?|[a-z]\d+/g) ?? [];
  return parts.length > 0 && parts.every((p) => tokens.has(p));
}

function titleCase(s: string): string {
  return s
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function asMoney(v: unknown): number | null {
  const n =
    typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(/[,\s]/g, '')) : NaN;
  if (!Number.isFinite(n) || n <= 0 || n > 100000000) return null;
  return Math.round(n);
}

/**
 * Validate AI output against the source text, field by field.
 * A hallucinated phone/amount/name is rejected on its own; honest fields survive.
 */
export function validateAiFields(source: string, raw: unknown): AiFields {
  const obj = parseAiJson(raw);
  if (!obj) return {};
  const out: AiFields = {};
  const tokens = sourceTokens(source);
  const cues = paymentCues(source);
  const derivable = new Set(derivableAmounts(source));

  const str = (key: string, max: number): string => {
    const v = obj[key];
    return typeof v === 'string' ? v.trim().slice(0, max) : '';
  };

  const name = str('name', 60);
  if (name && tokensPresent(name, tokens)) out.name = titleCase(name);

  const phoneRaw = str('phone', 24);
  if (phoneRaw) {
    const phone = normalizePhone(phoneRaw);
    const sourceDigits = source.replace(/\D/g, '');
    const variants = [phone, '92' + phone.slice(1), phoneRaw.replace(/\D/g, '')];
    if (
      /^03\d{9}$/.test(phone) &&
      variants.some((v) => v.length >= 11 && sourceDigits.includes(v))
    ) {
      out.phone = phone;
    }
  }

  const city = str('city', 40);
  if (city) {
    const known = CITIES.find((c) => c.toLowerCase() === city.toLowerCase());
    const aliasPresent =
      (known === 'Karachi' && tokens.has('khi')) ||
      (known === 'Lahore' && tokens.has('lhr')) ||
      (known === 'Islamabad' && tokens.has('isb')) ||
      (known === 'Rawalpindi' && (tokens.has('pindi') || tokens.has('rwp')));
    if (tokensPresent(city, tokens) || aliasPresent) out.city = known ?? titleCase(city);
  }

  const address = str('address', 120);
  if (address && tokensPresent(address, tokens)) out.address = address;

  const items = str('items', 120);
  if (items && tokensPresent(items, tokens)) out.items = items;

  const qtyRaw = obj['qty'];
  const qty = typeof qtyRaw === 'number' ? Math.round(qtyRaw) : NaN;
  if (qty >= 1 && qty <= 99) {
    const digitPresent = tokens.has(String(qty));
    const wordPresent = Object.entries(NUMBER_WORDS).some(([w, v]) => v === qty && tokens.has(w));
    if (digitPresent || wordPresent) out.qty = qty;
  }

  const amount = asMoney(obj['amount']);
  if (amount !== null && derivable.has(amount)) out.amount = amount;

  const advance = asMoney(obj['advance']);
  if (advance !== null && derivable.has(advance) && cues.advance) out.advance = advance;

  const paymentRaw = str('payment', 12).toLowerCase();
  if (paymentRaw === 'cod' && cues.cod) out.payment = 'COD';
  else if (paymentRaw === 'advance' && cues.advance) out.payment = 'Advance';
  else if (paymentRaw === 'paid' && cues.paid) out.payment = 'Paid';

  return out;
}

/**
 * Hybrid merge: rules first. AI fills only missing/low-confidence fields and
 * never overwrites a confident rule field.
 */
export function mergeAiDraft(rules: Draft, raw: unknown, source: string): Draft {
  const ai = validateAiFields(source, raw);
  const out: Draft = { ...rules, missing: [...rules.missing] };
  if (!out.name && ai.name) out.name = ai.name;
  if (!out.phone && ai.phone) out.phone = ai.phone;
  if (!out.city && ai.city) out.city = ai.city;
  if (!out.address && ai.address) out.address = ai.address;
  if (!out.items && ai.items) out.items = ai.items;
  if (out.qty === 1 && ai.qty && ai.qty > 1) out.qty = ai.qty; // qty 1 is the low-confidence default
  if (!out.amount && ai.amount) out.amount = ai.amount;
  if (!out.advance && ai.advance) out.advance = ai.advance;
  if (out.advance && out.amount && out.advance > out.amount) out.advance = out.amount;
  if (rules.missing.includes('payment') && ai.payment) out.payment = ai.payment;
  if (out.advance > 0 && out.amount > 0 && out.advance >= out.amount) out.payment = 'Paid';
  else if (out.advance > 0 && rules.missing.includes('payment') && !ai.payment)
    out.payment = 'Advance';

  const missing: string[] = [];
  if (!out.phone) missing.push('phone');
  if (!out.name) missing.push('name');
  if (!out.city) missing.push('city');
  if (!out.address) missing.push('address');
  if (!out.items) missing.push('items');
  if (!out.amount) missing.push('amount');
  const paymentKnown = !rules.missing.includes('payment') || !!ai.payment || out.advance > 0;
  if (!paymentKnown) missing.push('payment');
  out.missing = missing;
  return out;
}

/* ------------------------------------------------------------------ */
/* Provider 1: Chrome Prompt API (Gemini Nano, on-device)              */
/* ------------------------------------------------------------------ */

export type PromptAvailability = 'available' | 'downloadable' | 'downloading' | 'unavailable';

interface LanguageModelLike {
  availability: (options?: unknown) => Promise<string>;
  create: (options?: unknown) => Promise<LanguageModelSessionLike>;
}
interface LanguageModelSessionLike {
  prompt: (input: string, options?: unknown) => Promise<string>;
  destroy?: () => void;
}

function languageModel(): LanguageModelLike | null {
  const lm = (globalThis as { LanguageModel?: unknown }).LanguageModel;
  return lm && typeof lm === 'object' ? (lm as LanguageModelLike) : null;
}

export async function promptApiAvailability(): Promise<PromptAvailability> {
  const lm = languageModel();
  if (!lm) return 'unavailable';
  try {
    const raw = await lm.availability();
    if (raw === 'available' || raw === 'readily') return 'available';
    if (raw === 'downloadable' || raw === 'after-download') return 'downloadable';
    if (raw === 'downloading') return 'downloading';
    return 'unavailable';
  } catch {
    return 'unavailable';
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_resolve, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out`)), ms),
    ),
  ]);
}

export async function runPromptApi(
  text: string,
  missing: string[],
  opts: { timeoutMs?: number; onDownloadProgress?: (loaded: number) => void } = {},
): Promise<unknown> {
  const lm = languageModel();
  if (!lm) throw new Error('Chrome on-device AI is not available in this browser.');
  const monitor = (m: {
    addEventListener: (type: string, cb: (e: { loaded: number }) => void) => void;
  }) => {
    m.addEventListener('downloadprogress', (e) => opts.onDownloadProgress?.(e.loaded));
  };
  let session: LanguageModelSessionLike;
  try {
    session = await lm.create({
      initialPrompts: [{ role: 'system', content: SYSTEM_PROMPT }],
      monitor,
    });
  } catch {
    session = await lm.create({ monitor });
  }
  try {
    const user = buildAiMessages(text, missing)[1].content;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 30000);
    try {
      try {
        return await session.prompt(user, {
          responseConstraint: AI_JSON_SCHEMA,
          signal: controller.signal,
        });
      } catch (err) {
        if (controller.signal.aborted) throw err;
        // Older builds may not support responseConstraint: prompt + parse instead.
        return await session.prompt(`${SYSTEM_PROMPT}\n\n${user}`, { signal: controller.signal });
      }
    } finally {
      clearTimeout(timer);
    }
  } finally {
    session.destroy?.();
  }
}

/* ------------------------------------------------------------------ */
/* Provider 2: Transformers.js + Qwen3-0.6B q4f16 (explicit opt-in)    */
/* ------------------------------------------------------------------ */

export interface WebGpuStatus {
  gpu: boolean;
  shaderF16: boolean;
}

export async function webGpuStatus(): Promise<WebGpuStatus> {
  try {
    const gpu = (
      navigator as { gpu?: { requestAdapter: () => Promise<{ features: Set<string> } | null> } }
    ).gpu;
    if (!gpu) return { gpu: false, shaderF16: false };
    const adapter = await gpu.requestAdapter();
    if (!adapter) return { gpu: false, shaderF16: false };
    return { gpu: true, shaderF16: adapter.features.has('shader-f16') };
  } catch {
    return { gpu: false, shaderF16: false };
  }
}

export type TransformersGenerator = (
  messages: { role: string; content: string }[],
  options: Record<string, unknown>,
) => Promise<unknown>;

export async function loadTransformersModel(
  onProgress: (status: string, percent: number | null) => void,
): Promise<TransformersGenerator> {
  const status = await webGpuStatus();
  if (!status.gpu || !status.shaderF16) {
    throw new Error(
      'AI unavailable on this device. WebGPU with shader-f16 is required. Smart rules stay active.',
    );
  }
  onProgress('Downloading AI library…', null);
  const url: string = TRANSFORMERS_CDN_URL; // variable: loaded at runtime, never bundled
  const mod = (await import(/* @vite-ignore */ url)) as {
    pipeline: (
      task: string,
      model: string,
      options: Record<string, unknown>,
    ) => Promise<TransformersGenerator>;
  };
  if (typeof mod.pipeline !== 'function')
    throw new Error('AI library did not load. Smart rules stay active.');
  const generator = await mod.pipeline('text-generation', TRANSFORMERS_MODEL_ID, {
    dtype: 'q4f16',
    device: 'webgpu',
    progress_callback: (p: { status?: string; progress?: number; file?: string }) => {
      const percent = typeof p.progress === 'number' ? Math.round(p.progress) : null;
      onProgress(
        p.status === 'ready'
          ? 'AI model ready.'
          : `Downloading AI model (${TRANSFORMERS_MODEL_SIZE})${percent !== null ? `, ${percent}%` : '…'}`,
        percent,
      );
    },
  });
  return generator;
}

export async function runTransformers(
  generator: TransformersGenerator,
  text: string,
  missing: string[],
  timeoutMs = 90000,
): Promise<unknown> {
  const output = await withTimeout(
    generator(buildAiMessages(text, missing), { max_new_tokens: 220, do_sample: false }),
    timeoutMs,
    'On-device AI',
  );
  const first = Array.isArray(output) ? (output[0] as { generated_text?: unknown }) : null;
  const generated = first?.generated_text;
  if (Array.isArray(generated)) {
    const last = generated[generated.length - 1] as { content?: unknown };
    if (typeof last?.content === 'string') return last.content;
  }
  if (typeof generated === 'string') return generated;
  return output;
}
