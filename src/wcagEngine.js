"use strict";

/**
 * Exact W3C WCAG 2.2 contrast, alpha-compositing, SC 2.5.8 target size,
 * typography, Viénot colorblindness simulation, hue-preserving color solver,
 * and Figma frame tree auditor. Zero dependencies, zero network access.
 */
function clamp01(x) {
  return Math.max(0, Math.min(1, Number(x) || 0));
}

function parseColor(input) {
  if (input && typeof input === "object" && typeof input.r === "number") {
    return {
      r: clamp01(input.r),
      g: clamp01(input.g),
      b: clamp01(input.b),
      a: input.a === undefined ? 1 : clamp01(input.a),
    };
  }
  const s = String(input || "").trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(s)) {
    return {
      r: parseInt(s[0] + s[0], 16) / 255,
      g: parseInt(s[1] + s[1], 16) / 255,
      b: parseInt(s[2] + s[2], 16) / 255,
      a: 1,
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(s) || /^[0-9a-fA-F]{8}$/.test(s)) {
    return {
      r: parseInt(s.slice(0, 2), 16) / 255,
      g: parseInt(s.slice(2, 4), 16) / 255,
      b: parseInt(s.slice(4, 6), 16) / 255,
      a: s.length === 8 ? parseInt(s.slice(6, 8), 16) / 255 : 1,
    };
  }
  throw new Error(`invalid_color:${input}`);
}

function rgbToHex(rgb) {
  const to2 = (x) => Math.round(clamp01(x) * 255).toString(16).padStart(2, "0");
  return `#${to2(rgb.r)}${to2(rgb.g)}${to2(rgb.b)}`.toLowerCase();
}

// Porter-Duff source-over alpha compositing
function alphaBlend(fgInput, bgInput) {
  const fg = parseColor(fgInput);
  const bg = parseColor(bgInput);
  const aOut = fg.a + bg.a * (1 - fg.a);
  if (aOut <= 0) return { r: 1, g: 1, b: 1, a: 1 };
  return {
    r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / aOut,
    g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / aOut,
    b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / aOut,
    a: aOut,
  };
}

// Exact W3C WCAG 2.2 sRGB linearization threshold = 0.04045
function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function relativeLuminance(color) {
  const c = parseColor(color);
  return 0.2126 * srgbToLinear(c.r) + 0.7152 * srgbToLinear(c.g) + 0.0722 * srgbToLinear(c.b);
}

function flattenBackground(bgInput, backdropInput) {
  const backdrop = parseColor(backdropInput === undefined ? "#ffffff" : backdropInput);
  const opaqueBackdrop = backdrop.a >= 1
    ? { r: backdrop.r, g: backdrop.g, b: backdrop.b, a: 1 }
    : alphaBlend(backdrop, { r: 1, g: 1, b: 1, a: 1 });
  if (Array.isArray(bgInput)) {
    return bgInput.reduce((acc, layer) => alphaBlend(layer, acc), opaqueBackdrop);
  }
  const bg = parseColor(bgInput);
  return bg.a >= 1
    ? { r: bg.r, g: bg.g, b: bg.b, a: 1 }
    : alphaBlend(bg, opaqueBackdrop);
}

function contrastRatio(fgInput, bgInput, backdropInput) {
  const effectiveBg = flattenBackground(bgInput, backdropInput);
  const blendedFg = alphaBlend(fgInput, effectiveBg);
  const l1 = relativeLuminance(blendedFg);
  const l2 = relativeLuminance(effectiveBg);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function evaluateContrast(fgInput, bgInput, options) {
  const opts = options || {};
  const fontSize = typeof opts.fontSize === "number" ? opts.fontSize : 14;
  const fontWeight = typeof opts.fontWeight === "number" ? opts.fontWeight : 400;
  const isUiComponent = Boolean(opts.isUiComponent);
  const backdrop = opts.backdrop !== undefined ? opts.backdrop : "#ffffff";
  const isLarge = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
  const ratio = contrastRatio(fgInput, bgInput, backdrop);
  const aaMin = isUiComponent ? 3.0 : isLarge ? 3.0 : 4.5;
  const aaaMin = isUiComponent ? 4.5 : isLarge ? 4.5 : 7.0;
  return {
    ratio: Number(ratio.toFixed(2)),
    isLarge,
    aaMin,
    aaaMin,
    passAA: ratio >= aaMin,
    passAAA: ratio >= aaaMin,
  };
}

function rgbToHsl(rgb) {
  const r = clamp01(rgb.r), g = clamp01(rgb.g), b = clamp01(rgb.b);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4;
    }
    h /= 6;
  }
  return { h, s, l };
}

