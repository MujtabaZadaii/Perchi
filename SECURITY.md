# Security Policy

## Reporting a Vulnerability

Please do not report security vulnerabilities in public GitHub issues.

Use GitHub's **Private vulnerability reporting** tab on this repository (`https://github.com/MujtabaZadaii/Perchi/security/advisories/new`) or contact the maintainer through GitHub (`@MujtabaZadaii`).

Include a clear description, reproduction steps, and potential impact. You will receive an acknowledgement as soon as possible.

## Security Model & Scope

- **Local-only storage:** Order data is stored exclusively in browser `localStorage` on the user's device. There is no backend server, database, or account system.
- **No WhatsApp API or credentials:** Parchi never connects to WhatsApp, Meta, or any payment wallet API.
- **Screenshot hashing:** Payment screenshot duplicate checks compute a SHA-256 hash in the browser via Web Crypto (`crypto.subtle`). Images are never uploaded or stored.
- **Honest verification limit:** An edited or re-compressed screenshot produces a different SHA-256 hash. Parchi treats the JazzCash / Easypaisa TID as the primary duplicate identifier and always reminds sellers to verify funds directly in their wallet.
- **Optional on-device AI:** By default, only local rule-based parsing runs. The optional Transformers.js model (`onnx-community/Qwen3-0.6B-ONNX`) loads from jsDelivr only after explicit user opt-in. Model output is validated field-by-field against the customer's original message before use.
- **No secrets or hosted APIs:** No API keys, tokens, or hosted inference endpoints are embedded in this repository.
