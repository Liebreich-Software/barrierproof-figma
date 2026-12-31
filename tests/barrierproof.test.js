"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const { alphaBlend, contrastRatio, evaluateContrast, suggestAccessibleHex, simulateColorBlindness, checkTargetSize, checkTypography, auditFigmaTree } = require("../src/wcagEngine");
const { renderEaaBfsgDossierHtml, toSarif } = require("../src/dossier");
const { verifyLicenseToken, resolveEntitlements, DEFAULT_ISSUER, DEFAULT_AUDIENCE, KEY_ID } = require("../src/license");

function makeJwt(claims) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const pubPem = publicKey.export({ type: "spki", format: "pem" });
  const hdr = Buffer.from(JSON.stringify({ alg: "EdDSA", typ: "JWT", kid: KEY_ID })).toString("base64url");
  const pay = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const sig = crypto.sign(null, Buffer.from(`${hdr}.${pay}`), privateKey).toString("base64url");
  return { token: `${hdr}.${pay}.${sig}`, pubPem };
}

test("manifest.json strictly enforces zero network access (allowedDomains: ['none'])", () => {
  const mf = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../manifest.json"), "utf8"));
  assert.deepEqual(mf.networkAccess, { allowedDomains: ["none"] });
  assert.equal(mf.api, "1.0.0");
  assert.ok(mf.editorType.includes("figma") && mf.editorType.includes("dev"));
  assert.equal(fs.existsSync(path.resolve(__dirname, "..", mf.main)), true);
  assert.equal(fs.existsSync(path.resolve(__dirname, "..", mf.ui)), true);
});

test("Exact W3C WCAG 2.2 contrast ratios incl. Porter-Duff alpha compositing", () => {
  assert.equal(Number(contrastRatio("#000000", "#ffffff").toFixed(2)), 21.0);
  assert.equal(Number(contrastRatio("#767676", "#ffffff").toFixed(2)), 4.54);
  assert.equal(evaluateContrast("#767676", "#ffffff", { fontSize: 14 }).passAA, true);
  assert.equal(evaluateContrast("#777777", "#ffffff", { fontSize: 14 }).passAA, false);
  assert.equal(evaluateContrast("#777777", "#ffffff", { fontSize: 24 }).passAA, true);

  // Alpha blend: 50% black over white = ~#808080 -> ~3.95:1 (FAILS 4.5:1 AA normal text!)
  const blended = alphaBlend({ r: 0, g: 0, b: 0, a: 0.5 }, "#ffffff");
  assert.ok(Math.abs(blended.r - 0.5) < 0.01);
  assert.equal(evaluateContrast({ r: 0, g: 0, b: 0, a: 0.5 }, "#ffffff", { fontSize: 14 }).passAA, false);
});

