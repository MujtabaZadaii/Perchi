<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="Parchi order book for WhatsApp sellers turning a Roman Urdu chat order into a structured entry with Rs 2,000, house E65, Karachi, COD, and phone flagged as not found">
</p>

<p align="center">
  <a href="https://github.com/MujtabaZadaii/Perchi/actions/workflows/ci.yml"><img src="https://github.com/MujtabaZadaii/Perchi/actions/workflows/ci.yml/badge.svg" alt="CI Status"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-12140f?style=flat-square" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/Angular-22-12140f?style=flat-square" alt="Angular 22">
  <img src="https://img.shields.io/badge/data-local%20only-1e6b3a?style=flat-square" alt="Data stored locally only">
  <img src="https://img.shields.io/badge/WhatsApp%20API-none-5a5e55?style=flat-square" alt="No WhatsApp API required">
</p>

<p align="center">
  <a href="https://mujtabazadaii.github.io/Perchi/"><strong>Live Demo</strong></a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#how-it-works">How It Works</a> ·
  <a href="#on-device-ai-assist-optional">On-Device AI</a> ·
  <a href="./CONTRIBUTING.md">Contributing</a>
</p>

**Parchi** is a free, offline-first order book for sellers who take orders over chat. Paste a customer message written in English or Roman Urdu and Parchi extracts a structured entry, flags anything missing instead of guessing, checks payment TIDs and screenshots for duplicates, and stores everything locally in your browser with CSV backup.

## Proof

<table>
  <tr>
    <td width="64%" valign="top">
      <img src="./assets/readme/preview-hero-desktop.png" width="100%" alt="Parchi desktop view parsing an English order message into Bilal Ahmed, Rs 6,200, Karachi, black kurta medium x2, COD">
      <br><sub><b>Desktop:</b> English order parsed instantly on device.</sub>
    </td>
    <td width="36%" valign="top">
      <img src="./assets/readme/preview-romanurdu-mobile.png" width="100%" alt="Parchi mobile view parsing a Roman Urdu message with typos into Mujtaba, Rs 2,000, Karachi, house E65, and flagging phone not found">
      <br><sub><b>Mobile:</b> Roman Urdu with typos (<code>chaiye</code>, <code>2000 hazar</code>, <code>hosue</code>). Missing phone stays blank.</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="./assets/readme/preview-duplicate-check.png" width="100%" alt="Parchi order detail flagging a reused JazzCash transaction ID already attached to another order">
  <br><sub><b>Duplicate payment blocker:</b> Reused TIDs and exact screenshot hashes trigger a block warning before dispatch.</sub>
</p>

## Why it is different

- **Zero WhatsApp connection:** No API setup, no account login, no business verification, and no cloud database holding your customer list.
- **Built for real Roman Urdu:** Handles typos (`hosue`, `chaiye`, `kimat`, `adres`, `fone`), Pakistani numbers (`+92`, `0092`, `03xx`), 29 cities plus aliases (`khi`, `lhr`, `isb`, `pindi`, `rwp`, `fsd`), and amount grammar (`hazar`, `lakh`, `sau`, `dedh`, `dhai`, `sawa`, `paune`, `saade`, `bayana`, `baqi`, and redundant units like `2000 hazar`).
- **Never guesses:** Missing phone numbers, addresses, names, or amounts remain blank and are flagged in the draft. A budget ceiling like `2000 tak ka` is not treated as an order total.
- **Honest duplicate checks:** Computes a SHA-256 hash of payment screenshots via Web Crypto (`crypto.subtle`) without saving the image, and tracks JazzCash / Easypaisa TIDs across orders.

## How it works

<p align="center">
  <img src="./assets/readme/how-it-works.svg" width="100%" alt="Parchi four-step pipeline: paste message, instant offline rules parse, optional validated on-device AI to fill gaps, and local order book with CSV export and duplicate checks">
</p>

