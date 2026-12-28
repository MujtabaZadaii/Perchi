import { Component, computed, effect, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  checkDuplicate,
  computeTotals,
  parseChat,
  sha256Hex,
  toCsv,
  type Draft,
  type DupWarning,
  type Order,
  type OrderStatus,
} from './order';
import {
  loadTransformersModel,
  mergeAiDraft,
  promptApiAvailability,
  runPromptApi,
  runTransformers,
  webGpuStatus,
  type TransformersGenerator,
} from './ai-assist';

const today = () => new Date().toISOString().slice(0, 10);
const KEY = 'parchi-orders-v1';

// Demo orders shipped in an earlier build. They are no longer seeded; this
// fingerprint list only lets load() remove untouched demo rows from storage
// while keeping every real (or edited) order.
const DEMO_SEED_KEYS = new Set([
  'P-2841|03000000001|4850',
  'P-2840|03330000003|3499',
  'P-2839|03210000002|6200',
  'P-2838|03120000006|1800',
  'P-2837|03450000005|7900',
  'P-2836|03010000004|3950',
]);

@Component({
  selector: 'app-root',
  imports: [FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly todayStr = today();
  orders = signal<Order[]>(this.load());
  filter = signal<'all' | OrderStatus>('all');
  search = signal('');
  paste = signal('');
  selectedId = signal<string | null>(null);
  justAddedId = signal<string | null>(null);
  canUndo = signal(false);
  dupWarnings = signal<DupWarning[]>([]);
  notice = signal('');
  private undoSnapshot: Order[] | null = null;

  // Free on-device AI assist: rules first, AI only fills gaps. No hosted API, no key.
  aiStatus = signal('AI assist: checking this device…');
  aiAction = signal<'prompt-download' | 'transformers-download' | null>(null);
  aiBusy = signal(false);
  private aiReady = signal<'prompt' | 'transformers' | null>(null);
  private aiDraft = signal<{ text: string; draft: Draft } | null>(null);
  private transformersGen: TransformersGenerator | null = null;
  private aiSeq = 0;
  private aiTimer: ReturnType<typeof setTimeout> | null = null;

  aiActionLabel = computed(() =>
    this.aiAction() === 'prompt-download'
      ? 'Download Chrome AI (~4 GB)'
      : 'Download AI model (~580 MB)',
  );

  constructor() {
    void this.initAi();
    effect(() => {
      const text = this.paste();
      const rules = this.rulesDraft();
      const ready = this.aiReady();
      if (this.aiTimer) clearTimeout(this.aiTimer);
      if (!ready) return;
      this.aiTimer = setTimeout(() => {
        if (rules.missing.length && text.trim().length >= 8) void this.enrich(text, rules);
        else this.aiStatus.set(this.aiReadyMessage());
      }, 700);
    });
  }

  private aiReadyMessage(): string {
    return this.aiReady() === 'prompt'
      ? 'AI assist: on-device (Chrome). It fills gaps the rules miss. Data stays on this device.'
      : 'AI assist: on-device model ready. It fills gaps the rules miss. Data stays on this device.';
  }

  private async initAi() {
    const availability = await promptApiAvailability();
    if (availability === 'available') {
      this.aiReady.set('prompt');
      this.aiStatus.set(this.aiReadyMessage());
      return;
    }
    if (availability === 'downloadable' || availability === 'downloading') {
      // Never auto-download ~4 GB: explicit opt-in only.
      this.aiAction.set('prompt-download');
      this.aiStatus.set(
        'AI assist: Chrome can download its on-device AI (~4 GB, Wi-Fi recommended). Smart rules are active meanwhile. Data stays on this device.',
      );
      return;
    }
    const gpu = await webGpuStatus();
    if (gpu.gpu && gpu.shaderF16) {
      this.aiAction.set('transformers-download');
      this.aiStatus.set(
        'AI assist: optional on-device AI. One ~580 MB download (Wi-Fi recommended), then it runs on your device. Smart rules are active meanwhile.',
      );
    } else {
      this.aiStatus.set(
        'AI unavailable on this device. Smart rules active. Data stays on this device.',
      );
    }
  }

  async downloadAi() {
    const action = this.aiAction();
    if (!action || this.aiBusy()) return;
    this.aiBusy.set(true);
    const text = this.paste();
    const rules = this.rulesDraft();
    try {
      if (action === 'prompt-download') {
        this.aiStatus.set('AI assist: downloading Chrome on-device AI (~4 GB)…');
        const raw = await runPromptApi(text, rules.missing, {
          timeoutMs: 600000,
          onDownloadProgress: (loaded) => {
            if (loaded > 0 && loaded <= 1) {
              this.aiStatus.set(
                `AI assist: downloading Chrome on-device AI, ${Math.round(loaded * 100)}%`,
              );
            }
          },
        });
        this.aiReady.set('prompt');
        this.aiAction.set(null);
        this.applyAiResult(text, rules, raw);
      } else {
        this.transformersGen = await loadTransformersModel((status) =>
          this.aiStatus.set(`AI assist: ${status}`),
        );
        this.aiReady.set('transformers');
        this.aiAction.set(null);
        this.aiStatus.set(this.aiReadyMessage());
        if (rules.missing.length && text.trim().length >= 8) await this.enrich(text, rules);
      }
    } catch {
      this.aiStatus.set(
        'AI could not run on this device. Smart rules result shown. Data stays on this device.',
      );
    } finally {
      this.aiBusy.set(false);
    }
  }

  private applyAiResult(text: string, rules: Draft, raw: unknown) {
    const merged = mergeAiDraft(rules, raw, text);
    this.aiDraft.set({ text, draft: merged });
    const filled = rules.missing.length - merged.missing.length;
    this.aiStatus.set(
      filled > 0
        ? `AI assist: on-device. Filled ${filled} missing field${filled === 1 ? '' : 's'}. Data stays on this device.`
        : 'AI assist: on-device. Nothing more found, smart rules result shown.',
    );
  }

  private async enrich(text: string, rules: Draft) {
    const seq = ++this.aiSeq;
    this.aiStatus.set('AI assist: reading on this device…');
    try {
      const raw =
        this.aiReady() === 'prompt'
          ? await runPromptApi(text, rules.missing)
          : this.transformersGen
            ? await runTransformers(this.transformersGen, text, rules.missing)
            : null;
      if (seq !== this.aiSeq || this.paste() !== text) return; // a newer paste wins
      if (raw === null) throw new Error('AI not ready');
      this.applyAiResult(text, rules, raw);
    } catch {
      if (seq !== this.aiSeq || this.paste() !== text) return;
      this.aiStatus.set('AI could not run. Smart rules result shown. Data stays on this device.');
    }
  }

  rulesDraft = computed<Draft>(() => parseChat(this.paste()));
  draft = computed<Draft>(() => {
    const ai = this.aiDraft();
    return ai && ai.text === this.paste() ? ai.draft : this.rulesDraft();
  });
  totals = computed(() => computeTotals(this.orders(), this.todayStr));
  counts = computed(() => {
    const o = this.orders();
    return {
      all: o.length,
      new: o.filter((x) => x.status === 'new').length,
      confirmed: o.filter((x) => x.status === 'confirmed').length,
      dispatched: o.filter((x) => x.status === 'dispatched').length,
      delivered: o.filter((x) => x.status === 'delivered').length,
      returned: o.filter((x) => x.status === 'returned').length,
    };
  });
  visible = computed(() => {
    const f = this.filter();
    const q = this.search().toLowerCase();
    return this.orders().filter(
      (o) =>
        (f === 'all' || o.status === f) &&
        (!q || `${o.name} ${o.phone} ${o.city} ${o.items} ${o.id}`.toLowerCase().includes(q)),
    );
  });
  selected = computed(() => this.orders().find((o) => o.id === this.selectedId()) ?? null);

  private load(): Order[] {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Order[];
        // Drop untouched demo rows from the old seed; keep real and edited orders.
        return saved
          .filter((o) => !(o.synthetic && DEMO_SEED_KEYS.has(`${o.id}|${o.phone}|${o.amount}`)))
          .map((o) => {
            const { synthetic, ...rest } = o;
            return rest as Order;
          });
      }
    } catch {
      /* first visit */
    }
    return [];
  }
  private save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.orders()));
    } catch {
      /* storage full/blocked */
    }
  }
  private mutate(fn: (list: Order[]) => Order[]) {
    this.orders.update(fn);
    this.save();
  }

  addDraft() {
    const d = this.draft();
    if (!this.paste().trim()) return;
    const next =
      Math.max(1000, ...this.orders().map((o) => parseInt(o.id.replace(/\D/g, ''), 10) || 0)) + 1;
    const id = 'P-' + next;
    const order: Order = {
      id,
      createdAt: this.todayStr,
      name: d.name || 'Name not found',
      phone: d.phone,
      city: d.city,
      address: d.address,
      items: d.items || 'Item not found',
      qty: d.qty,
      amount: d.amount,
      advance: d.advance,
      payment: d.payment,
      status: 'new',
      tid: '',
      shotHash: '',
    };
    this.mutate((list) => [order, ...list]);
    this.selectedId.set(id);
    this.justAddedId.set(id);
    this.dupWarnings.set([]);
    this.notice.set(`Order ${id} added. Anything not found is blank. Nothing was guessed.`);
    document.getElementById('book')?.scrollIntoView({ behavior: 'smooth' });
  }

  setStatus(order: Order, status: OrderStatus) {
    this.mutate((list) => list.map((o) => (o.id === order.id ? { ...o, status } : o)));
  }

  toggleSelect(order: Order) {
    const opening = this.selectedId() !== order.id;
    this.selectedId.set(opening ? order.id : null);
    this.dupWarnings.set([]);
    if (opening) this.recheckDup(order.id);
  }

  focusPaste() {
    const el = document.getElementById('paste') as HTMLTextAreaElement | null;
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el?.focus({ preventScroll: true });
  }

  draftMeta(): string {
    const d = this.draft();
    const parts = [
      d.city || 'city not found',
      d.phone || 'phone not found',
      d.items
        ? d.items.replace(/\s*\d+\s*(piece|pcs|adad|set|pair|dozen)\s*$/i, '') +
          (d.qty > 1 ? ` ×${d.qty}` : '')
        : 'item not found',
      d.address || 'address not found',
      d.payment + (d.advance ? ` · advance ${this.fmt(d.advance)}` : ''),
    ];
    return parts.join(' · ');
  }

  updateField(order: Order, field: keyof Order, value: string) {
    const numeric = field === 'amount' || field === 'advance' || field === 'qty';
    this.mutate((list) =>
      list.map((o) =>
        o.id === order.id
          ? { ...o, [field]: numeric ? parseInt(value.replace(/\D/g, ''), 10) || 0 : value }
          : o,
      ),
    );
    if (field === 'tid') this.recheckDup(order.id);
  }

  remove(order: Order) {
    this.undoSnapshot = this.orders();
    this.mutate((list) => list.filter((o) => o.id !== order.id));
    this.selectedId.set(null);
    this.canUndo.set(true);
    this.notice.set(`Order ${order.id} deleted.`);
  }
  undo() {
    if (this.undoSnapshot) {
      this.orders.set(this.undoSnapshot);
      this.save();
      this.undoSnapshot = null;
      this.canUndo.set(false);
      this.notice.set('Restored.');
    }
  }

  private recheckDup(orderId: string) {
    const o = this.orders().find((x) => x.id === orderId);
    if (!o) return;
    this.dupWarnings.set(
      checkDuplicate(
        this.orders(),
        { tid: o.tid, shotHash: o.shotHash, amount: o.amount, phone: o.phone },
        o.id,
      ),
    );
  }

  async onScreenshot(order: Order, event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!window.isSecureContext || !crypto?.subtle) {
      this.notice.set(
        'Screenshot checking needs a secure page (https). You can still check by entering the TID.',
      );
      return;
    }
    const hash = await sha256Hex(file);
    this.mutate((list) => list.map((o) => (o.id === order.id ? { ...o, shotHash: hash } : o)));
    this.recheckDup(order.id);
    if (!this.dupWarnings().length) {
      this.notice.set(
        'Screenshot hash saved, image not stored. It has not been seen before. Still check the money in your wallet, a screenshot is not payment.',
      );
    }
    input.value = '';
  }

  exportCsv() {
    const blob = new Blob([toCsv(this.orders())], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `parchi-orders-${this.todayStr}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  fmt(n: number): string {
    return 'Rs ' + n.toLocaleString('en-PK');
  }
  balance(o: Order): number {
    return Math.max(0, o.amount - o.advance);
  }
  statusLabel(s: OrderStatus): string {
    return {
      new: 'New',
      confirmed: 'Confirmed',
      dispatched: 'Dispatched',
      delivered: 'Delivered',
      returned: 'Returned',
    }[s];
  }
}
