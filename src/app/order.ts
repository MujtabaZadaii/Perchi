export type OrderStatus = 'new' | 'confirmed' | 'dispatched' | 'delivered' | 'returned';
export type PaymentKind = 'COD' | 'Advance' | 'Paid';

export interface Order {
  id: string;
  createdAt: string; // ISO date yyyy-mm-dd
  name: string;
  phone: string;
  city: string;
  address: string;
  items: string;
  qty: number;
  amount: number; // total Rs
  advance: number; // Rs already received (claimed)
  payment: PaymentKind;
  status: OrderStatus;
  tid: string;
  shotHash: string;
  synthetic?: boolean;
}

export interface Draft {
  name: string;
  phone: string;
  city: string;
  address: string;
  items: string;
  qty: number;
  amount: number;
  advance: number;
  payment: PaymentKind;
  missing: string[];
}

export const CITIES = [
  'Karachi',
  'Lahore',
  'Islamabad',
  'Rawalpindi',
  'Faisalabad',
  'Multan',
  'Peshawar',
  'Quetta',
  'Gujranwala',
  'Sialkot',
  'Hyderabad',
  'Bahawalpur',
  'Sargodha',
  'Abbottabad',
  'Mardan',
  'Sukkur',
  'Larkana',
  'Rahim Yar Khan',
  'Sahiwal',
  'Okara',
  'Kasur',
  'Jhang',
  'Sheikhupura',
  'Gujrat',
  'Mirpur',
  'Muzaffarabad',
  'Jhelum',
  'Wah Cantt',
  'Taxila',
];
const CITY_ALIAS: Record<string, string> = {
  khi: 'Karachi',
  karanchi: 'Karachi',
  lhr: 'Lahore',
  isb: 'Islamabad',
  pindi: 'Rawalpindi',
  rwp: 'Rawalpindi',
  fsd: 'Faisalabad',
  faislabad: 'Faisalabad',
  psh: 'Peshawar',
  ryk: 'Rahim Yar Khan',
  hyd: 'Hyderabad',
  mtn: 'Multan',
  skp: 'Sheikhupura',
};

export function normalizePhone(raw: string): string {
  const d = raw.replace(/\D/g, '');
  if (d.startsWith('0092')) return '0' + d.slice(4);
  if (d.startsWith('92') && d.length === 12) return '0' + d.slice(2);
  return d;
}

/* ------------------------------------------------------------------ */
/* Canonicalization: a copy of the message with common Roman-Urdu     */
/* typos fixed (whole tokens only), so every rule below sees one      */
/* spelling. The customer's original text is never mutated.           */
/* ------------------------------------------------------------------ */

const TYPO_MAP: Record<string, string> = {
  hosue: 'house',
  huose: 'house',
  hous: 'house',
  chaiya: 'chahiye',
  chahye: 'chahiye',
  chaiye: 'chahiye',
  chaheye: 'chahiye',
  chahie: 'chahiye',
  adres: 'address',
  addres: 'address',
  adress: 'address',
  kimat: 'qeemat',
  qimat: 'qeemat',
  qemat: 'qeemat',
  keemat: 'qeemat',
  hazaar: 'hazar',
  lac: 'lakh',
  lak: 'lakh',
  laakh: 'lakh',
  fone: 'phone',
  mobail: 'phone',
  mobil: 'phone',
  rupaye: 'rupay',
  rupya: 'rupay',
  rupee: 'rupay',
  mujhay: 'mujhe',
  mujhy: 'mujhe',
  bayanaa: 'bayana',
  baaki: 'baqi',
  easypesa: 'easypaisa',
};

export function canonicalizeText(text: string): string {
  let s = text.replace(/\s+/g, ' ').trim();
  // Collapse 3+ repeated letters: "chahiyeee" -> "chahiye", "salaaam" -> "salam".
  s = s.replace(/([A-Za-z])\1{2,}/g, '$1');
  s = s.replace(/\b[a-zA-Z]+\b/g, (w) => TYPO_MAP[w.toLowerCase()] ?? w);
  // "nam" only in cue position (mera nam X / nam: X / nam mera X / leading nam X),
  // so words like "namkeen" or a name containing "nam" are untouched.
  s = s.replace(/\b(mera|meri)\s+nam\b/gi, '$1 naam');
  s = s.replace(/\bnam\s+mera\b/gi, 'naam mera');
  s = s.replace(/\bnam\s*([:\-])/gi, 'naam$1');
  s = s.replace(/^nam\s+(?=[A-Za-z])/i, 'naam ');
  return s;
}

/* ------------------------------------------------------------------ */
/* Amount grammar: digits and Roman-Urdu word numbers with            */
/* hazar/lakh/sau units and fractions (dedh, dhai, sawa, paune,       */
/* saade, adha). Redundant-unit rule: "2000 hazar" = 2000 (the unit   */
/* repeats what the digits already say), "200 hazar" = 200000.        */
/* ------------------------------------------------------------------ */

interface Tok {
  raw: string;
  low: string;
  start: number;
  end: number;
}

function tokenize(s: string): Tok[] {
  const out: Tok[] = [];
  for (const m of s.matchAll(/[A-Za-z]+|\d[\d,]*(?:\.\d+)?|[^\s]/g)) {
    out.push({ raw: m[0], low: m[0].toLowerCase(), start: m.index, end: m.index + m[0].length });
  }
  return out;
}
const isDigitTok = (t?: Tok): boolean => !!t && /^\d/.test(t.raw);
const digitVal = (t: Tok): number => parseFloat(t.raw.replace(/,/g, '')) || 0;