test("SC 2.5.8 target size (23x24 fail vs 24x24 pass), typography & CVD matrices", () => {
  assert.equal(checkTargetSize({ width: 23, height: 24 }).passAA, false);
  assert.equal(checkTargetSize({ width: 24, height: 24 }).passAA, true);
  assert.equal(checkTargetSize({ width: 44, height: 44 }).passAAA, true);
  assert.equal(checkTypography({ fontSize: 11, lineHeight: 16 }).passMinSize, false);
  assert.equal(checkTypography({ fontSize: 14, lineHeight: 21 }).passMinSize, true);

  const p = simulateColorBlindness("#ff0000", "protanopia");
  const d = simulateColorBlindness("#00ff00", "deuteranopia");
  const t = simulateColorBlindness("#0000ff", "tritanopia");
  const a = simulateColorBlindness("#ff0000", "achromatopsia");
  assert.ok(/^#[0-9a-f]{6}$/.test(p.hex) && p.hex !== "#ff0000");
  assert.ok(d.hex !== "#00ff00" && t.hex !== "#0000ff");
  assert.equal(a.r, a.g);
  assert.equal(a.g, a.b);
});

test("Hue-preserving nearest-passing accessible color suggestion", () => {
  const fix = suggestAccessibleHex("#94a3b8", "#ffffff", 4.5);
  assert.ok(contrastRatio(fix, "#ffffff") >= 4.5, `suggested ${fix} failed 4.5:1`);
  const darkFix = suggestAccessibleHex("#475569", "#0f172a", 4.5);
  assert.ok(contrastRatio(darkFix, "#0f172a") >= 4.5, `suggested ${darkFix} failed 4.5:1`);
  assert.equal(suggestAccessibleHex("#000000", "#ffffff", 4.5), "#000000");
});

test("Tree audit + XSS-escaped § 14 BFSG / EAA Annex-3 dossier + SARIF 2.1.0", () => {
  const res = auditFigmaTree([
    { id: "1", name: "<script>alert(1)</script>", type: "TEXT", color: "#999999", background: "#ffffff", fontSize: 11 },
    { id: "2", name: "Close Icon Button", type: "FRAME", width: 20, height: 20 },
    { id: "3", name: "Primary CTA", type: "TEXT", color: "#ffffff", background: "#0f172a", fontSize: 16, width: 120, height: 44, interactive: true },
  ]);
  assert.equal(res.errorCount, 2);
  assert.equal(res.warningCount, 1);
  assert.ok(res.score < 100);

  const sha = crypto.createHash("sha256").update(JSON.stringify(res)).digest("hex");
  const html = renderEaaBfsgDossierHtml("<b>Checkout</b>", res, { sha256: sha });
  assert.ok(html.includes("default-src 'none'"));
  assert.ok(!html.includes("<script>alert(1)</script>"));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(html.includes(sha));
  assert.equal(toSarif("checkout.fig", res).version, "2.1.0");
});

test("Offline Ed25519 license verifier fails closed & keeps core checks free forever", () => {
  const now = Math.floor(Date.now() / 1000);
  const base = { iss: DEFAULT_ISSUER, aud: DEFAULT_AUDIENCE, sub: "LB-FP", plan: "agency", iat: now - 5, exp: now + 3600 };
  const good = makeJwt(base);
  const ok = verifyLicenseToken(good.token, { publicKeyPem: good.pubPem });
  assert.equal(ok.valid, true);
  assert.equal(resolveEntitlements(ok).whiteLabelDossier, true);

  const free = resolveEntitlements(verifyLicenseToken(""));
  assert.equal(free.unlimitedContrastChecks, true);
  assert.equal(free.targetSizeChecks, true);
  assert.equal(free.eaaBfsgDossierExport, false);

  assert.equal(verifyLicenseToken(good.token.slice(0, -1) + (good.token.endsWith("A") ? "B" : "A"), { publicKeyPem: good.pubPem }).valid, false);
  const wrongAud = makeJwt({ ...base, aud: "vscode-zeromermaid-studio" });
  assert.equal(verifyLicenseToken(wrongAud.token, { publicKeyPem: wrongAud.pubPem }).reason, "wrong_audience");
  const exp = makeJwt({ ...base, iat: now - 7200, exp: now - 10 });
  assert.equal(verifyLicenseToken(exp.token, { publicKeyPem: exp.pubPem }).reason, "expired_token");
  const algNone = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString("base64url")}.${good.token.split(".")[1]}.`;
  assert.equal(verifyLicenseToken(algNone, { publicKeyPem: good.pubPem }).valid, false);
});

test("Cover WCAG math parity (#94a3b8 = 2.56:1, #62728a = 4.89:1) & exact ui.html WebCrypto verifier fail-closed", async () => {
  assert.equal(evaluateContrast("#94a3b8", "#ffffff", { fontSize: 14 }).ratio, 2.56);
  assert.equal(evaluateContrast("#62728a", "#ffffff", { fontSize: 14 }).ratio, 4.89);

  // Extract the exact verifyUiJwt function shipped inside ui.html and run it against Node 22 WebCrypto
  const uiHtml = fs.readFileSync(path.resolve(__dirname, "../ui.html"), "utf8");
  const m = uiHtml.match(/(async function verifyUiJwt\([\s\S]*?\n  \})/);
  assert.ok(m, "verifyUiJwt not found in ui.html");
  const verifyUiJwt = new Function("return (" + m[1] + ")")();

  const kp = crypto.generateKeyPairSync("ed25519");
  const spkiB64 = kp.publicKey.export({ type: "spki", format: "der" }).toString("base64");
  const sign = (hdrObj, payObj) => {
    const h = Buffer.from(JSON.stringify(hdrObj)).toString("base64url");
    const p = Buffer.from(JSON.stringify(payObj)).toString("base64url");
    const s = crypto.sign(null, Buffer.from(`${h}.${p}`), kp.privateKey).toString("base64url");
    return `${h}.${p}.${s}`;
  };
  const now = Math.floor(Date.now() / 1000);
  const okHdr = { alg: "EdDSA", typ: "JWT", kid: KEY_ID };
  const okClaims = { iss: DEFAULT_ISSUER, aud: DEFAULT_AUDIENCE, plan: "studio", iat: now - 5, exp: now + 3600 };

  // Valid unpadded JWT (exercises base64url padding fix!)
  const validTok = sign(okHdr, okClaims);
  assert.equal((await verifyUiJwt(validTok, crypto.webcrypto.subtle, spkiB64, now)).valid, true);
  assert.equal((await verifyUiJwt(validTok, crypto.webcrypto.subtle, spkiB64, now)).tier, "studio");

  // Missing exp MUST fail closed (no perpetual bypass!)
  const noExp = { iss: DEFAULT_ISSUER, aud: DEFAULT_AUDIENCE, plan: "studio", iat: now - 5 };
  assert.equal((await verifyUiJwt(sign(okHdr, noExp), crypto.webcrypto.subtle, spkiB64, now)).reason, "expired_or_missing_exp");

  // Wrong alg, wrong kid, unknown plan, future nbf, expired exp
  assert.equal((await verifyUiJwt(sign({ alg: "HS256", kid: KEY_ID }, okClaims), crypto.webcrypto.subtle, spkiB64, now)).reason, "unsupported_algorithm");
  assert.equal((await verifyUiJwt(sign({ alg: "EdDSA", kid: "wrong-kid" }, okClaims), crypto.webcrypto.subtle, spkiB64, now)).reason, "unknown_key_id");
  assert.equal((await verifyUiJwt(sign(okHdr, { ...okClaims, plan: "godmode" }), crypto.webcrypto.subtle, spkiB64, now)).reason, "invalid_plan");
  assert.equal((await verifyUiJwt(sign(okHdr, { ...okClaims, nbf: now + 900 }), crypto.webcrypto.subtle, spkiB64, now)).reason, "not_yet_valid");
  assert.equal((await verifyUiJwt(sign(okHdr, { ...okClaims, exp: now - 1 }), crypto.webcrypto.subtle, spkiB64, now)).reason, "expired_or_missing_exp");
});

test("S04 Regressions #13-#14: translucent alpha compositing, code.js opacity, UI/Node WCAG & license plan parity", async () => {
  const vm = require("node:vm");
  const { flattenBackground } = require("../src/wcagEngine");

  // #13 Translucent bg composited over backdrop before luminance & contrast ratio
  const rOverWhite = contrastRatio("#ffffff", { r: 0, g: 0, b: 0, a: 0.5 });
  assert.ok(rOverWhite > 3.9 && rOverWhite < 4.05, `expected ~3.98:1, got ${rOverWhite}`);
  const evFail = evaluateContrast("#ffffff", { r: 0, g: 0, b: 0, a: 0.5 }, { fontSize: 14 });
  assert.equal(evFail.passAA, false);
  assert.equal(evFail.ratio, 3.98);
  assert.equal(contrastRatio("#ffffff", { r: 0, g: 0, b: 0, a: 0.5 }, "#000000"), 21);
  assert.equal(evaluateContrast("#ffffff", { r: 0, g: 0, b: 0, a: 0.5 }, { fontSize: 14, backdrop: "#000000" }).passAA, true);
  assert.equal(evaluateContrast("#ffffff", "#00000080", { fontSize: 14 }).passAA, false);
  assert.deepEqual(
    { r: Number(flattenBackground("#00000080", "#ffffff").r.toFixed(2)) },
    { r: 0.5 }
  );
  // suggestAccessibleHex must satisfy AA against the composited backdrop
  const fixOnTrans = suggestAccessibleHex("#ffffff", { r: 0, g: 0, b: 0, a: 0.5 }, 4.5, "#ffffff");
  assert.ok(contrastRatio(fixOnTrans, { r: 0, g: 0, b: 0, a: 0.5 }, "#ffffff") >= 4.5);

  // auditFigmaTree threads backdrop and node opacity accurately
  const treeRes = auditFigmaTree([
    { id: "t1", name: "TransBg", type: "TEXT", color: "#ffffff", background: { r: 0, g: 0, b: 0, a: 0.5 }, fontSize: 14 },
    { id: "t2", name: "LowNodeOpacity", type: "TEXT", color: "#000000", background: "#ffffff", opacity: 0.5, fontSize: 14 },
  ], "#ffffff");
  assert.equal(treeRes.errorCount, 2);
  assert.equal(treeRes.findings[0].backgroundHex, "#808080");
  assert.equal(treeRes.findings[1].currentHex, "#808080");

  // code.js respects translucent ancestor fills and node/ancestor opacity
  const codeSrc = fs.readFileSync(path.resolve(__dirname, "../code.js"), "utf8");
  let posted = null;
  const semiFrame = {
    type: "FRAME",
    visible: true,
    opacity: 0.5,
    fills: [{ type: "SOLID", visible: true, color: { r: 0, g: 0, b: 0 }, opacity: 1 }],
    parent: { type: "PAGE" },
    children: [],
  };
  const whiteText = {
    id: "txt1",
    name: "Label",
    type: "TEXT",
    visible: true,
    opacity: 1,
    fontSize: 14,
    fontWeight: 400,
    width: 100,
    height: 20,
    fills: [{ type: "SOLID", visible: true, color: { r: 1, g: 1, b: 1 }, opacity: 1 }],
    parent: semiFrame,
  };
  semiFrame.children = [whiteText];
  const ctx = {
    __html__: "",
    figma: {
      showUI() {},
      currentPage: { name: "P1", selection: [], children: [semiFrame], backgrounds: [{ type: "SOLID", visible: true, color: { r: 1, g: 1, b: 1 }, opacity: 1 }] },
      ui: { onmessage: null, postMessage(m) { posted = m; } },
      getNodeByIdAsync: async () => null,
      notify() {},
      viewport: { scrollAndZoomIntoView() {} },
    },
  };
  vm.runInNewContext(codeSrc, ctx);
  assert.ok(posted && posted.nodes.length === 1);
  assert.equal(posted.nodes[0].background, "#808080");
  assert.equal(evaluateContrast(posted.nodes[0].color, posted.nodes[0].background, { backdrop: posted.pageBg }).passAA, false);

  // #14 Node <-> UI parity for ALL license plans (studio, agency, enterprise + rejected tiers)
  const uiHtml = fs.readFileSync(path.resolve(__dirname, "../ui.html"), "utf8");
  const m = uiHtml.match(/(async function verifyUiJwt\([\s\S]*?\n  \})/);
  assert.ok(m, "verifyUiJwt not found in ui.html");
  const verifyUiJwt = new Function("return (" + m[1] + ")")();
  const kp = crypto.generateKeyPairSync("ed25519");
  const spkiB64 = kp.publicKey.export({ type: "spki", format: "der" }).toString("base64");
  const pubPem = kp.publicKey.export({ type: "spki", format: "pem" });
  const now = Math.floor(Date.now() / 1000);
  const sign = (hdr, pay) => {
    const h = Buffer.from(JSON.stringify(hdr)).toString("base64url");
    const p = Buffer.from(JSON.stringify(pay)).toString("base64url");
    const s = crypto.sign(null, Buffer.from(`${h}.${p}`), kp.privateKey).toString("base64url");
    return `${h}.${p}.${s}`;
  };
  for (const plan of ["studio", "agency", "enterprise", "free", "godmode", ""]) {
    const tok = sign({ alg: "EdDSA", typ: "JWT", kid: KEY_ID }, { iss: DEFAULT_ISSUER, aud: DEFAULT_AUDIENCE, plan, iat: now - 5, exp: now + 3600 });
    const uiRes = await verifyUiJwt(tok, crypto.webcrypto.subtle, spkiB64, now);
    const nodeRes = verifyLicenseToken(tok, { publicKeyPem: pubPem, nowMs: now * 1000 });
    assert.equal(uiRes.valid, nodeRes.valid, `parity mismatch for plan=${plan}`);
    assert.equal(uiRes.tier || "free", nodeRes.tier, `tier mismatch for plan=${plan}`);
    if (["studio", "agency", "enterprise"].includes(plan)) {
      assert.equal(uiRes.valid, true);
      assert.equal(uiRes.tier, plan);
    } else {
      assert.equal(uiRes.valid, false);
    }
  }
  // Verify ui.html translucent-bg contrast formula matches Node wcagEngine.js
  const uiMath = uiHtml.match(/const c01 =[\s\S]*?const ratio = [\s\S]*?\};/);
  assert.ok(uiMath, "ui.html contrast math not found");
  const uiRatio = new Function(`${uiMath[0]} return ratio;`)();
  assert.equal(Number(uiRatio("#ffffff", { r: 0, g: 0, b: 0, a: 0.5 }, "#ffffff").toFixed(4)), Number(contrastRatio("#ffffff", { r: 0, g: 0, b: 0, a: 0.5 }, "#ffffff").toFixed(4)));
  assert.equal(Number(uiRatio("#ffffff", { r: 0, g: 0, b: 0, a: 0.5 }, "#000000").toFixed(4)), 21);
});
