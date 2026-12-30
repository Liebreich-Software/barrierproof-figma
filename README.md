# BarrierProof — EAA & WCAG 2.2 Accessibility Audit (Figma Plugin)

![BarrierProof Cover — WCAG 2.2 AA & § 14 BFSG](https://raw.githubusercontent.com/Liebreich-Software/barrierproof-figma/main/marketplace_assets/cover-1920x960.png)

Zero-network Figma & Dev Mode accessibility audit plugin (`allowedDomains: ["none"]`). Exact W3C WCAG 2.2 AA/AAA contrast (incl. alpha compositing, e.g. **`2.56:1` failing badge -> `#627793` `4.59:1` AA-safe fix** dynamically computed by `src/wcagEngine.js`), SC 2.5.8 `24x24px` target sizes, 4-mode CVD simulation, and optional printable § 14 BFSG / EU EAA Annex-3 compliance dossiers.

# BarrierProof — Figma Community Submission Kit (`v1.0.0`)

**Monetization Path (Verified vs `help.figma.com`):** Figma paused approving new creators for built-in paid Community resources (`15%` fee), so BarrierProof lists **FREE on Figma Community** (`0 €`, zero waitlist!) with **unlimited core accessibility checks** and optional **flat-team offline Ed25519 JWT activation via Stripe** (`Steuerbefreiung für Kleinunternehmer gemäß § 19 UStG.`):
- **Free Forever (`€0`):** Unlimited W3C WCAG 2.2 AA/AAA contrast (incl. alpha compositing), SC 2.5.8 `24×24px` target sizes, 4-mode CVD simulation, hue-preserving 1-click accessible hex fixes.
- **Studio Flat (`€99/yr`, unlimited designers, 1 org):** Printable § 14 BFSG / EU EAA Annex-3 Compliance Dossier (HTML/PDF + SHA-256 seal), SARIF 2.1.0 & Dev-Handoff CSS/ARIA JSON.
- **Agency White-Label (`€299/yr`, unlimited seats + clients):** Client-branded white-label Annex-3 dossiers.

## Store Metadata
- **Plugin Name:** `BarrierProof — EAA & WCAG 2.2 Accessibility Audit`
- **Tagline:** `Zero-network WCAG 2.2 AA, SC 2.5.8 target size & § 14 BFSG audit. Unlimited free checks. Flat team €99/yr.`
- **Category:** Accessibility / Design Systems / Development
- **Network Access:** `allowedDomains: ["none"]` (provably zero network egress!)
- **Assets Ready:** `marketplace_assets/icon-128x128.png` (`128×128`) · `marketplace_assets/cover-1920x960.png` (`1920×960`, exact `2:1`).
- **Publish Steps:** Replace `"id": "0000000000000000000"` in `manifest.json` via Figma Desktop `Plugins -> Development -> Import plugin from manifest...` -> Publish to Figma Community as FREE plugin (0% review blocker). *(Note: confirm `ui.html` WebCrypto `Ed25519` verify inside your current Figma Desktop Electron build before selling external JWTs.)*

## Release Assets & Verification
- Download `barrierproof-figma-1.0.0.zip` from [Releases](https://github.com/Liebreich-Software/barrierproof-figma/releases/tag/v1.0.0).
- Verify integrity against `SHA256SUMS.txt` and run tests: `node --test tests/barrierproof.test.js`.
- Support: `support@liebreichsoftware.com` · `https://liebreichsoftware.com/pricing/`