const NUM_WORDS: Record<string, number> = {
  ek: 1,
  aik: 1,
  do: 2,
  teen: 3,
  chaar: 4,
  char: 4,
  paanch: 5,
  panch: 5,
  chhe: 6,
  cheh: 6,
  saat: 7,
  aath: 8,
  nau: 9,
  das: 10,
  gyarah: 11,
  barah: 12,
  terah: 13,
  chaudah: 14,
  pandrah: 15,
  solah: 16,
  satrah: 17,
  atharah: 18,
  unnees: 19,
  bees: 20,
  ikkees: 21,
  baees: 22,
  teis: 23,
  chaubees: 24,
  pachis: 25,
  chhabis: 26,
  sattais: 27,
  athais: 28,
  untees: 29,
  tees: 30,
  iktees: 31,
  battees: 32,
  taintees: 33,
  chauntees: 34,
  paintees: 35,
  chhattees: 36,
  saintees: 37,
  artees: 38,
  untaalees: 39,
  chalees: 40,
  iktaalees: 41,
  bayaalees: 42,
  taintaalees: 43,
  chavaalees: 44,
  paintaalees: 45,
  chhiyaalees: 46,
  saintalees: 47,
  artaalees: 48,
  unchaas: 49,
  pachaas: 50,
  ikyaavan: 51,
  baavan: 52,
  tirpan: 53,
  chavan: 54,
  pachpan: 55,
  chhappan: 56,
  sattaavan: 57,
  athaavan: 58,
  unsath: 59,
  saath: 60,
  iksath: 61,
  baasath: 62,
  tirsath: 63,
  chausath: 64,
  painsath: 65,
  chhiyaasath: 66,
  sarsath: 67,
  arsath: 68,
  unhattar: 69,
  sattar: 70,
  ikhattar: 71,
  bahattar: 72,
  tihattar: 73,
  chauhattar: 74,
  pachhattar: 75,
  chhihattar: 76,
  sathattar: 77,
  athhattar: 78,
  unnaasi: 79,
  assi: 80,
  ikyaasi: 81,
  bayaasi: 82,
  tiraasi: 83,
  chauraasi: 84,
  pachaasi: 85,
  chhiyaasi: 86,
  sataasi: 87,
  athaasi: 88,
  nawaasi: 89,
  navve: 90,
  ikyaanve: 91,
  baanve: 92,
  tiraanve: 93,
  chauraanve: 94,
  pachaanve: 95,
  chhiyaanve: 96,
  sataanve: 97,
  athaanve: 98,
  ninyaanve: 99,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};
export const NUMBER_WORDS: Record<string, number> = NUM_WORDS;
const UNITS: Record<string, number> = {
  sau: 100,
  hundred: 100,
  hazar: 1000,
  thousand: 1000,
  lakh: 100000,
  karor: 10000000,
  crore: 10000000,
};

interface AmountExpr {
  value: number;
  startTok: number;
  endTok: number; // endTok exclusive
  start: number;
  end: number;
  hasUnit: boolean;
  isDigitStart: boolean;
}

function exprAt(
  toks: Tok[],
  i: number,
  value: number,
  endTok: number,
  hasUnit: boolean,
  isDigitStart: boolean,
): AmountExpr {
  return {
    value: Math.round(value),
    startTok: i,
    endTok,
    start: toks[i].start,
    end: toks[endTok - 1].end,
    hasUnit,
    isDigitStart,
  };
}

/** Additive remainder after a fraction/unit component: "dedh hazar paanch sau". */
function addRemainder(
  toks: Tok[],
  value: number,
  endTok: number,
  unit: number,
): { value: number; endTok: number } {
  const next = toks[endTok];
  if (next && (isDigitTok(next) || NUM_WORDS[next.low] !== undefined)) {
    const rest = parseAmountAt(toks, endTok);
    if (rest && rest.value > 0 && rest.value < unit) {
      return { value: value + rest.value, endTok: rest.endTok };
    }
  }
  return { value, endTok };
}