function hslToRgb(hsl) {
  const h = hsl.h, s = clamp01(hsl.s), l = clamp01(hsl.l);
  if (s === 0) return { r: l, g: l, b: l, a: 1 };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t0) => {
    let t = t0;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return { r: hue2rgb(h + 1 / 3), g: hue2rgb(h), b: hue2rgb(h - 1 / 3), a: 1 };
}

function suggestAccessibleHex(fgInput, bgInput, targetRatio, backdropInput) {
  const target = typeof targetRatio === "number" ? targetRatio : 4.5;
  const bg = flattenBackground(bgInput, backdropInput);
  const fg = alphaBlend(fgInput, bg);
  if (contrastRatio(fg, bg) >= target) return rgbToHex(fg);

  const hsl = rgbToHsl(fg);
  const bgLum = relativeLuminance(bg);
  // Test moving darker and lighter preserving hue & saturation; pick closest passing lightness.
  const candidates = [];
  for (const dir of [-1, 1]) {
    let best = null;
    for (let step = 1; step <= 100; step++) {
      const nl = hsl.l + dir * (step / 100);
      if (nl < 0 || nl > 1) break;
      const cand = hslToRgb({ h: hsl.h, s: hsl.s, l: nl });
      if (contrastRatio(cand, bg) >= target) {
        best = { hex: rgbToHex(cand), dist: step, ratio: contrastRatio(cand, bg) };
        break;
      }
    }
    if (best) candidates.push(best);
  }
  if (candidates.length > 0) {
    candidates.sort((a, b) => a.dist - b.dist);
    return candidates[0].hex;
  }
  return bgLum > 0.5 ? "#000000" : "#ffffff";
}

// Viénot (1999) + Rec.709 color vision deficiency simulation matrices
const CVD_MATRICES = {
  protanopia: [
    0.56667, 0.43333, 0.0,
    0.55833, 0.44167, 0.0,
    0.0, 0.24167, 0.75833,
  ],
  deuteranopia: [
    0.625, 0.375, 0.0,
    0.7, 0.3, 0.0,
    0.0, 0.3, 0.7,
  ],
  tritanopia: [
    0.95, 0.05, 0.0,
    0.0, 0.43333, 0.56667,
    0.0, 0.475, 0.525,
  ],
  achromatopsia: [
    0.2126, 0.7152, 0.0722,
    0.2126, 0.7152, 0.0722,
    0.2126, 0.7152, 0.0722,
  ],
};

function simulateColorBlindness(color, mode) {
  const m = CVD_MATRICES[String(mode || "").toLowerCase()];
  if (!m) throw new Error(`unknown_cvd_mode:${mode}`);
  const c = parseColor(color);
  const out = {
    r: clamp01(c.r * m[0] + c.g * m[1] + c.b * m[2]),
    g: clamp01(c.r * m[3] + c.g * m[4] + c.b * m[5]),
    b: clamp01(c.r * m[6] + c.g * m[7] + c.b * m[8]),
    a: c.a,
  };
  return { ...out, hex: rgbToHex(out) };
}

function checkTargetSize(node) {
  const w = Number(node.width) || 0;
  const h = Number(node.height) || 0;
  const passAA = w >= 24 && h >= 24;
  const passAAA = w >= 44 && h >= 44;
  return { width: w, height: h, passAA, passAAA };
}

function isInteractiveNode(node) {
  if (node.interactive === true) return true;
  return /(?:button|btn|link|icon|toggle|checkbox|radio|input|tab|chip|cta|close)/i.test(String(node.name || ""));
}

function checkTypography(node) {
  const size = Number(node.fontSize) || 16;
  const lh = typeof node.lineHeight === "number" ? node.lineHeight : size * 1.5;
  const ratio = lh / Math.max(1, size);
  return {
    fontSize: size,
    lineHeightRatio: Number(ratio.toFixed(2)),
    passMinSize: size >= 12,
    passLineHeight: ratio >= 1.4,
  };
}

