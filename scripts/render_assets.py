#!/usr/bin/env python3
"""Render crisp 128x128 Figma icon + 1920x960 Figma Community cover for BarrierProof."""
import json
import pathlib
import subprocess
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
MKT = ROOT / "marketplace_assets"
MKT.mkdir(parents=True, exist_ok=True)

# Pull exact WCAG 2.2 ratios directly from src/wcagEngine.js — zero hardcoded math!
_calc = json.loads(
    subprocess.check_output(
        [
            "node",
            "-e",
            (
                "const w=require('./src/wcagEngine');"
                "const fg='#94a3b8', bg='#ffffff';"
                "const r0=w.evaluateContrast(fg,bg,{fontSize:14}).ratio;"
                "const fix=w.suggestAccessibleHex(fg,bg,4.5);"
                "const r1=w.evaluateContrast(fix,bg,{fontSize:14}).ratio;"
                "console.log(JSON.stringify({fg,bg,r0,fix,r1}));"
            ),
        ],
        cwd=str(ROOT),
        text=True,
    )
)


def _font(size: int, bold: bool = False):
    c = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
    return ImageFont.truetype(c, size) if pathlib.Path(c).is_file() else ImageFont.load_default()


# 1. 128x128 crisp Figma Plugin Icon
icon = Image.new("RGBA", (128, 128), (11, 17, 32, 255))
di = ImageDraw.Draw(icon)
di.rounded_rectangle([10, 10, 118, 118], radius=24, fill=(17, 24, 39, 255), outline=(56, 189, 248, 255), width=4)
# Stylized contrast circle split + check
di.pieslice([28, 28, 100, 100], 90, 270, fill=(56, 189, 248, 255))
di.pieslice([28, 28, 100, 100], 270, 90, fill=(248, 250, 252, 255))
di.ellipse([48, 48, 80, 80], fill=(11, 17, 32, 255))
di.line([(55, 65), (62, 72), (76, 56)], fill=(34, 197, 94, 255), width=5)
icon.save(MKT / "icon-128x128.png", "PNG")

# 2. 1920x960 Figma Community Cover (exact 2:1 ratio, crisp zero-slop layout)
cov = Image.new("RGB", (1920, 960), (11, 17, 32))
dc = ImageDraw.Draw(cov)
# Subtle vertical divider accent
dc.rectangle([0, 0, 1920, 10], fill=(2, 132, 199))
dc.rounded_rectangle([96, 118, 510, 162], radius=22, fill=(15, 23, 42), outline=(56, 189, 248), width=2)
dc.text((120, 130), "FIGMA + DEV MODE  ·  ZERO NETWORK", fill=(125, 211, 252), font=_font(16, True))

dc.text((96, 210), "BarrierProof", fill=(248, 250, 252), font=_font(92, True))
dc.text((96, 328), "EAA & WCAG 2.2 AA Audit — Zero Check Caps.", fill=(56, 189, 248), font=_font(33, True))
dc.text((96, 396), "Exact W3C contrast + alpha blend, SC 2.5.8 target sizes,", fill=(203, 213, 225), font=_font(26))
dc.text((96, 436), "4-mode CVD simulation & hue-preserving 1-click fixes.", fill=(203, 213, 225), font=_font(26))

bullets = [
    "FREE Forever: Unlimited checks, zero login, zero paywall",
    "Studio Flat (€99/yr): Unlimited seats · EAA/BFSG Dossier PDF",
    "Agency (€299/yr): White-label Annex-3 + SARIF 2.1.0 CI",
]
by = 532
for idx, txt in enumerate(bullets):
    col = (34, 197, 94) if idx == 0 else (56, 189, 248)
    dc.ellipse([96, by + 6, 114, by + 24], fill=col)
    dc.text((132, by), txt, fill=(226, 232, 240), font=_font(24, idx == 0))
    by += 54

dc.rounded_rectangle([96, 742, 790, 814], radius=12, fill=(17, 24, 39), outline=(51, 65, 85), width=2)
dc.text((126, 764), "vs. Per-Seat $198–$8,400/yr  ->  Flat Team €99/yr", fill=(134, 239, 172), font=_font(22, True))

# Right mockup panel (Plugin UI)
dc.rounded_rectangle([1080, 108, 1824, 852], radius=24, fill=(17, 24, 39), outline=(51, 65, 85), width=3)
dc.text((1128, 148), "Checkout Frame", fill=(248, 250, 252), font=_font(26, True))
dc.rounded_rectangle([1520, 144, 1780, 186], radius=18, fill=(2, 132, 199))
dc.text((1548, 155), "allowedDomains: none", fill=(255, 255, 255), font=_font(16, True))

# KPI cards
for i, (lbl, val, col) in enumerate([("Score", "84/100 (B)", (56, 189, 248)), ("Errors", "2", (248, 113, 113)), ("Checks", "11/13", (74, 222, 128))]):
    kx = 1128 + i * 224
    dc.rounded_rectangle([kx, 222, kx + 204, 326], radius=12, fill=(15, 23, 42), outline=(30, 41, 59), width=2)
    dc.text((kx + 20, 238), lbl, fill=(148, 163, 184), font=_font(18))
    dc.text((kx + 20, 272), val, fill=col, font=_font(28, True))

# Finding card 1
dc.rounded_rectangle([1128, 360, 1776, 540], radius=14, fill=(15, 23, 42), outline=(248, 113, 113), width=2)
dc.text((1156, 384), "[WCAG-1.4.3] Helper Caption", fill=(248, 113, 113), font=_font(22, True))
dc.text((1156, 424), f"Contrast {_calc['r0']:.2f}:1 below AA 4.5:1 ({_calc['fg']} on {_calc['bg']})", fill=(203, 213, 225), font=_font(19))
dc.rounded_rectangle([1156, 470, 1510, 514], radius=8, fill=(2, 132, 199))
dc.text((1180, 481), f"Apply Fix  {_calc['fix']} ({_calc['r1']:.2f}:1)", fill=(255, 255, 255), font=_font(18, True))
dc.rounded_rectangle([1526, 470, 1666, 514], radius=8, fill=(30, 41, 59), outline=(71, 85, 105))
dc.text((1562, 481), "Locate", fill=(226, 232, 240), font=_font(18))

# Finding card 2
dc.rounded_rectangle([1128, 568, 1776, 704], radius=14, fill=(15, 23, 42), outline=(248, 113, 113), width=2)
dc.text((1156, 592), "[WCAG-2.5.8] Close Icon Button", fill=(248, 113, 113), font=_font(22, True))
dc.text((1156, 632), "Target size 20x20px < 24x24px minimum (SC 2.5.8)", fill=(203, 213, 225), font=_font(19))
dc.text((1156, 666), "CSS: min-width: 24px; min-height: 24px;", fill=(125, 211, 252), font=_font(16))

# Bottom dossier ribbon
dc.rounded_rectangle([1128, 738, 1776, 812], radius=12, fill=(15, 23, 42), outline=(34, 197, 94), width=2)
dc.text((1154, 764), "§ 14 BFSG / EAA Annex-3 Dossier  ·  SHA-256  ·  SARIF 2.1.0", fill=(134, 239, 172), font=_font(17, True))

cov.save(MKT / "cover-1920x960.png", "PNG")
print("ASSETS_OK:", (MKT / "icon-128x128.png").stat().st_size, (MKT / "cover-1920x960.png").stat().st_size)