export function parseAmountAt(toks: Tok[], i: number): AmountExpr | null {
  const tok = toks[i];
  if (!tok) return null;
  const w = tok.low;

  // Fractions: dedh (1.5), dhai (2.5), adha (0.5), sawa (+0.25), paune (-0.25), saade (+0.5)
  const fixedFrac: Record<string, number> = { dedh: 1.5, dhai: 2.5, adha: 0.5, aadha: 0.5 };
  if (fixedFrac[w] !== undefined) {
    const unitTok = toks[i + 1];
    const unit = unitTok ? UNITS[unitTok.low] : undefined;
    if (!unit) return null; // "dedh kilo" is a quantity, not money
    const r = addRemainder(toks, fixedFrac[w] * unit, i + 2, unit);
    return exprAt(toks, i, r.value, r.endTok, true, false);
  }
  if (w === 'sawa' || w === 'paune' || w === 'saade' || w === 'sarhe') {
    const delta = w === 'sawa' ? 0.25 : w === 'paune' ? -0.25 : 0.5;
    const next = toks[i + 1];
    const nextUnit = next ? UNITS[next.low] : undefined;
    if (nextUnit && w !== 'saade' && w !== 'sarhe') {
      const r = addRemainder(toks, (1 + delta) * nextUnit, i + 2, nextUnit);
      return exprAt(toks, i, r.value, r.endTok, true, false);
    }
    // sawa do hazar = 2250, paune do hazar = 1750, saade teen hazar = 3500
    const base = next ? (isDigitTok(next) ? digitVal(next) : NUM_WORDS[next.low]) : undefined;
    const unitTok = toks[i + 2];
    const unit = unitTok ? UNITS[unitTok.low] : undefined;
    if (base === undefined || !unit || base >= unit) return null;
    const r = addRemainder(toks, (base + delta) * unit, i + 3, unit);
    return exprAt(toks, i, r.value, r.endTok, true, false);
  }

  // Composite sequence: [X lakh] [Y hazar] [Z sau] [remainder]
  // e.g. ek lakh bees hazar, teen hazar paanch sau, do hazar pachaas.
  let total = 0;
  let lastUnit = Infinity;
  let j = i;
  let components = 0;
  let hasUnit = false;
  const isDigitStart = isDigitTok(tok);

  while (j < toks.length) {
    const baseTok = toks[j];
    let base: number | undefined;
    let baseIsDigit = false;
    if (isDigitTok(baseTok)) {
      base = digitVal(baseTok);
      baseIsDigit = true;
      j++;
    } else if (NUM_WORDS[baseTok.low] !== undefined) {
      base = NUM_WORDS[baseTok.low];
      j++;
    } else if (UNITS[baseTok.low] !== undefined && components === 0) {
      base = 1;
    } // bare "hazar rupay"
    else break;

    // "6.2k" / "200k"
    if (baseIsDigit && components === 0 && toks[j]?.low === 'k') {
      total = base * 1000;
      hasUnit = true;
      components++;
      j++;
      break;
    }

    const unitTok = toks[j];
    const unit = unitTok ? UNITS[unitTok.low] : undefined;
    if (unit !== undefined) {
      if (components > 0 && unit >= lastUnit) {
        j--;
        break;
      } // a separate amount starts here
      j++;
      hasUnit = true;
      // Redundant-unit rule: 2000 hazar = 2000, but 200 hazar = 200000.
      total += baseIsDigit && base >= unit ? base : base * unit;
      lastUnit = unit;
      components++;
      const nxt = toks[j];
      if (!nxt || !(isDigitTok(nxt) || NUM_WORDS[nxt.low] !== undefined)) break;
      // Continue only if the next component is smaller than this unit.
      const nxtUnit = toks[j + 1] ? UNITS[toks[j + 1].low] : undefined;
      if (nxtUnit !== undefined && nxtUnit >= unit) break;
      if (nxtUnit === undefined) {
        const nxtVal = isDigitTok(nxt) ? digitVal(nxt) : NUM_WORDS[nxt.low];
        if (nxtVal === undefined || nxtVal >= unit) break;
      }
      continue;
    }

    // Bare final component (digit or word number with no unit).
    if (components > 0) {
      if (base < lastUnit) {
        total += base;
        components++;
      } else {
        j--;
      }
    } else {
      total = base;
      components++;
    }
    break;
  }

  if (!components || total <= 0) return null;
  return exprAt(toks, i, total, j, hasUnit, isDigitStart);
}

/** Every amount honestly derivable from the text (used to validate AI output). */
export function derivableAmounts(text: string): number[] {
  const toks = tokenize(canonicalizeText(text));
  const values = new Set<number>();
  for (let i = 0; i < toks.length; i++) {
    const e = parseAmountAt(toks, i);
    if (e && (e.hasUnit || (e.isDigitStart && e.value >= 10))) values.add(e.value);
    if (isDigitTok(toks[i])) {
      const v = digitVal(toks[i]);
      if (v >= 10 && v <= 100000000) values.add(Math.round(v));
    }
  }
  // advance + baqi is a legitimate derived total.
  const list = [...values];
  for (const a of list) for (const b of list) if (a !== b) values.add(a + b);
  return [...values];
}

export interface PaymentCues {
  cod: boolean;
  advance: boolean;
  paid: boolean;
}

export function paymentCues(text: string): PaymentCues {
  const t = canonicalizeText(text).toLowerCase();
  return {
    cod: /\bcod\b|cash on delivery|parcel milne par|parcel par (?:paisay|paise|payment|dunga|dungi|de dunga)|paisay parcel par|delivery par (?:paisay|paise|payment)|ghar par (?:paisay|paise|payment)/.test(
      t,
    ),
    advance: /\badvance\b|\bbayana\b|\bbooking\b|jazz\s?cash|easy\s?paisa/.test(t),
    paid: /(poori|puri|full|mukammal)\s*(?:payment|raqam|qeemat)|payment kar di|paisay bhej diye|payment ho gayi/.test(
      t,
    ),
  };
}

/* ------------------------------------------------------------------ */
/* parseChat                                                           */
/* ------------------------------------------------------------------ */

interface Span {
  start: number;
  end: number;
}
const overlaps = (a: Span, b: Span): boolean => a.start < b.end && b.start < a.end;

const QTY_NOUNS = new Set(['piece', 'pcs', 'adad', 'set', 'pair', 'jori', 'dozen', 'nag']);
const MEASURE_NOUNS = new Set([
  ...QTY_NOUNS,
  'kilo',
  'kg',
  'gram',
  'meter',
  'metre',
  'inch',
  'foot',
  'feet',
  'size',
  'din',
  'day',
  'days',
  'ghanta',
  'ghante',
  'hour',
  'hours',
  'saal',
  'mahina',
  'mahine',
  'week',
  'hafta',
  'hafte',
]);
const LABEL_WORDS = new Set(['total', 'price', 'amount', 'qeemat', 'raqam', 'rakam']);
const PRICE_SUFFIX = new Set(['ka', 'ki', 'wala', 'wali', 'walay']);
const MONEY_SUFFIX = new Set(['rupay', 'rupees', 'rs']);