function auditFigmaTree(nodes, pageBg) {
  const list = Array.isArray(nodes) ? nodes : [];
  const backdrop = pageBg || "#ffffff";
  const findings = [];
  let checksRun = 0;
  let checksPassed = 0;

  for (const node of list) {
    const nodeBackdrop = node.backdrop || backdrop;
    const rawBg = Array.isArray(node.backgroundLayers)
      ? node.backgroundLayers
      : (node.background || nodeBackdrop);
    const effectiveBg = flattenBackground(rawBg, nodeBackdrop);
    const bgHex = rgbToHex(effectiveBg);
    if (node.type === "TEXT" && node.color) {
      checksRun++;
      const parsedFg = parseColor(node.color);
      const nodeOpacity = typeof node.opacity === "number" ? clamp01(node.opacity) : 1;
      const effectiveFgInput = { r: parsedFg.r, g: parsedFg.g, b: parsedFg.b, a: parsedFg.a * nodeOpacity };
      const effectiveFg = alphaBlend(effectiveFgInput, effectiveBg);
      const ev = evaluateContrast(effectiveFgInput, rawBg, {
        fontSize: node.fontSize,
        fontWeight: node.fontWeight,
        backdrop: nodeBackdrop,
      });
      if (ev.passAA) {
        checksPassed++;
      } else {
        const fixHex = suggestAccessibleHex(effectiveFgInput, rawBg, ev.aaMin, nodeBackdrop);
        const curHex = rgbToHex(effectiveFg);
        findings.push({
          ruleId: ev.isLarge ? "WCAG-1.4.3-LARGE-CONTRAST" : "WCAG-1.4.3-TEXT-CONTRAST",
          sc: "1.4.3",
          severity: "error",
          nodeId: node.id || "unknown",
          nodeName: node.name || "Text",
          message: `Contrast ${ev.ratio}:1 below AA ${ev.aaMin}:1 (${curHex} on ${bgHex}).`,
          currentHex: curHex,
          backgroundHex: bgHex,
          suggestedHex: fixHex,
          handoffCss: `color: ${fixHex}; /* was ${curHex}, ${ev.ratio}:1 -> >=${ev.aaMin}:1 */`,
        });
      }
      const typo = checkTypography(node);
      if (!typo.passMinSize) {
        checksRun++;
        findings.push({
          ruleId: "WCAG-READABILITY-MIN-SIZE",
          sc: "1.4.4",
          severity: "warning",
          nodeId: node.id || "unknown",
          nodeName: node.name || "Text",
          message: `Font size ${typo.fontSize}px < 12px readability floor.`,
          handoffCss: `font-size: max(12px, 0.75rem);`,
        });
      }
    }
    if (isInteractiveNode(node) && typeof node.width === "number" && typeof node.height === "number") {
      checksRun++;
      const ts = checkTargetSize(node);
      if (ts.passAA) {
        checksPassed++;
      } else {
        findings.push({
          ruleId: "WCAG-2.5.8-TARGET-SIZE",
          sc: "2.5.8",
          severity: "error",
          nodeId: node.id || "unknown",
          nodeName: node.name || "Control",
          message: `Interactive target ${ts.width}x${ts.height}px < 24x24px minimum (SC 2.5.8).`,
          handoffCss: `min-width: 24px; min-height: 24px; /* recommend 44x44px AAA */`,
        });
      }
    }
  }

  const score = checksRun === 0 ? 100 : Math.round((checksPassed / checksRun) * 100);
  const grade = score >= 95 ? "A+" : score >= 85 ? "A" : score >= 70 ? "B" : score >= 50 ? "C" : "D";
  return {
    checksRun,
    checksPassed,
    failedCount: findings.length,
    errorCount: findings.filter((f) => f.severity === "error").length,
    warningCount: findings.filter((f) => f.severity === "warning").length,
    score,
    grade,
    findings,
  };
}

module.exports = {
  parseColor,
  rgbToHex,
  alphaBlend,
  flattenBackground,
  relativeLuminance,
  contrastRatio,
  evaluateContrast,
  suggestAccessibleHex,
  simulateColorBlindness,
  checkTargetSize,
  checkTypography,
  auditFigmaTree,
  CVD_MATRICES,
};
