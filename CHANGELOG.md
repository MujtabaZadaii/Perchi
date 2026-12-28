# Changelog

All notable changes to Parchi will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-28

### Added
- Instant offline rule-based parser (`parseChat`) supporting English and Roman Urdu orders, common typos, phone normalization (`+92` / `0092` / `03xx`), 29 Pakistani cities and aliases, and Roman Urdu amount grammar (`hazar`, `lakh`, `sau`, `dedh`, `dhai`, `sawa`, `paune`, `saade`, `bayana`, `baqi`).
- Strict anti-guessing policy: missing fields stay blank and are flagged in the draft instead of invented.
- Optional free on-device AI assist (`ai-assist.ts`): Chrome Prompt API (Gemini Nano) when available, or explicit opt-in Transformers.js (`Qwen3-0.6B-ONNX`, `q4f16`, WebGPU). Every AI-extracted field is verified against the customer's original message before merging.
- Local order book in browser `localStorage` with status workflow (`New`, `Confirmed`, `Dispatched`, `Delivered`, `Returned`), search, filters, undo delete, and UTF-8 BOM CSV export.
- Payment duplicate blocker using TID registry and client-side SHA-256 screenshot hashing (images are never stored).
- Full SEO and GEO metadata: Open Graph, Twitter Card, Schema.org JSON-LD (`WebApplication`, `SoftwareSourceCode`, `WebSite`, `Person`), `robots.txt`, `sitemap.xml`, `llms.txt`, and `site.webmanifest`.
- GitHub Actions CI (typecheck, format check, unit tests, production build), GitHub Pages deployment workflow, Dependabot config, issue templates, PR template, and open-source documentation.