interface Candidate extends AmountExpr {
  score: number;
}

function findCandidates(toks: Tok[], masked: Span[]): Candidate[] {
  const out: Candidate[] = [];
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i];
    if (!(
      isDigitTok(tok) ||
      NUM_WORDS[tok.low] !== undefined ||
      UNITS[tok.low] !== undefined ||
      ['dedh', 'dhai', 'adha', 'aadha', 'sawa', 'paune', 'saade', 'sarhe'].includes(tok.low)
    ))
      continue;
    const e = parseAmountAt(toks, i);
    if (!e) continue;
    i = e.endTok - 1; // never re-scan inside an expression ("2000 hazar" is one amount)
    if (masked.some((m) => overlaps(e, m))) continue;
    if (e.value > 100000000) continue;

    const prevWords = toks.slice(Math.max(0, e.startTok - 3), e.startTok).map((t) => t.low);
    const next = toks[e.endTok];
    const nextWord = next?.low ?? '';
    const afterNext = toks[e.endTok + 1]?.low ?? '';

    // Budget guard: "2000 tak ka kurta" / "budget 2000" is a ceiling, not a total.
    if (nextWord === 'tak' || prevWords.includes('budget')) continue;
    // Quantity / measure / address-number / TID guards.
    if (MEASURE_NOUNS.has(nextWord)) continue;
    if (
      prevWords.some((p) =>
        [
          'house',
          'flat',
          'plot',
          'street',
          'gali',
          'block',
          'sector',
          'phase',
          'mohalla',
          'tid',
          'delivery',
          'charges',
          'charge',
          'discount',
        ].includes(p),
      )
    )
      continue;
    if (prevWords[prevWords.length - 1] === 'number' || prevWords[prevWords.length - 1] === 'no')
      continue;

    const hasLabel = prevWords.some((p) => LABEL_WORDS.has(p));
    const hasRsBefore = prevWords.some((p) => p === 'rs' || p === 'pkr');
    const hasMoneySuffix = MONEY_SUFFIX.has(nextWord) || (nextWord === '/' && afterNext === '-');
    const hasPriceSuffix = PRICE_SUFFIX.has(nextWord);

    // Scored candidates, never blind Math.max: label > money suffix > unit > ka/ki > bare.
    let score = 0;
    if (hasLabel) score = 100;
    else if (hasRsBefore || hasMoneySuffix) score = 90;
    else if (e.hasUnit) score = 80 + (hasPriceSuffix ? 2 : 0);
    else if (hasPriceSuffix) score = 70;
    else if (e.isDigitStart && e.value >= 100) score = 40; // bare-number fallback
    if (!score) continue;
    if (!e.hasUnit && !e.isDigitStart && !hasLabel && !hasMoneySuffix && !hasPriceSuffix) continue;
    out.push({ ...e, score });
  }
  return out;
}

/** Amount expression attached to a cue word (bayana / baqi / advance), either side. */
function amountNearCue(toks: Tok[], cueIdx: number, masked: Span[]): AmountExpr | null {
  // After the cue: "bayana paanch sau", "baqi do hazar", "advance: 500", "bayana mein 500"
  for (let j = cueIdx + 1; j <= Math.min(cueIdx + 4, toks.length - 1); j++) {
    const w = toks[j].low;
    if (['rs', 'pkr', ':', '-', 'mein', 'pe', 'par', 'ka', 'ki', 'hai'].includes(w)) continue;
    const e = parseAmountAt(toks, j);
    if (e && (e.hasUnit || e.isDigitStart) && !masked.some((m) => overlaps(e, m))) {
      if (toks[e.endTok]?.low === 'tak') return null; // budget, not an advance
      return e;
    }
    break;
  }
  // Before the cue, adjacent: "500 advance", "paanch sau bayana", "500 rupay advance"
  for (let j = cueIdx - 1; j >= Math.max(0, cueIdx - 5); j--) {
    const e = parseAmountAt(toks, j);
    if (!e) continue;
    const adjacent =
      e.endTok === cueIdx || (e.endTok === cueIdx - 1 && MONEY_SUFFIX.has(toks[cueIdx - 1].low));
    if (adjacent && (e.hasUnit || e.isDigitStart) && !masked.some((m) => overlaps(e, m))) return e;
  }
  return null;
}

const NAME_REJECT = new Set([
  'order',
  'karna',
  'karnay',
  'chahta',
  'chahti',
  'chahiye',
  'mujhe',
  'bol',
  'raha',
  'rahi',
  'se',
  'hai',
  'hoon',
  'bata',
  'dein',
  'den',
  'bhej',
  'cod',
  'price',
  'qeemat',
  'raqam',
  'phone',
  'number',
  'mobile',
  'address',
  'pata',
  'city',
  'sheher',
  'parcel',
  'payment',
  'advance',
  'bayana',
  'baqi',
  'total',
  'aur',
  'mein',
  'main',
  'mera',
  'naam',
  'name',
  'salam',
  'hello',
  'bhai',
  'kurta',
  'suit',
  'shoes',
]);

function cleanName(raw: string): string {
  const words = raw
    .trim()
    .replace(/[.,:;-]+$/g, '')
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length || words.length > 4) return '';
  const cityWords = new Set([...CITIES.map((c) => c.toLowerCase()), ...Object.keys(CITY_ALIAS)]);
  for (const w of words) {
    const lw = w.toLowerCase();
    if (!/^[A-Za-z]+$/.test(w) || NAME_REJECT.has(lw) || cityWords.has(lw)) return '';
  }
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}

