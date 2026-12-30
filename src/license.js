"use strict";

/**
 * Offline Ed25519 EdDSA JWT license verifier (Node/CLI) pinned to
 * Liebreich Software JWKS key (`lb-ed25519-50b16adf70182856`).
 * Zero private keys, zero network egress, zero phone-home.
 */
const crypto = require("crypto");

const DEFAULT_ISSUER = "liebreich-software:barrierproof-figma";
const DEFAULT_AUDIENCE = "figma-barrierproof";
const KEY_ID = "lb-ed25519-50b16adf70182856";
const VALID_PLANS = new Set(["studio", "agency", "enterprise"]);
const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;
const PINNED_PUBLISHER_PUBLIC_KEY_PEM =
  "-----BEGIN PUBLIC KEY-----\n" +
  "MCowBQYDK2VwAyEAYXoDkjDQ/L2ZxGi3ycL5bSykm+/UXZis7uuraX4P5n8=\n" +
  "-----END PUBLIC KEY-----\n";

function fail(reason) { return { valid: false, tier: "free", reason, claims: null }; }

function decodeB64u(seg) {
  if (typeof seg !== "string" || !seg || !BASE64URL_RE.test(seg)) throw new Error("invalid_base64url");
  const buf = Buffer.from(seg, "base64url");
  if (buf.toString("base64url") !== seg) throw new Error("non_canonical_base64url");
  return buf;
}

function verifyLicenseToken(token, options) {
  const opts = options || {};
  const pem = Object.prototype.hasOwnProperty.call(opts, "publicKeyPem") ? opts.publicKeyPem : PINNED_PUBLISHER_PUBLIC_KEY_PEM;
  if (typeof token !== "string" || !token.trim()) return fail("missing_token");
  const parts = token.trim().split(".");
  if (parts.length !== 3) return fail("malformed_jwt_segments");
  let hdrBuf, payBuf, sigBuf;
  try { hdrBuf = decodeB64u(parts[0]); payBuf = decodeB64u(parts[1]); sigBuf = decodeB64u(parts[2]); }
  catch (_e) { return fail("malformed_base64url"); }
  if (sigBuf.length !== 64) return fail("invalid_signature_length");

  let pub;
  try {
    pub = crypto.createPublicKey(pem);
    if (pub.asymmetricKeyType !== "ed25519") return fail("invalid_key_alg");
  } catch (_e) { return fail("invalid_public_key"); }

  let hdr;
  try { hdr = JSON.parse(hdrBuf.toString("utf8")); } catch (_e) { return fail("malformed_header"); }
  if (!hdr || hdr.alg !== "EdDSA" || (hdr.typ && hdr.typ !== "JWT")) return fail("unsupported_algorithm");
  if (hdr.kid && hdr.kid !== KEY_ID && !opts.allowAnyKid) return fail("unknown_key_id");

  if (!crypto.verify(null, Buffer.from(`${parts[0]}.${parts[1]}`, "utf8"), pub, sigBuf)) return fail("invalid_signature");

  let claims;
  try { claims = JSON.parse(payBuf.toString("utf8")); } catch (_e) { return fail("malformed_payload"); }
  const nowSec = Math.floor((typeof opts.nowMs === "number" ? opts.nowMs : Date.now()) / 1000);
  if (claims.iss !== (opts.issuer || DEFAULT_ISSUER)) return fail("wrong_issuer");
  if (claims.aud !== (opts.audience || DEFAULT_AUDIENCE)) return fail("wrong_audience");
  if (!VALID_PLANS.has(claims.plan)) return fail("invalid_plan");
  if (typeof claims.exp !== "number" || claims.exp <= nowSec) return fail("expired_token");
  if (typeof claims.iat !== "number" || claims.iat > nowSec + 300) return fail("invalid_iat");
  return { valid: true, tier: claims.plan, reason: "ok", claims };
}

function resolveEntitlements(res) {
  const tier = res && res.valid && VALID_PLANS.has(res.tier) ? res.tier : "free";
  const isPaid = tier !== "free";
  const isAgency = tier === "agency" || tier === "enterprise";
  return {
    tier,
    // FREE FOREVER — ZERO check caps (solves Stark's #1 1-star paywall complaint!)
    unlimitedContrastChecks: true,
    targetSizeChecks: true,
    colorblindSimulation: true,
    huePreservingFixSuggestions: true,
    // Studio Flat (€99/yr unlimited seats, 1 org)
    eaaBfsgDossierExport: isPaid,
    sarifAndHandoffExport: isPaid,
    // Agency White-Label (€299/yr unlimited seats + clients)
    whiteLabelDossier: isAgency,
  };
}

module.exports = { KEY_ID, DEFAULT_ISSUER, DEFAULT_AUDIENCE, VALID_PLANS, PINNED_PUBLISHER_PUBLIC_KEY_PEM, verifyLicenseToken, resolveEntitlements };
