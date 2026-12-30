"use strict";

/**
 * BarrierProof Figma Plugin Main Sandbox (`manifest.json: main`).
 * Extracts visible text/interactive nodes from selection or current page,
 * computes exact WCAG 2.2 checks locally (allowedDomains: ["none"]), and
 * applies 1-click accessible color fixes directly onto Figma layers.
 */
figma.showUI(__html__, { width: 440, height: 640, title: "BarrierProof — EAA & WCAG 2.2" });

function solidFill(node) {
  const fills = node && node.fills;
  if (!Array.isArray(fills)) return null;
  for (let i = fills.length - 1; i >= 0; i--) {
    const f = fills[i];
    if (f && f.visible !== false && f.type === "SOLID" && f.color) {
      return { r: f.color.r, g: f.color.g, b: f.color.b, a: f.opacity === undefined ? 1 : f.opacity };
    }
  }
  return null;
}

function findEffectiveBg(node) {
  let cur = node.parent;
  while (cur && cur.type !== "PAGE" && cur.type !== "DOCUMENT") {
    const sf = solidFill(cur);
    if (sf && sf.a >= 0.99) return toHex(sf);
    cur = cur.parent;
  }
  return "#ffffff";
}

function toHex(c) {
  const h = (x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, "0");
  return "#" + h(c.r) + h(c.g) + h(c.b);
}

function hexToRgb01(hex) {
  const s = String(hex).replace("#", "");
  return { r: parseInt(s.slice(0, 2), 16) / 255, g: parseInt(s.slice(2, 4), 16) / 255, b: parseInt(s.slice(4, 6), 16) / 255 };
}

function collectNodes(roots, out) {
  for (const n of roots) {
    if (!n || n.visible === false) continue;
    if (n.type === "TEXT") {
      const f = solidFill(n);
      out.push({
        id: n.id,
        name: n.name,
        type: "TEXT",
        color: f ? Object.assign({}, f) : null,
        background: findEffectiveBg(n),
        fontSize: typeof n.fontSize === "number" ? n.fontSize : 14,
        fontWeight: typeof n.fontWeight === "number" ? n.fontWeight : 400,
        width: n.width,
        height: n.height,
      });
    } else if (/(?:button|btn|link|icon|toggle|checkbox|radio|input|tab|chip|cta|close)/i.test(n.name || "")) {
      out.push({ id: n.id, name: n.name, type: n.type, interactive: true, width: n.width, height: n.height });
    }
    if ("children" in n && Array.isArray(n.children) && out.length < 1500) {
      collectNodes(n.children, out);
    }
  }
}

function sendScan() {
  const roots = figma.currentPage.selection.length > 0 ? figma.currentPage.selection : figma.currentPage.children;
  const nodes = [];
  collectNodes(roots, nodes);
  figma.ui.postMessage({ type: "nodes", pageName: figma.currentPage.name, nodes });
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