function extractName(t: string): { name: string; span: Span | null } {
  const cityAlt = CITIES.map((c) => c.toLowerCase()).join('|');
  const patterns: RegExp[] = [
    new RegExp(
      `\\b(?:mera naam|naam mera|my name is)\\s*[:\\-]?\\s*([A-Za-z]+(?: [A-Za-z]+){0,3}?)(?=\\s+(?:hai|hoon|aur|mujhe|cod|chahiye|phone|number|mobile|address|pata|city|order)\\b|[,.]|\\s+\\d|$)`,
      'i',
    ),
    /\b(?:naam|name)\s*[:\-]\s*([A-Za-z]+(?: [A-Za-z]+){0,3}?)(?=[,.]|\s+(?:phone|number|mobile|address|pata|city|order|cod)\b|\s+\d|$)/i,
    /\b(?:naam|name)\s+([A-Za-z]+(?: [A-Za-z]+){0,3}?)(?=\s+(?:hai|hoon|aur|mujhe|cod|chahiye|phone|number|mobile|address|pata|city|order)\b|[,.]|\s+\d|$)/i,
    /\b(?:mein|main)\s+([A-Za-z]+(?: [A-Za-z]+){0,2}?)\s+bol (?:raha|rahi)\b/i,
    /\b(?:mein|main)\s+([A-Za-z]+(?: [A-Za-z]+){0,3}?)\s+hoon\b/i,
    new RegExp(
      `\\b(?:mein|main)\\s+([A-Za-z]+(?: [A-Za-z]+){0,2}?)(?=\\s+(?:aur|mujhe|cod|chahiye)\\b|[,.]|\\s+(?:${cityAlt})\\b)`,
      'i',
    ),
  ];
  for (const re of patterns) {
    const m = t.match(re);
    if (!m || m.index === undefined) continue;
    const name = cleanName(m[1]);
    if (name) return { name, span: { start: m.index, end: m.index + m[0].length } };
  }
  return { name: '', span: null };
}

function extractCity(t: string): { city: string; span: Span | null } {
  let best: { city: string; span: Span } | null = null;
  const consider = (city: string, re: RegExp) => {
    const m = t.match(re);
    if (m && m.index !== undefined) {
      const span = { start: m.index, end: m.index + m[0].length };
      if (
        !best ||
        span.start < best.span.start ||
        (span.start === best.span.start && city.length > best.city.length)
      ) {
        best = { city, span };
      }
    }
  };
  for (const c of CITIES) consider(c, new RegExp('\\b' + c.replace(/ /g, '\\s+') + '\\b', 'i'));
  for (const [a, c] of Object.entries(CITY_ALIAS)) consider(c, new RegExp('\\b' + a + '\\b', 'i'));
  return best ?? { city: '', span: null };
}

const ADDRESS_STOPS = new Set([
  'cod',
  'chahiye',
  'payment',
  'advance',
  'bayana',
  'baqi',
  'qeemat',
  'raqam',
  'total',
  'parcel',
  'mobile',
  'phone',
  'rs',
  'pkr',
  'mujhe',
  'bhej',
  'order',
]);