1. **Paste a chat message** in English, Roman Urdu, or a mix of both.
2. **Rules parse first** (`src/app/order.ts`): instant, deterministic, offline, works on every phone.
3. **Optional on-device AI fills gaps** (`src/app/ai-assist.ts`): only runs for missing fields and every suggestion is checked against the customer's original message before use.
4. **Manage your order book** (`localStorage`): update status (`New`, `Confirmed`, `Dispatched`, `Delivered`, `Returned`), track COD due, filter/search, undo deletes, check TIDs/screenshots, and export UTF-8 BOM CSV.

## On-device AI assist (optional)

No hosted AI API, no API key, no usage cost, and order data never leaves the device.

| Tier | Engine | When it runs | Download |
|------|--------|--------------|----------|
| **Default** | Smart rules (`src/app/order.ts`) | Always first, every browser, offline | None |
| **Optional 1** | Chrome Prompt API (Gemini Nano) | Only when desktop Chrome already has it (or user clicks download) | ~4 GB (explicit opt-in) |
| **Optional 2** | Transformers.js + `Qwen3-0.6B-ONNX` (`q4f16`, WebGPU) | Only on WebGPU + `shader-f16` devices after clicking download | ~580 MB from jsDelivr (explicit opt-in) |

Every AI-returned value is validated by `validateAiFields()` against tokens, phone digits, payment cues, and derivable amounts from the customer's own message. Hallucinated fields are dropped; honest rule results are never overwritten.

## Quick start

Requirements: **Node.js** `22.22.3+` or `24 LTS` and **npm** `10+`.

```bash
git clone https://github.com/MujtabaZadaii/Perchi.git
cd Perchi
npm ci
npm start
```

Open `http://localhost:4200`.

### Scripts

| Command | Purpose |
|---------|---------|
| `npm start` | Run local dev server |
| `npm run typecheck` | Type-check app and test specs with `tsc --noEmit` |
| `npm run format:check` | Verify formatting with Prettier |
| `npm test -- --watch=false` | Run unit tests (Vitest) |
| `npm run build` | Production build to `dist/whatsapp-order-rescue/browser` |
| `node scripts/make-preview.mjs` | Bundle a single-file offline preview HTML into `dist/parchi-preview.html` |

## Limitations & honesty notes

- **A screenshot is not payment proof:** An edited or re-compressed image produces a different SHA-256 hash. Parchi only flags exact file matches and reused TIDs; always verify funds directly in your JazzCash, Easypaisa, or bank wallet.
- **Browser-only storage:** Clearing browser site data clears `localStorage`. Export the CSV regularly as your backup.
- **Localhost/HTTPS for hashing:** Browser Web Crypto (`crypto.subtle`) requires a secure context (`https://` or `localhost`) for screenshot hashing. TID duplicate checks work everywhere.
- **Trademark notice:** Brand name is **Parchi** (WhatsApp cannot be used in a product name). Parchi is not affiliated with, endorsed by, or sponsored by WhatsApp or Meta Platforms, Inc.

## Project structure

```text
src/
├── index.html              # SEO, Open Graph, Twitter Card, Schema.org JSON-LD
├── styles.css              # Design tokens and base typography (Archivo Variable)
└── app/
    ├── order.ts            # Offline English + Roman Urdu parser, totals, CSV, SHA-256
    ├── order.spec.ts       # Parser, duplicate check, totals, and CSV unit tests
    ├── ai-assist.ts        # Optional on-device AI + field-level source validation
    ├── ai-assist.spec.ts   # Validation and safe merge unit tests
    ├── app.ts / app.html   # Standalone Angular 22 UI shell with signals
    └── app.css             # App layout and responsive styles
public/
├── favicon.svg             # Brand mark
├── og-image.svg / .png     # Social preview image (1200x630)
├── robots.txt              # Search and AI crawler directives
├── sitemap.xml             # XML sitemap
├── llms.txt                # Concise summary for AI systems
└── site.webmanifest        # Web app manifest
```

## Contributing

Contributions, Roman Urdu edge cases, and bug reports are welcome. See [CONTRIBUTING.md](./CONTRIBUTING.md), [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md), and [SECURITY.md](./SECURITY.md).

## License

[MIT](./LICENSE) © 2026 [MujtabaZadaii](https://github.com/MujtabaZadaii)
