// SOFT STEP layered backgrounds (2026-12-08, pass 2).
// Replaces "one flat painted plate scrolling at 0.4" with depth bands that each move at their own speed,
// get paler and softer the farther away they are, and never repeat (every stretch of city comes from a seed).
//   ?bg=ink  = everything drawn in code (sky, 4 city bands, fog, street light)
//   ?bg=mix  = the painted plate kept as the far sky, the two nearest code bands in front of it
//   anything else = the old single plate, untouched.

export function mkParallax(A) {
  const MODE = A.mode;
  const CW = 640;
  const cache = new Map(), order = [];

  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function hashS(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  const rgb = (t, k, a) => `rgba(${Math.round(Math.min(255, t[0] * k))},${Math.round(Math.min(255, t[1] * k))},${Math.round(Math.min(255, t[2] * k))},${a == null ? 1 : a})`;

  // f = speed vs the street, base = screen y of its feet at zoom 1, res = paint resolution (low = soft, like distance)
  const BANDS = {
    sky2: { f: 0.05, base: 424, tone: [138, 146, 162], haze: 0.10, res: 0.7, d: 0 },
    far:  { f: 0.13, base: 436, tone: [98, 106, 122],  haze: 0.14, res: 1.0, d: 1 },
    mid:  { f: 0.28, base: 451, tone: [58, 64, 77],    haze: 0.06, res: 1.4, d: 2 },
    near: { f: 0.50, base: 465, tone: [24, 27, 34],    haze: 0.0,  res: 1.8, d: 3 },
  };
  const ORDER = ["sky2", "far", "mid", "near"];

  // ---------------------------------------------------------------- textures (made once)
  let BRICK = null, GRAIN = null;
  function textures(x) {
    if (BRICK) return;
    const b = document.createElement("canvas"); b.width = 48; b.height = 24; const bx = b.getContext("2d");
    const r = rng(9);
    for (let i = 0; i < 48 * 24 / 2; i++) { bx.fillStyle = `rgba(${r() < 0.5 ? "255,255,255" : "0,0,0"},${0.03 + r() * 0.05})`; bx.fillRect(r() * 48, r() * 24, 1 + r() * 2, 1); }
    bx.fillStyle = "rgba(0,0,0,.22)"; bx.fillRect(0, 5, 48, 1); bx.fillRect(0, 11, 48, 1); bx.fillRect(0, 17, 48, 1); bx.fillRect(0, 23, 48, 1);
    for (let row = 0; row < 4; row++) for (let k = 0; k < 4; k++) bx.fillRect((k * 12 + (row % 2) * 6) % 48, row * 6, 1, 5);
    BRICK = b;
    const g = document.createElement("canvas"); g.width = 64; g.height = 64; const gx = g.getContext("2d");
    for (let i = 0; i < 900; i++) { gx.fillStyle = `rgba(${r() < 0.5 ? "255,255,255" : "0,0,0"},${0.04 + r() * 0.06})`; gx.fillRect(r() * 64, r() * 64, 1, 1 + r() * 2); }
    GRAIN = g;
  }

  // ---------------------------------------------------------------- city pieces
  function windows(x, r, bx, top, w, base, B, kit, inset) {
    const d = B.d;
    const ww = [1.5, 3, 6, 9][d], wh = [2, 5, 9, 14][d], gx = [3, 4, 7, 10][d], gy = [4, 6, 9, 13][d];
    const sx = ww + gx, sy = wh + gy, cols = Math.max(1, Math.floor((w - inset * 2) / sx)), ox = bx + (w - cols * sx) / 2 + gx / 2;
    const litP = (kit.lit || 1) * [0.06, 0.05, 0.06, 0.07][d];
    const floorsLit = r() < 0.3;                                   // sometimes a whole floor is awake
    let fl = 0;
    for (let yy = top + 8 + d * 4; yy < base - wh - 8; yy += sy, fl++) {
      const hot = floorsLit && fl % 5 === 2;
      for (let i = 0; i < cols; i++) {
        const wx = ox + i * sx, lit = r() < (hot ? 0.6 : litP);
        if (lit) {
          const warm = r() < 0.72, a = 0.45 + r() * 0.5, col = warm ? "255,206,140" : "176,206,255";
          if (d >= 2) {                                            // soft spill around the pane
            const gg = x.createRadialGradient(wx + ww / 2, yy + wh / 2, 1, wx + ww / 2, yy + wh / 2, ww * 2.2);
            gg.addColorStop(0, `rgba(${col},${a * 0.22})`); gg.addColorStop(1, `rgba(${col},0)`); x.fillStyle = gg; x.fillRect(wx - ww * 2, yy - ww * 2, ww * 5, wh + ww * 4);
          }
          const pg = x.createLinearGradient(0, yy, 0, yy + wh); pg.addColorStop(0, `rgba(${col},${a})`); pg.addColorStop(1, `rgba(${col},${a * 0.55})`);
          x.fillStyle = pg; x.fillRect(wx, yy, ww, wh);
          if (d >= 2) {
            x.fillStyle = "rgba(12,12,14,.7)"; x.fillRect(wx + ww / 2 - 0.5, yy, 1, wh); x.fillRect(wx, yy + wh * 0.45, ww, 1);      // mullions
            if (r() < 0.45) { x.fillStyle = "rgba(14,12,12,.6)"; x.fillRect(wx, yy, ww, wh * (0.2 + r() * 0.5)); }                  // blind
            if (d === 3 && r() < 0.22) { x.fillStyle = "rgba(6,6,8,.88)"; x.beginPath(); x.ellipse(wx + ww * (0.3 + r() * 0.4), yy + wh * 0.55, ww * 0.16, wh * 0.22, 0, 0, 6.28); x.fill(); x.fillRect(wx + ww * 0.2, yy + wh * 0.7, ww * 0.6, wh * 0.3); }   // a figure in it
          }
        } else if (d >= 2) {
          x.fillStyle = rgb(B.tone, 0.55, 0.9); x.fillRect(wx, yy, ww, wh);
          x.fillStyle = "rgba(150,165,185,.07)"; x.fillRect(wx, yy, ww, wh * 0.35);                                                // sky caught in the glass
          if (d === 3) { x.fillStyle = rgb(B.tone, 1.9, 1); x.fillRect(wx - 1, yy + wh, ww + 2, 1.5); }                            // sill
          if (r() < 0.07) { x.strokeStyle = "rgba(180,190,205,.22)"; x.lineWidth = 0.7; x.beginPath(); x.moveTo(wx, yy); x.lineTo(wx + ww, yy + wh * 0.8); x.moveTo(wx + ww * 0.6, yy); x.lineTo(wx + ww * 0.1, yy + wh); x.stroke(); }
        }
      }
    }
  }
  function waterTower(x, cx, top, B, s) {
    const t = B.tone, w = 22 * s, h = 26 * s, legs = 14 * s;
    x.strokeStyle = rgb(t, 0.85); x.lineWidth = 1.4 * s; x.beginPath();
    x.moveTo(cx - w * 0.4, top); x.lineTo(cx - w * 0.35, top - legs); x.moveTo(cx + w * 0.4, top); x.lineTo(cx + w * 0.35, top - legs);
    x.moveTo(cx - w * 0.4, top); x.lineTo(cx + w * 0.35, top - legs); x.moveTo(cx + w * 0.4, top); x.lineTo(cx - w * 0.35, top - legs); x.stroke();
    const g = x.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0); g.addColorStop(0, rgb(t, 1.25)); g.addColorStop(1, rgb(t, 0.8));
    x.fillStyle = g; x.fillRect(cx - w / 2, top - legs - h, w, h);
    x.fillStyle = rgb(t, 0.6); for (let k = 0; k < 3; k++) x.fillRect(cx - w / 2, top - legs - h + h * (0.22 + k * 0.28), w, 1.2 * s);
    x.beginPath(); x.moveTo(cx - w / 2 - 2, top - legs - h); x.lineTo(cx, top - legs - h - 12 * s); x.lineTo(cx + w / 2 + 2, top - legs - h); x.closePath(); x.fillStyle = rgb(t, 0.9); x.fill();
  }
  function fireEscape(x, r, bx, top, w, base, B) {
    const ex = bx + w * (0.12 + r() * 0.3), ew = Math.min(w * 0.55, 74), step = 13 + 14 + 6;
    x.strokeStyle = "rgba(5,6,8,.96)";
    for (let yy = top + 28; yy < base - 44; yy += step) {
      x.lineWidth = 2.2; x.beginPath(); x.moveTo(ex - 5, yy + 18); x.lineTo(ex + ew + 5, yy + 18); x.stroke();
      x.lineWidth = 1; x.beginPath(); x.moveTo(ex - 5, yy + 9); x.lineTo(ex + ew + 5, yy + 9); for (let k = -4; k <= ew + 4; k += 5) { x.moveTo(ex + k, yy + 18); x.lineTo(ex + k, yy + 9); } x.stroke();
      x.lineWidth = 1.6; x.beginPath(); x.moveTo(ex + 8, yy + 18); x.lineTo(ex + ew - 8, yy + 18 + step); x.stroke();
      x.fillStyle = "rgba(150,165,185,.08)"; x.fillRect(ex - 5, yy + 17, ew + 10, 1);                                                // the lamp catches the rail
    }
  }
  function bladeSign(x, r, bx, top, base, B) {
    const words = ["HOTEL", "BAR", "PAWN", "LIQUOR", "24HR", "MOTEL", "NOODLES", "OPEN", "ROOMS", "DINER"], wd = words[Math.floor(r() * words.length)];
    const s = B.d === 3 ? 1 : 0.7, sw = 18 * s, lh = 15 * s, sh = wd.length * lh + 12 * s, sy = top + 26 + r() * Math.max(8, base - top - sh - 90);
    const on = r() < 0.72, dim = r() < 0.25;
    if (on) { const g = x.createRadialGradient(bx, sy + sh / 2, 2, bx, sy + sh / 2, sh * 0.9); g.addColorStop(0, `rgba(255,245,230,${dim ? 0.08 : 0.16})`); g.addColorStop(1, "rgba(255,245,230,0)"); x.fillStyle = g; x.fillRect(bx - sh, sy - sh * 0.4, sh * 2, sh * 1.8); }
    x.fillStyle = "rgba(8,8,11,.96)"; x.fillRect(bx - sw / 2, sy, sw, sh); x.fillRect(bx - 1, sy - 10, 2, 10); x.fillRect(bx - sw / 2 - 3, sy - 10, sw + 6, 2);
    x.font = `700 ${Math.round(12 * s)}px 'Helvetica Neue',Helvetica,Arial,sans-serif`; x.textAlign = "center";
    if (on) { x.shadowColor = "rgba(255,255,255,.9)"; x.shadowBlur = 8 * s; }
    x.fillStyle = on ? (dim ? "rgba(255,248,235,.5)" : "rgba(255,250,240,.96)") : "rgba(110,110,120,.4)";
    for (let i = 0; i < wd.length; i++) x.fillText(wd[i], bx, sy + 16 * s + i * lh);
    x.shadowBlur = 0; x.strokeStyle = on ? "rgba(255,255,255,.45)" : "rgba(80,80,90,.5)"; x.lineWidth = 1; x.strokeRect(bx - sw / 2 + 2, sy + 2, sw - 4, sh - 4);
  }
  function roofBillboard(x, r, bx, top, w, B) {
    const bw = Math.min(w * 0.9, 120), bh = 34 + r() * 16, lx = bx + (w - bw) / 2, ly = top - 22 - bh;
    x.strokeStyle = rgb(B.tone, 0.8); x.lineWidth = 1.4; x.beginPath();
    for (let k = 0; k <= 4; k++) { const px = lx + bw * k / 4; x.moveTo(px, top); x.lineTo(px, ly + bh); }
    x.moveTo(lx, top - 10); x.lineTo(lx + bw, top - 10); x.stroke();
    x.fillStyle = rgb(B.tone, 1.5); x.fillRect(lx, ly, bw, bh);
    x.fillStyle = "rgba(0,0,0,.35)"; for (let k = 0; k < 4; k++) x.fillRect(lx + r() * bw, ly, 2 + r() * 8, bh);                     // torn paper
    x.fillStyle = "rgba(255,255,255,.08)"; x.fillRect(lx, ly, bw, 3);
  }

  // one city building: body, texture, grime, cornice, windows, escapes, roof things
  function building(x, r, bx, w, h, B, kit) {
    const base = B.base, d = B.d, t = B.tone;
    const tiers = d <= 1 && r() < 0.35 ? 2 + Math.floor(r() * 2) : 1;                // setbacks on the taller ones
    // tiers drawn bottom up: each setback is narrower and centred on the one below
    let curTop = base, cx = bx, cw = w;
    for (let k = 0; k < tiers; k++) {
      const segH = k === tiers - 1 ? curTop - (base - h) : h * (k === 0 ? 0.55 : 0.25);
      const top = curTop - segH;
      const g = x.createLinearGradient(0, top, 0, base); g.addColorStop(0, rgb(t, 1.22)); g.addColorStop(0.6, rgb(t, 1)); g.addColorStop(1, rgb(t, 0.82));
      x.fillStyle = g; x.fillRect(cx, top, cw, curTop - top);
      if (d >= 2) {
        x.save(); x.beginPath(); x.rect(cx, top, cw, curTop - top); x.clip();
        x.globalAlpha = d === 3 ? 0.9 : 0.55; x.fillStyle = x.createPattern(BRICK, "repeat"); x.fillRect(cx, top, cw, curTop - top);
        x.globalAlpha = 1;
        for (let s = 0; s < 3; s++) { const gx = cx + r() * cw, gw = 3 + r() * 10, gl = 30 + r() * 120, gg = x.createLinearGradient(0, top, 0, top + gl); gg.addColorStop(0, "rgba(0,0,0,.22)"); gg.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = gg; x.fillRect(gx, top, gw, gl); }   // rain grime under the cornice
        x.restore();
      } else { x.save(); x.globalAlpha = 0.5; x.fillStyle = x.createPattern(GRAIN, "repeat"); x.fillRect(cx, top, cw, curTop - top); x.restore(); }
      // light from the street side edge, shadow on the other
      x.fillStyle = `rgba(175,190,210,${0.05 + d * 0.025})`; x.fillRect(cx + cw - 1.5, top, 1.5, curTop - top);
      x.fillStyle = "rgba(0,0,0,.18)"; x.fillRect(cx, top, Math.min(6, cw * 0.08), curTop - top);
      if (d >= 1) { x.fillStyle = rgb(t, 1.5); x.fillRect(cx - 2, top, cw + 4, 2 + d); x.fillStyle = rgb(t, 0.6); x.fillRect(cx - 2, top + 2 + d, cw + 4, 1.5 + d * 0.5); }   // cornice + its shadow
      windows(x, r, cx, top, cw, curTop, B, kit, 6);
      if (d === 3 && kit.escapes && k === 0 && r() < 0.6 && cw > 80) fireEscape(x, r, cx, top, cw, curTop, B);
      // roof
      const ro = r();
      if (k === tiers - 1) {
        if (d >= 1 && kit.towers && ro < 0.3 && cw > 46) waterTower(x, cx + cw * (0.25 + r() * 0.5), top, B, [0.5, 0.65, 0.9, 1.25][d]);
        else if (d >= 2 && kit.boards && ro < 0.5 && cw > 70) roofBillboard(x, r, cx, top, cw, B);
        else if (ro < 0.62) { x.fillStyle = rgb(t, 1.1); const aw = 8 + r() * 16; x.fillRect(cx + r() * (cw - aw), top - 6 - r() * 6, aw, 8 + r() * 6); }
        if (ro > 0.8 || (d <= 1 && ro > 0.55)) {
          const ax = cx + cw * (0.3 + r() * 0.4), ah = 14 + r() * (d <= 1 ? 60 : 28);
          x.strokeStyle = rgb(t, 1.3); x.lineWidth = d <= 1 ? 1 : 1.5; x.beginPath(); x.moveTo(ax, top); x.lineTo(ax, top - ah); x.stroke();
          x.fillStyle = "rgba(255,80,60,.8)"; x.fillRect(ax - 1.5, top - ah - 2, 3, 3);
        }
        if (d >= 2 && r() < 0.4) { x.fillStyle = rgb(t, 0.95); const cxx = cx + r() * (cw - 10); x.fillRect(cxx, top - 14, 7, 14); }   // chimney
      }
      curTop = top; cx = cx + cw * 0.15; cw = cw * 0.7;
    }
  }

  // ---------------------------------------------------------------- outdoor kits
  const CITY = {
    street: { towers: true, escapes: true, boards: false, lit: 0.9, gap: [1, 12], w: [[30, 70], [40, 90], [60, 130], [90, 170]], h: [[70, 200], [90, 240], [110, 280], [150, 340]] },
    neon:   { towers: true, escapes: true, boards: true, signs: true, lit: 1.4, gap: [1, 8], w: [[30, 70], [40, 90], [55, 120], [70, 140]], h: [[80, 220], [100, 260], [120, 300], [170, 380]] },
    gas:    { low: true, lit: 0.4, gap: [10, 60], w: [[40, 100], [50, 120], [70, 160], [100, 200]], h: [[30, 80], [30, 90], [40, 120], [50, 140]] },
    lot:    { towers: false, boards: true, mallbox: true, lit: 0.5, gap: [6, 40], w: [[40, 100], [50, 120], [80, 180], [120, 240]], h: [[60, 170], [60, 160], [60, 150], [50, 130]] },
  };
  function pylon(x, cx, B, r) {
    const t = B.tone, h = (110 + r() * 60) * (B.d / 3 + 0.5), b = B.base;
    x.strokeStyle = rgb(t, 1.15); x.lineWidth = 1.5; x.beginPath();
    x.moveTo(cx - 16, b); x.lineTo(cx - 4, b - h); x.moveTo(cx + 16, b); x.lineTo(cx + 4, b - h);
    for (let y = b; y > b - h + 10; y -= 22) { const k = (b - y) / h, w1 = 16 - 12 * k, w2 = 16 - 12 * Math.min(1, (b - y + 22) / h); x.moveTo(cx - w1, y); x.lineTo(cx + w2, y - 22); x.moveTo(cx + w1, y); x.lineTo(cx - w2, y - 22); }
    x.moveTo(cx - 30, b - h + 20); x.lineTo(cx + 30, b - h + 20); x.moveTo(cx - 24, b - h + 40); x.lineTo(cx + 24, b - h + 40); x.stroke();
    x.lineWidth = 0.8; x.strokeStyle = rgb(t, 0.9); x.beginPath(); x.moveTo(cx - 30, b - h + 20); x.quadraticCurveTo(cx - 200, b - h + 70, cx - 380, b - h + 20); x.moveTo(cx + 30, b - h + 20); x.quadraticCurveTo(cx + 200, b - h + 70, cx + 380, b - h + 20); x.stroke();
  }
  function billboard(x, bx, w, B, r) {
    const t = B.tone, b = B.base, ph = 80 + r() * 50, bh = 50 + r() * 20, bw = Math.min(w, 150);
    x.fillStyle = rgb(t, 0.9); x.fillRect(bx + bw * 0.3, b - ph, 4, ph); x.fillRect(bx + bw * 0.7, b - ph, 4, ph);
    x.fillStyle = rgb(t, 1.5); x.fillRect(bx, b - ph - bh, bw, bh);
    x.fillStyle = "rgba(0,0,0,.4)"; for (let k = 0; k < 4; k++) x.fillRect(bx + r() * bw, b - ph - bh, 2 + r() * 9, bh);
    x.fillStyle = "rgba(6,6,8,.9)"; x.fillRect(bx - 4, b - ph - 3, bw + 8, 3);
  }
  function overpass(x, B, r) {
    const b = B.base, y = b - 70 - r() * 30, t = B.tone;
    x.fillStyle = rgb(t, 1.1); x.fillRect(-10, y, CW + 20, 12); x.fillStyle = rgb(t, 0.7); x.fillRect(-10, y + 12, CW + 20, 4);
    for (let px = 40 + r() * 60; px < CW; px += 160 + r() * 80) { x.fillStyle = rgb(t, 0.95); x.fillRect(px, y + 16, 12, b - y - 16); }
    x.fillStyle = rgb(t, 1.4); for (let px = 0; px < CW; px += 8) x.fillRect(px, y - 6, 1.5, 6); x.fillRect(-10, y - 7, CW + 20, 1.5);
  }
  function mallBox(x, r, bx, B) {                  // the dead mall: one long low box with half its letters gone
    const b = B.base, t = B.tone, w = 320, h = 120;
    x.fillStyle = rgb(t, 1.1); x.fillRect(bx, b - h, w, h); x.fillStyle = rgb(t, 1.5); x.fillRect(bx, b - h, w, 10); x.fillStyle = rgb(t, 0.7); x.fillRect(bx, b - 46, w, 46);
    x.font = "800 30px 'Helvetica Neue',Helvetica,Arial,sans-serif"; x.textAlign = "left"; const L = ["M", "A", "L", "L"];
    for (let i = 0; i < 4; i++) { if (r() < 0.3) continue; const on = r() < 0.5; x.fillStyle = on ? "rgba(255,250,240,.75)" : rgb(t, 1.8); x.save(); x.translate(bx + 100 + i * 30, b - h + 48); x.rotate((r() - 0.5) * (on ? 0.05 : 0.35)); x.fillText(L[i], 0, 0); x.restore(); }
  }
  function paintCity(x, r, band, B, kitName) {
    const kit = CITY[kitName], d = B.d;
    if (kit.low && d === 1 && r() < 0.6) overpass(x, B, r);
    let bx = -20 + r() * 10; const signs = [];
    while (bx < CW + 20) {
      const w = kit.w[d][0] + r() * (kit.w[d][1] - kit.w[d][0]);
      let h = kit.h[d][0] + r() * (kit.h[d][1] - kit.h[d][0]);
      if (d <= 1 && r() < 0.14) h *= 1.7;
      if (kit.low && d === 2 && r() < 0.45) { pylon(x, bx + w / 2, B, r); bx += w * 0.7; continue; }
      if (kit.low && d === 3 && r() < 0.35) { billboard(x, bx, w, B, r); bx += w + 12; continue; }
      building(x, r, bx, w, h, B, kit);
      if (kit.low && d >= 1 && r() < 0.6) { const n = Math.max(2, Math.floor(w / 26)), tw = w / n, top = B.base - h; x.fillStyle = rgb(B.tone, 1.15); x.beginPath(); for (let k = 0; k < n; k++) { x.moveTo(bx + k * tw, top); x.lineTo(bx + k * tw, top - 16); x.lineTo(bx + (k + 1) * tw, top); } x.closePath(); x.fill(); }
      if (kit.mallbox && d === 2 && r() < 0.35) { mallBox(x, r, bx, B); bx += 340; continue; }
      if (kit.signs && d >= 2 && r() < (d === 3 ? 0.7 : 0.4)) signs.push([bx + (r() < 0.5 ? 4 : w - 4), B.base - h, B.base]);
      bx += w + kit.gap[0] + r() * (kit.gap[1] - kit.gap[0]);
    }
    for (const s of signs) bladeSign(x, r, s[0], s[1], s[2], B);
    if (d === 3) {                                                                    // street lamps below light the facades from underneath
      x.globalCompositeOperation = "source-atop";
      for (let lx = r() * 200; lx < CW; lx += 190 + r() * 120) { const g = x.createRadialGradient(lx, B.base, 4, lx, B.base, 150); g.addColorStop(0, "rgba(255,196,130,.22)"); g.addColorStop(1, "rgba(255,196,130,0)"); x.fillStyle = g; x.fillRect(lx - 160, B.base - 160, 320, 170); }
      x.globalCompositeOperation = "source-over";
    }
  }

  // ---------------------------------------------------------------- indoor kits
  function paintMall(x, r, band, B) {
    const b = B.base, t = B.tone, d = B.d;
    if (d === 0) {                                     // the far wall: tall skylight windows, pale
      for (let px = -20 + r() * 30; px < CW; px += 120) {
        x.fillStyle = rgb(t, 1.25); x.fillRect(px, b - 330, 96, 260);
        const g = x.createLinearGradient(0, b - 330, 0, b - 70); g.addColorStop(0, "rgba(210,220,235,.22)"); g.addColorStop(1, "rgba(210,220,235,.03)");
        x.fillStyle = g; x.fillRect(px + 6, b - 322, 84, 244);
        x.fillStyle = rgb(t, 0.8); for (let k = 1; k < 4; k++) x.fillRect(px + 6 + k * 21, b - 322, 2, 244); for (let k = 1; k < 6; k++) x.fillRect(px + 6, b - 322 + k * 41, 84, 2);
      }
      x.fillStyle = rgb(t, 0.9); x.fillRect(-10, b - 70, CW + 20, 70);
    } else if (d === 1) {                              // second floor: balcony rail and dead shopfronts
      const y = b - 190; x.fillStyle = rgb(t, 1); x.fillRect(-10, y, CW + 20, 190);
      for (let px = -10 + r() * 20; px < CW; px += 110 + r() * 30) {
        const sw = 90 + r() * 10; x.fillStyle = "rgba(20,22,28,.9)"; x.fillRect(px, y + 30, sw, 100);
        x.fillStyle = "rgba(150,165,185,.08)"; x.fillRect(px + 4, y + 34, sw - 8, 30);
        x.fillStyle = rgb(t, 1.4); x.fillRect(px, y + 12, sw, 14);
        if (r() < 0.3) { x.fillStyle = "rgba(255,240,220,.5)"; x.font = "700 9px 'Helvetica Neue',sans-serif"; x.textAlign = "center"; x.fillText(["SHOES", "SALE", "FOOD", "TOYS", "PHONES"][Math.floor(r() * 5)], px + sw / 2, y + 23); }
      }
      x.fillStyle = rgb(t, 1.3); x.fillRect(-10, y + 140, CW + 20, 5); for (let px = 0; px < CW; px += 9) x.fillRect(px, y + 145, 1.5, 22); x.fillRect(-10, y + 166, CW + 20, 2);
    } else if (d === 2) {                              // columns and hanging banners
      for (let px = r() * 80; px < CW; px += 170 + r() * 60) {
        x.fillStyle = rgb(t, 1.05); x.fillRect(px, b - 330, 26, 330); x.fillStyle = "rgba(170,185,205,.08)"; x.fillRect(px + 22, b - 330, 3, 330);
        if (r() < 0.6) { const bw = 40, bh = 90 + r() * 40, bx = px + 50 + r() * 40; x.fillStyle = rgb(t, 1.6); x.fillRect(bx, b - 300, bw, bh); x.fillStyle = "rgba(0,0,0,.3)"; x.fillRect(bx, b - 300 + bh * 0.6, bw, 3); x.strokeStyle = rgb(t, 0.9); x.beginPath(); x.moveTo(bx + 4, b - 300); x.lineTo(bx + 4, b - 360); x.moveTo(bx + bw - 4, b - 300); x.lineTo(bx + bw - 4, b - 360); x.stroke(); }
      }
    } else {                                           // near: thick black columns, an escalator now and then
      for (let px = r() * 120; px < CW; px += 260 + r() * 120) { x.fillStyle = rgb(t, 1); x.fillRect(px, b - 420, 44, 420); x.fillStyle = "rgba(170,185,205,.1)"; x.fillRect(px + 40, b - 420, 3, 420); }
      if (r() < 0.5) { const ex = 100 + r() * 300; x.strokeStyle = rgb(t, 1.6); x.lineWidth = 10; x.beginPath(); x.moveTo(ex, b); x.lineTo(ex + 200, b - 160); x.stroke(); x.lineWidth = 2; x.strokeStyle = "rgba(170,185,205,.15)"; x.beginPath(); x.moveTo(ex, b - 16); x.lineTo(ex + 200, b - 176); x.stroke(); }
    }
  }
  function paintSubway(x, r, band, B) {
    const b = B.base, t = B.tone, d = B.d;
    if (d === 0) {                                     // far tunnel mouth: darkness with a strip of lights
      x.fillStyle = rgb(t, 0.6); x.fillRect(-10, b - 260, CW + 20, 260);
      for (let px = r() * 40; px < CW; px += 60) { x.fillStyle = "rgba(220,235,255,.35)"; x.fillRect(px, b - 210, 20, 3); }
    } else if (d === 1) {                              // tiled wall
      x.fillStyle = rgb(t, 1.2); x.fillRect(-10, b - 300, CW + 20, 300);
      x.strokeStyle = "rgba(0,0,0,.22)"; x.lineWidth = 1; x.beginPath(); for (let y = b - 300; y < b; y += 10) { x.moveTo(-10, y); x.lineTo(CW + 10, y); } for (let px = 0; px < CW; px += 16) { x.moveTo(px, b - 300); x.lineTo(px, b); } x.stroke();
      x.fillStyle = rgb(t, 0.6); x.fillRect(-10, b - 160, CW + 20, 14);
      for (let px = r() * 200; px < CW; px += 300) { x.fillStyle = rgb(t, 0.5); x.fillRect(px, b - 230, 120, 44); x.fillStyle = "rgba(255,255,255,.5)"; x.font = "700 14px 'Helvetica Neue',sans-serif"; x.textAlign = "center"; x.fillText(["2", "UPTOWN", "EXIT", "MIND THE GAP"][Math.floor(r() * 4)], px + 60, b - 202); }
    } else if (d === 2) {                              // row of pillars, fluorescent tubes
      for (let px = r() * 60; px < CW; px += 150) { x.fillStyle = rgb(t, 1.1); x.fillRect(px, b - 330, 30, 330); x.fillStyle = "rgba(170,185,205,.08)"; x.fillRect(px + 26, b - 330, 3, 330); }
      for (let px = r() * 100; px < CW; px += 200) { x.fillStyle = r() < 0.2 ? "rgba(220,235,255,.12)" : "rgba(220,235,255,.6)"; x.fillRect(px, b - 300, 70, 4); }
    } else {
      for (let px = r() * 200; px < CW; px += 320 + r() * 100) { x.fillStyle = rgb(t, 1); x.fillRect(px, b - 420, 56, 420); }
      x.strokeStyle = rgb(t, 1.5); x.lineWidth = 6; x.beginPath(); x.moveTo(-10, b - 380); x.lineTo(CW + 10, b - 380); x.stroke(); x.lineWidth = 3; x.beginPath(); x.moveTo(-10, b - 366); x.lineTo(CW + 10, b - 366); x.stroke();
    }
  }
  const INDOOR = { mall: paintMall, subway: paintSubway };
  const MALL_TONE = { sky2: [130, 138, 154], far: [96, 104, 118], mid: [56, 62, 74], near: [22, 25, 32] };

  // ---------------------------------------------------------------- chunks
  function buildChunk(kitName, band, i) {
    textures();
    const B0 = BANDS[band], B = INDOOR[kitName] ? { ...B0, tone: MALL_TONE[band] } : B0;
    const r = rng(hashS(kitName + band + i)), H0 = B.base + 4, res = B.res;
    const c = document.createElement("canvas"); c.width = Math.ceil(CW * res); c.height = Math.ceil(H0 * res);
    const x = c.getContext("2d"); x.scale(res, res);
    if (INDOOR[kitName]) INDOOR[kitName](x, r, band, B); else paintCity(x, r, band, B, CITY[kitName] ? kitName : "street");
    if (B.haze > 0) {                                  // fog settles at the feet of the far bands
      x.globalCompositeOperation = "source-atop";
      const fg = x.createLinearGradient(0, B.base - 140, 0, B.base); fg.addColorStop(0, "rgba(130,140,158,0)"); fg.addColorStop(1, `rgba(130,140,158,${B.haze * 2.2})`);
      x.fillStyle = fg; x.fillRect(0, 0, CW, H0); x.fillStyle = `rgba(110,120,138,${B.haze})`; x.fillRect(0, 0, CW, H0);
      x.globalCompositeOperation = "source-over";
    }
    return c;
  }
  function chunk(kitName, band, i) {
    const k = kitName + "|" + band + "|" + i;
    let c = cache.get(k);
    if (!c) { c = buildChunk(kitName, band, i); cache.set(k, c); order.push(k); if (order.length > 40) cache.delete(order.shift()); }
    return c;
  }

  // ---------------------------------------------------------------- sky + fog (drawn live)
  let CLOUDS = null, WISPS = null;
  function sky(ctx, W, H, camX, kit) {
    const G = A.G, t = G.t;
    if (INDOOR[kit]) {
      const g = ctx.createLinearGradient(0, 0, 0, A.GROUND); g.addColorStop(0, "#050608"); g.addColorStop(0.7, kit === "mall" ? "#1d222b" : "#0c0e12"); g.addColorStop(1, kit === "mall" ? "#2e3440" : "#14171d");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      if (kit === "mall") for (let k = 0; k < 3; k++) {        // light shafts from the skylights
        const sx = ((k * 520 - camX * 0.08) % 1560 + 1560) % 1560 - 200;
        ctx.save(); ctx.globalCompositeOperation = "lighter"; const g2 = ctx.createLinearGradient(sx, 0, sx + 160, A.GROUND); g2.addColorStop(0, "rgba(200,212,230,.08)"); g2.addColorStop(1, "rgba(200,212,230,0)");
        ctx.fillStyle = g2; ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx + 90, 0); ctx.lineTo(sx + 300, A.GROUND); ctx.lineTo(sx + 120, A.GROUND); ctx.closePath(); ctx.fill(); ctx.restore();
      }
      return;
    }
    const g = ctx.createLinearGradient(0, 0, 0, A.GROUND); g.addColorStop(0, "#080a10"); g.addColorStop(0.42, "#222936"); g.addColorStop(0.78, "#79839a"); g.addColorStop(1, "#b4bcca");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // two searchlights sweeping behind the skyline
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    for (let k = 0; k < 2; k++) {
      const bx = W * (0.25 + k * 0.45) - (camX * 0.04) % 600, ang = -1.57 + Math.sin(t * 0.25 + k * 2.1) * 0.5, L = 560;
      const ex = bx + Math.cos(ang) * L, ey = A.GROUND - 40 + Math.sin(ang) * L, px = Math.cos(ang + 1.57) * 26, py = Math.sin(ang + 1.57) * 26;
      const bg = ctx.createLinearGradient(bx, A.GROUND - 40, ex, ey); bg.addColorStop(0, "rgba(210,220,240,.10)"); bg.addColorStop(1, "rgba(210,220,240,0)");
      ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(bx - 3, A.GROUND - 40); ctx.lineTo(ex - px, ey - py); ctx.lineTo(ex + px, ey + py); ctx.lineTo(bx + 3, A.GROUND - 40); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    const mx = W * 0.72 - (camX * 0.01) % 40, my = 92;
    const mg = ctx.createRadialGradient(mx, my, 6, mx, my, 170); mg.addColorStop(0, "rgba(236,240,248,.42)"); mg.addColorStop(1, "rgba(236,240,248,0)");
    ctx.fillStyle = mg; ctx.fillRect(mx - 180, my - 180, 360, 360);
    ctx.fillStyle = "rgba(240,244,250,.97)"; ctx.beginPath(); ctx.arc(mx, my, 17, 0, 6.28); ctx.fill(); ctx.fillStyle = "rgba(20,24,32,.5)"; ctx.beginPath(); ctx.arc(mx + 6, my - 3, 15, 0, 6.28); ctx.fill();
    if (!CLOUDS) { CLOUDS = []; const r = rng(77); for (let i = 0; i < 16; i++) CLOUDS.push({ x: r() * 2600, y: 30 + r() * 230, w: 260 + r() * 460, h: 16 + r() * 30, a: 0.05 + r() * 0.08, sp: 4 + r() * 7 }); }
    for (const c of CLOUDS) {
      const cx = ((c.x - camX * 0.03 - t * c.sp) % 2600 + 2600) % 2600 - 400;
      ctx.save(); ctx.translate(cx, c.y); ctx.scale(1, c.h / c.w);
      const cg = ctx.createRadialGradient(0, 0, 4, 0, 0, c.w * 0.5); cg.addColorStop(0, `rgba(160,170,186,${c.a})`); cg.addColorStop(1, "rgba(160,170,186,0)");
      ctx.fillStyle = cg; ctx.fillRect(-c.w / 2, -c.w / 2, c.w, c.w); ctx.restore();
    }
  }
  function fog(ctx, name, alpha) {
    const B = BANDS[name], G = A.G, W = A.W, Z = A.ZOOM, zl = 1 + (Z - 1) * B.f, y = A.GROUND + zl * (B.base - A.GROUND);
    const g = ctx.createLinearGradient(0, y - 46, 0, y + 12); g.addColorStop(0, "rgba(150,160,176,0)"); g.addColorStop(0.75, `rgba(150,160,176,${alpha})`); g.addColorStop(1, "rgba(150,160,176,0)");
    ctx.fillStyle = g; ctx.fillRect(0, y - 46, W, 58);
    if (!WISPS) { WISPS = []; const r = rng(31); for (let i = 0; i < 30; i++) WISPS.push({ x: r() * 2200, b: ORDER[i % 3], w: 180 + r() * 300, h: 14 + r() * 22, a: 0.06 + r() * 0.08, sp: 6 + r() * 10 }); }
    for (const w of WISPS) {
      if (w.b !== name) continue;
      const cx = ((w.x - G.camX * B.f * 1.1 - G.t * w.sp) % 2200 + 2200) % 2200 - 300;
      ctx.save(); ctx.translate(cx, y - 10); ctx.scale(1, w.h / w.w);
      const cg = ctx.createRadialGradient(0, 0, 4, 0, 0, w.w * 0.5); cg.addColorStop(0, `rgba(165,175,190,${w.a})`); cg.addColorStop(1, "rgba(165,175,190,0)");
      ctx.fillStyle = cg; ctx.fillRect(-w.w / 2, -w.w / 2, w.w, w.w); ctx.restore();
    }
  }

  // ---------------------------------------------------------------- draw
  function band(ctx, kitName, name, alpha) {
    const B = BANDS[name], G = A.G, Z = A.ZOOM, zl = 1 + (Z - 1) * B.f, W = A.W, gy = A.GROUND;
    const camL = G.camX * B.f, i0 = Math.floor(camL / CW) - 1, i1 = Math.floor((camL + W / zl) / CW) + 1;
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.translate(0, gy); ctx.scale(zl, zl); ctx.translate(-camL, -gy);
    for (let i = i0; i <= i1; i++) { const c = chunk(kitName, name, i); ctx.drawImage(c, i * CW, 0, CW, c.height / B.res); }
    ctx.restore();
  }
  function draw(zA, zB, t, drawPlate) {
    if (!MODE) return false;
    const ctx = A.ctx, G = A.G, W = A.W, H = A.H, kA = zA.kit || "street", kB = zB.kit || kA;
    if (MODE === "ink") { sky(ctx, W, H, G.camX, kA); if (kB !== kA && t > 0) { ctx.save(); ctx.globalAlpha = t; sky(ctx, W, H, G.camX, kB); ctx.restore(); } }
    else { drawPlate(zA, 1); if (zB !== zA && t > 0) drawPlate(zB, t); ctx.fillStyle = "rgba(70,78,92,.22)"; ctx.fillRect(0, 0, W, H); }
    const list = MODE === "ink" ? ORDER : ["mid", "near"];
    for (const name of list) {
      band(ctx, kA, name, 1);
      if (kB !== kA && t > 0) band(ctx, kB, name, t);
      if (name !== "near") fog(ctx, name, name === "sky2" ? 0.5 : name === "far" ? 0.42 : 0.3);
    }
    return true;
  }

  return { draw, get mode() { return MODE; }, cacheSize: () => cache.size };
}
