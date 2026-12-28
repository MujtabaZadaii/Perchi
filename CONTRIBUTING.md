# Contributing to Parchi

Thanks for contributing to Parchi. Bug reports, Roman Urdu parsing edge cases, tests, and pull requests are welcome.

## Development setup

Requirements: Node.js 22.12+ (or 24 LTS) and npm 10+.

```bash
git clone https://github.com/MujtabaZadaii/Perchi.git
cd Perchi
npm ci
npm start
```

Open `http://localhost:4200`.

## Checks to run before opening a PR

```bash
npm run typecheck
npm run format:check
npm test -- --watch=false
npm run build
```

All four checks run in CI on every push and pull request.

## Adding parser or AI validation cases

- Smart rules live in `src/app/order.ts`. Add unit tests in `src/app/order.spec.ts` with anonymized or synthetic chat messages (never paste real customer phone numbers or home addresses).
- Never make the parser guess a missing phone number, name, city, address, or amount. Missing fields must stay blank and be reported in `draft.missing`.
- Optional on-device AI logic lives in `src/app/ai-assist.ts`. Any field returned by a model must be verified by `validateAiFields()` against the customer's original message before merging.

## Pull request guidelines

1. Keep changes focused on one issue or feature.
2. Add or update unit tests for behavior changes.
3. Follow the existing formatting (`.prettierrc` and `.editorconfig`).
4. Do not commit screenshots of real customer data, API keys, or local environment files.