function extractAddress(t: string, toks: Tok[]): { address: string; span: Span | null } {
  const cityAt = (idx: number): number => {
    // Returns token count of a city name starting at token idx, else 0.
    for (const c of CITIES) {
      const parts = c.toLowerCase().split(' ');
      if (parts.every((p, k) => toks[idx + k]?.low === p)) return parts.length;
    }
    if (toks[idx] && CITY_ALIAS[toks[idx].low]) return 1;
    return 0;
  };

  const capture = (
    startTok: number,
    labelTok: number | null,
  ): { address: string; span: Span } | null => {
    let endTok = startTok;
    let first = true;
    while (endTok < toks.length) {
      const tok = toks[endTok];
      if (tok.raw === '.' || tok.raw === ';') break;
      if (!first) {
        if (ADDRESS_STOPS.has(tok.low)) break;
        if (cityAt(endTok) > 0) break; // trailing city is stripped, not part of address
        if (tok.low === 'aur' && ['mujhe', 'order', 'cod'].includes(toks[endTok + 1]?.low ?? ''))
          break;
        if (
          tok.low === 'number' &&
          isDigitTok(toks[endTok + 1]) &&
          toks[endTok + 1].raw.replace(/\D/g, '').length >= 10
        )
          break;
        // An amount expression ends the address ("house E65, 2000 ka kurta").
        const e = parseAmountAt(toks, endTok);
        if (
          e &&
          (e.hasUnit ||
            (e.isDigitStart && e.value >= 1000) ||
            PRICE_SUFFIX.has(toks[e.endTok]?.low ?? '') ||
            MONEY_SUFFIX.has(toks[e.endTok]?.low ?? ''))
        )
          break;
      }
      first = false;
      endTok++;
      if (endTok - startTok > 14) break;
    }
    if (endTok - startTok < 2) return null;
    const start = toks[labelTok ?? startTok].start;
    const end = toks[endTok - 1].end;
    let address = t.slice(toks[startTok].start, end).trim();
    // Filler "hai" after the cue: "house hai e65" -> "house E65".
    address = address.replace(/^(house|flat|plot|makan|ghar)\s+hai\s+/i, '$1 ');
    address = address
      .replace(/\s+(aur|hai)$/i, '')
      .replace(/[,\s]+$/, '')
      .replace(/\s+,/g, ',')
      .replace(/\s+/g, ' ')
      .trim();
    // Uppercase address codes: e65 -> E65, block c -> block C, h# -> H#.
    address = address.replace(
      /\b([A-Za-z])(\d+[A-Za-z]?)\b/g,
      (_m, a: string, b: string) => a.toUpperCase() + b.toUpperCase(),
    );
    address = address.replace(
      /\b(block|sector|phase)\s+([a-z])\b/gi,
      (_m, a: string, b: string) => `${a} ${b.toUpperCase()}`,
    );
    address = address.replace(/^h#/i, 'H#');
    if (address.length < 4) return null;
    return { address, span: { start, end } };
  };

  // Labelled address wins: "Address: House 12, Street 4, Johar Town"
  const labelIdx = toks.findIndex((tok) => tok.low === 'address' || tok.low === 'pata');
  if (labelIdx >= 0) {
    let startTok = labelIdx + 1;
    if (toks[startTok]?.raw === ':' || toks[startTok]?.raw === '-') startTok++;
    if (cityAt(startTok) > 0) startTok += cityAt(startTok); // "address Karachi house E65"
    const got = capture(startTok, labelIdx);
    if (got) return got;
  }

  // Cue-based: house / flat / plot / street / gali / mohalla / sector / phase / block / makan / ghar
  const cueWords = new Set([
    'house',
    'makan',
    'ghar',
    'flat',
    'plot',
    'street',
    'gali',
    'mohalla',
    'sector',
    'phase',
    'block',
  ]);
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i];
    const isHashHouse = tok.low === 'h' && toks[i + 1]?.raw === '#';
    if (!cueWords.has(tok.low) && !isHashHouse) continue;
    let probe = i + (isHashHouse ? 2 : 1);
    if (toks[probe]?.low === 'hai') probe++;
    if (toks[probe]?.low === 'number' || toks[probe]?.low === 'no') probe++;
    const after = toks[probe];
    if (!after) continue;
    if (tok.low === 'ghar') {
      // "ghar par paisay dunga" is COD, not an address. Only ghar + number/code counts.
      const hasNumberCue = ['number', 'no'].includes(toks[i + 1]?.low ?? '');
      if (!hasNumberCue && !isDigitTok(after) && !/^[A-Za-z]\d/.test(after.raw)) continue;
    }
    if (['par', 'mein', 'chahiye', 'cod', 'bhej', 'paisay', 'paise'].includes(after.low)) continue;
    const got = capture(i, null);
    if (got) return got;
  }
  return { address: '', span: null };
}

interface ItemSegment {
  text: string;
  start: number;
  end: number;
}

function cleanItem(segment: string): string {
  let s = segment;
  // Clause-boundary cut: a name prefix must not swallow the item.
  s = s.replace(/^.*\b(?:naam|name)\b[^,]*?\b(?:hai|hoon)\s+/i, '');
  s = s.replace(/^(?:salam|assalam(?:\s+o\s+alaikum)?|hello|hi|bhai|order|mujhe)\b[\s,]*/i, '');
  // Strip amount expressions + ka/ki from the item ("2000 ka kurta" -> "kurta").
  const toks = tokenize(s);
  const remove: Span[] = [];
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i];
    if (tok.low === 'rs' || tok.low === 'pkr') {
      const e = parseAmountAt(toks, i + 1);
      if (e) {
        remove.push({ start: tok.start, end: e.end });
        i = e.endTok - 1;
      }
      continue;
    }
    const e = parseAmountAt(toks, i);
    if (!e) continue;
    const nextWord = toks[e.endTok]?.low ?? '';
    if (
      e.hasUnit ||
      (e.isDigitStart && e.value >= 100) ||
      PRICE_SUFFIX.has(nextWord) ||
      MONEY_SUFFIX.has(nextWord)
    ) {
      let end = e.end;
      if (PRICE_SUFFIX.has(nextWord) || MONEY_SUFFIX.has(nextWord)) end = toks[e.endTok].end;
      remove.push({ start: e.start, end });
      i = e.endTok - 1;
    }
  }
  for (const r of remove.reverse()) s = s.slice(0, r.start) + ' ' + s.slice(r.end);
  s = s.replace(/\b(?:cod|payment|advance|bayana|baqi)\b.*$/i, '');
  s = s.replace(/\s+(?:pe|par|hai)$/i, '');
  s = s
    .replace(/[,\s]+/g, ' ')
    .trim()
    .replace(/^[,\-\s]+|[,\-\s]+$/g, '');
  // A leading quantity word is quantity, not item ("do kurte" -> "kurte"),
  // unless it is part of an amount ("do hazar ki shirt" was stripped above).
  const first = s.split(/\s+/)[0]?.toLowerCase() ?? '';
  const second = s.split(/\s+/)[1]?.toLowerCase() ?? '';
  if (
    (NUM_WORDS[first] !== undefined || /^\d+$/.test(first)) &&
    second &&
    !UNITS[second] &&
    !PRICE_SUFFIX.has(second)
  ) {
    if (QTY_NOUNS.has(second)) s = s.split(/\s+/).slice(2).join(' ');
    else if (NUM_WORDS[first] !== undefined) s = s.split(/\s+/).slice(1).join(' ');
  }
  return s.trim();
}

function validItem(s: string): boolean {
  if (s.length < 3) return false;
  const low = s.toLowerCase();
  if (/\b(naam|phone|number|mobile|address|pata|qeemat|raqam|price)\b/.test(low)) return false;
  if (/^(cod|pe|par|hai|payment|advance|bayana|baqi)\b/.test(low)) return false;
  return /[A-Za-z]/.test(s);
}

