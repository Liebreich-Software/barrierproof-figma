"use strict";

/**
 * BarrierProof Figma Plugin Main Sandbox (`manifest.json: main`).
 * Extracts visible text/interactive nodes from selection or current page,
 * computes exact WCAG 2.2 checks locally (allowedDomains: ["none"]), and
 * applies 1-click accessible color fixes directly onto Figma layers.
 */
figma.showUI(__html__, { width: 440, height: 640, title: "BarrierProof — EAA & WCAG 2.2" });

function clamp01(x) {
  return Math.max(0, Math.min(1, Number(x) || 0));
}

function nodeOpacity(node) {
  return node && typeof node.opacity === "number" ? clamp01(node.opacity) : 1;
}

function solidFill(node) {
  const fills = node && node.fills;
  if (!Array.isArray(fills)) return null;
  for (let i = fills.length - 1; i >= 0; i--) {
    const f = fills[i];
    if (f && f.visible !== false && f.type === "SOLID" && f.color) {
      const fOp = f.opacity === undefined ? 1 : clamp01(f.opacity);
      return { r: clamp01(f.color.r), g: clamp01(f.color.g), b: clamp01(f.color.b), a: fOp };
    }
  }
  return null;
}

function blendOver(fg, bg) {
  const aOut = fg.a + bg.a * (1 - fg.a);
  if (aOut <= 0) return { r: 1, g: 1, b: 1, a: 1 };
  return {
    r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / aOut,
    g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / aOut,
    b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / aOut,
    a: aOut,
  };
}

function getPageBackdrop() {
  const bgs = figma.currentPage && figma.currentPage.backgrounds;
  if (Array.isArray(bgs)) {
    for (let i = bgs.length - 1; i >= 0; i--) {
      const f = bgs[i];
      if (f && f.visible !== false && f.type === "SOLID" && f.color) {
        const op = f.opacity === undefined ? 1 : clamp01(f.opacity);
        return blendOver({ r: clamp01(f.color.r), g: clamp01(f.color.g), b: clamp01(f.color.b), a: op }, { r: 1, g: 1, b: 1, a: 1 });
      }
    }
  }
  return { r: 1, g: 1, b: 1, a: 1 };
}

function computeCompositedPair(node, pageBg) {
  const ancestors = [];
  let cur = node.parent;
  while (cur && cur.type !== "PAGE" && cur.type !== "DOCUMENT") {
    ancestors.push(cur);
    cur = cur.parent;
  }
  ancestors.reverse(); // outermost -> immediate parent
  const bgAt = [pageBg];
  for (let i = 0; i < ancestors.length; i++) {
    const anc = ancestors[i];
    const sf = solidFill(anc);
    const op = nodeOpacity(anc);
    const prev = bgAt[i];
    bgAt.push(sf ? blendOver({ r: sf.r, g: sf.g, b: sf.b, a: sf.a * op }, prev) : prev);
  }
  const effectiveBg = bgAt[ancestors.length];
  const tf = solidFill(node);
  let effectiveFg = null;
  if (tf) {
    let fg = blendOver({ r: tf.r, g: tf.g, b: tf.b, a: tf.a * nodeOpacity(node) }, effectiveBg);
    for (let i = ancestors.length - 1; i >= 0; i--) {
      const op = nodeOpacity(ancestors[i]);
      if (op < 1) fg = blendOver({ r: fg.r, g: fg.g, b: fg.b, a: op }, bgAt[i]);
    }
    effectiveFg = { r: fg.r, g: fg.g, b: fg.b, a: 1 };
  }
  return { fg: effectiveFg, bg: toHex(effectiveBg) };
}

function toHex(c) {
  const h = (x) => Math.round(clamp01(x) * 255).toString(16).padStart(2, "0");
  return "#" + h(c.r) + h(c.g) + h(c.b);
}

function hexToRgb01(hex) {
  const s = String(hex).replace("#", "");
  return { r: parseInt(s.slice(0, 2), 16) / 255, g: parseInt(s.slice(2, 4), 16) / 255, b: parseInt(s.slice(4, 6), 16) / 255 };
}

function collectNodes(roots, out, pageBg) {
  for (const n of roots) {
    if (!n || n.visible === false) continue;
    if (n.type === "TEXT") {
      const pair = computeCompositedPair(n, pageBg);
      out.push({
        id: n.id,
        name: n.name,
        type: "TEXT",
        color: pair.fg,
        background: pair.bg,
        backdrop: toHex(pageBg),
        fontSize: typeof n.fontSize === "number" ? n.fontSize : 14,
        fontWeight: typeof n.fontWeight === "number" ? n.fontWeight : 400,
        width: n.width,
        height: n.height,
      });
    } else if (/(?:button|btn|link|icon|toggle|checkbox|radio|input|tab|chip|cta|close)/i.test(n.name || "")) {
      out.push({ id: n.id, name: n.name, type: n.type, interactive: true, width: n.width, height: n.height });
    }
    if ("children" in n && Array.isArray(n.children) && out.length < 1500) {
      collectNodes(n.children, out, pageBg);
    }
  }
}

function sendScan() {
  const roots = figma.currentPage.selection.length > 0 ? figma.currentPage.selection : figma.currentPage.children;
  const pageBg = getPageBackdrop();
  const nodes = [];
  collectNodes(roots, nodes, pageBg);
  figma.ui.postMessage({ type: "nodes", pageName: figma.currentPage.name, pageBg: toHex(pageBg), nodes });
}

figma.ui.onmessage = async (msg) => {
  if (msg.type === "scan") sendScan();
  if (msg.type === "applyColor" && msg.nodeId && msg.hex) {
    const node = await figma.getNodeByIdAsync(msg.nodeId);
    if (node && "fills" in node) {
      node.fills = [{ type: "SOLID", color: hexToRgb01(msg.hex) }];
      figma.notify("BarrierProof: Applied accessible color " + msg.hex);
      sendScan();
    }
  }
  if (msg.type === "focus" && msg.nodeId) {
    const node = await figma.getNodeByIdAsync(msg.nodeId);
    if (node) {
      figma.currentPage.selection = [node];
      figma.viewport.scrollAndZoomIntoView([node]);
    }
  }
};

sendScan();