function extractItemSegment(t: string, toks: Tok[]): ItemSegment | null {
  const labelRes = [
    /\b(?:product|item)\s*[:\-]\s*/i,
    /\b(?:order karna hai|order hai|order)\s*[:\-]\s*/i,
    /\b(?:bhej dein|bhej den|bhijwa dein|bhej do)\s*[:\-]\s*/i,
  ];
  for (const re of labelRes) {
    const m = t.match(re);
    if (m && m.index !== undefined) {
      const start = m.index + m[0].length;
      const rest = t.slice(start);
      const stop = rest.search(/[.,;]|\b(?:rs|pkr|qeemat|raqam|total|cod)\b/i);
      const end = stop >= 0 ? start + stop : t.length;
      const seg = { text: t.slice(start, end), start, end };
      if (validItem(cleanItem(seg.text))) return seg;
    }
  }

  // "mujhe kurta chahiye" / "kurta chahiye" — first valid chahiye clause wins,
  // so "cod pe chahiye" later in the message never becomes the item.
  for (let i = 0; i < toks.length; i++) {
    if (toks[i].low !== 'chahiye') continue;
    let startTok = 0;
    for (let j = i - 1; j >= 0; j--) {
      const w = toks[j].low;
      if (
        w === 'mujhe' ||
        w === 'hamein' ||
        toks[j].raw === ',' ||
        toks[j].raw === '.' ||
        toks[j].raw === ';'
      ) {
        startTok = j + 1;
        break;
      }
      if (w === 'aur') {
        startTok = j + 1;
        break;
      }
    }
    const start = toks[startTok]?.start ?? 0;
    const seg = { text: t.slice(start, toks[i].start), start, end: toks[i].start };
    if (validItem(cleanItem(seg.text))) return seg;
  }

  // "kurta bhej dein" / "bhej dein kurta"
  const bhej = t.match(/\b(?:bhej dein|bhej den|bhijwa dein|bhej do)\b/i);
  if (bhej && bhej.index !== undefined) {
    const afterStart = bhej.index + bhej[0].length;
    const rest = t.slice(afterStart);
    const stop = rest.search(/[.,;]|\b(?:rs|pkr|qeemat|raqam|total|cod)\b/i);
    const segAfter = {
      text: rest.slice(0, stop >= 0 ? stop : undefined),
      start: afterStart,
      end: afterStart + (stop >= 0 ? stop : rest.length),
    };
    if (validItem(cleanItem(segAfter.text))) return segAfter;
    const before = t.slice(0, bhej.index);
    const boundary = Math.max(
      before.lastIndexOf(','),
      before.lastIndexOf('.'),
      before.toLowerCase().lastIndexOf('mujhe'),
    );
    const segBefore = { text: before.slice(boundary + 1), start: boundary + 1, end: bhej.index };
    if (validItem(cleanItem(segBefore.text))) return segBefore;
  }
  return null;
}

export function parseChat(text: string): Draft {
  const t = canonicalizeText(text);
  const toks = tokenize(t);
  const masked: Span[] = [];

  // Phone first; its span is masked so phone digits never become an amount.
  const phoneMatch = t.match(/(?:\+?92|0092|0)?[\s-]?3\d{2}[\s-]?\d{3,4}[\s-]?\d{3,4}(?!\d)/);
  const phone = phoneMatch ? normalizePhone(phoneMatch[0]) : '';
  if (phoneMatch && phoneMatch.index !== undefined) {
    masked.push({ start: phoneMatch.index, end: phoneMatch.index + phoneMatch[0].length });
  }

  const { name, span: nameSpan } = extractName(t);
  if (nameSpan) masked.push(nameSpan);
  const { city } = extractCity(t);
  const { address, span: addressSpan } = extractAddress(t, toks);
  if (addressSpan) masked.push(addressSpan);

  // Quantity: explicit label / piece nouns, else a number word before the item
  // noun ("do kurte" = qty 2, but "do hazar" is an amount, never a quantity).
  let qty = 1;
  let qtyFound = false;
  for (let i = 0; i < toks.length && !qtyFound; i++) {
    const w = toks[i].low;
    if (['quantity', 'qty', 'tadad'].includes(w)) {
      let j = i + 1;
      if (toks[j]?.raw === ':' || toks[j]?.raw === '-') j++;
      const v = toks[j]
        ? isDigitTok(toks[j])
          ? digitVal(toks[j])
          : NUM_WORDS[toks[j].low]
        : undefined;
      if (v) {
        qty = Math.max(1, Math.round(v));
        qtyFound = true;
        masked.push({ start: toks[i].start, end: toks[j].end });
      }
    } else if (
      QTY_NOUNS.has(toks[i + 1]?.low ?? '') &&
      (isDigitTok(toks[i]) || NUM_WORDS[w] !== undefined)
    ) {
      const v = isDigitTok(toks[i]) ? digitVal(toks[i]) : NUM_WORDS[w];
      if (v && v <= 100) {
        qty = Math.max(1, Math.round(v));
        qtyFound = true;
        masked.push({ start: toks[i].start, end: toks[i + 1].end });
      }
    }
  }

  const itemSeg = extractItemSegment(t, toks);
  const items = itemSeg ? cleanItem(itemSeg.text) : '';
  if (!qtyFound && itemSeg) {
    const segToks = tokenize(itemSeg.text);
    const first = segToks[0];
    const second = segToks[1];
    if (
      first &&
      second &&
      (isDigitTok(first) || NUM_WORDS[first.low] !== undefined) &&
      /^[A-Za-z]+$/.test(second.raw) &&
      !UNITS[second.low] &&
      !PRICE_SUFFIX.has(second.low) &&
      !MEASURE_NOUNS.has(second.low) &&
      !['ka', 'ki', 'hai', 'chahiye'].includes(second.low)
    ) {
      const v = isDigitTok(first) ? digitVal(first) : NUM_WORDS[first.low];
      if (v && v >= 1 && v <= 20) {
        qty = Math.round(v);
        qtyFound = true;
        masked.push({ start: itemSeg.start + first.start, end: itemSeg.start + first.end });
      }
    }
  }

  // Advance / baqi reuse the same amount grammar ("bayana paanch sau, baqi do hazar").
  const cues = paymentCues(t);
  let advance = 0;
  let advanceSpan: Span | null = null;
  let baqi = 0;
  let baqiSpan: Span | null = null;
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i].low;
    const isAdvanceCue =
      w === 'advance' ||
      w === 'bayana' ||
      w === 'booking' ||
      w === 'jazzcash' ||
      w === 'easypaisa' ||
      ((w === 'jazz' || w === 'easy') && ['cash', 'paisa'].includes(toks[i + 1]?.low ?? ''));
    if (isAdvanceCue && !advanceSpan) {
      const e = amountNearCue(toks, i, masked);
      if (e) {
        advance = e.value;
        advanceSpan = e;
      }
    }
    if ((w === 'baqi' || w === 'remaining') && !baqiSpan) {
      const e = amountNearCue(toks, i, masked);
      if (e) {
        baqi = e.value;
        baqiSpan = e;
      }
    }
  }

  // Total: best scored candidate, excluding the advance/baqi expressions.
  const candidates = findCandidates(toks, masked)
    .filter(
      (c) => !(advanceSpan && overlaps(c, advanceSpan)) && !(baqiSpan && overlaps(c, baqiSpan)),
    )
    .sort((a, b) => b.score - a.score || b.value - a.value || a.start - b.start);
  let amount = candidates[0]?.value ?? 0;
  if (!amount && advance && baqi) amount = advance + baqi;
  if (advance && amount && advance > amount) advance = amount;

  const payment: PaymentKind =
    cues.paid || (advance > 0 && amount > 0 && advance >= amount)
      ? 'Paid'
      : advance > 0 || cues.advance
        ? 'Advance'
        : 'COD';

  const missing: string[] = [];
  if (!phone) missing.push('phone');
  if (!name) missing.push('name');
  if (!city) missing.push('city');
  if (!address) missing.push('address');
  if (!items) missing.push('items');
  if (!amount) missing.push('amount');
  if (!cues.cod && !cues.advance && !cues.paid) missing.push('payment');

  return { name, phone, city, address, items, qty, amount, advance, payment, missing };
}

export interface DupWarning {
  level: 'block' | 'warn';
  message: string;
  orderId: string;
}

export function checkDuplicate(
  orders: Order[],
  candidate: { tid?: string; shotHash?: string; amount?: number; phone?: string },
  excludeId?: string,
): DupWarning[] {
  const out: DupWarning[] = [];
  const tid = (candidate.tid || '').replace(/\s+/g, '').toLowerCase();
  for (const o of orders) {
    if (excludeId && o.id === excludeId) continue;
    if (tid && o.tid && o.tid.replace(/\s+/g, '').toLowerCase() === tid) {
      out.push({
        level: 'block',
        orderId: o.id,
        message: `This TID is already attached to order ${o.id}. One payment, one order.`,
      });
    } else if (candidate.shotHash && o.shotHash && o.shotHash === candidate.shotHash) {
      out.push({
        level: 'block',
        orderId: o.id,
        message: `This exact screenshot file was already used on order ${o.id} (exact file match).`,
      });
    } else if (
      candidate.amount &&
      candidate.phone &&
      o.amount === candidate.amount &&
      o.phone === candidate.phone &&
      o.advance > 0
    ) {
      out.push({
        level: 'warn',
        orderId: o.id,
        message: `Same phone number and amount as order ${o.id}. Repeat order, or an old payment reused? Check your wallet.`,
      });
    }
  }
  return out;
}

export interface Totals {
  todayCount: number;
  todayTotal: number;
  codPending: number;
  received: number;
  pendingCount: number;
}

export function computeTotals(orders: Order[], today: string): Totals {
  const active = orders.filter((o) => o.status !== 'returned');
  const todays = active.filter((o) => o.createdAt === today);
  return {
    todayCount: todays.length,
    todayTotal: todays.reduce((s, o) => s + o.amount, 0),
    codPending: active
      .filter((o) => o.status !== 'delivered')
      .reduce((s, o) => s + Math.max(0, o.amount - o.advance), 0),
    received: active.reduce((s, o) => s + o.advance, 0),
    pendingCount: orders.filter((o) => o.status === 'new').length,
  };
}

export function toCsv(orders: Order[]): string {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
  };
  const head = [
    'Order',
    'Date',
    'Name',
    'Phone',
    'City',
    'Address',
    'Items',
    'Qty',
    'Total Rs',
    'Advance Rs',
    'Balance Rs',
    'Payment',
    'Status',
    'TID',
  ];
  const rows = orders.map((o) => [
    o.id,
    o.createdAt,
    o.name,
    o.phone,
    o.city,
    o.address,
    o.items,
    o.qty,
    o.amount,
    o.advance,
    Math.max(0, o.amount - o.advance),
    o.payment,
    o.status,
    o.tid,
  ]);
  return '\uFEFF' + [head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
}

export async function sha256Hex(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
