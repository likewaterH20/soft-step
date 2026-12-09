// SOFT STEP upgrades (2026-12-08): the STYLE meter, zombies with jobs, boss weak points.
// index.html calls mkUpgrades(api) once, then calls the hooks below from its own loops.
// Rules kept: zombie outlines stay green (chr keys "z"/"z2"), red is for blood and boss weak points,
// nothing here draws over a finisher or a cinematic.

export function mkUpgrades(A) {
  const G = () => A.G;

  // ---------------------------------------------------------------- STYLE
  // Kills fill it, moving in fills it faster, standing still drains it and makes the dead bolder.
  // At the top rank (SOFT STEP) the next hit is taken by the style, not by you.
  const RANKS = [
    { at: 0.12, n: "COLD" },
    { at: 0.32, n: "STEADY" },
    { at: 0.52, n: "SHARP" },
    { at: 0.72, n: "BRUTAL" },
    { at: 0.90, n: "SOFT STEP" },
  ];
  function S() {
    const g = G();
    return g.sty || (g.sty = { v: 0, still: 0, ax: null, last: [], pop: 0, rank: -1, broke: 0, shown: 0 });
  }
  function rank() {
    const v = S().v;
    let r = -1;
    for (let i = 0; i < RANKS.length; i++) if (v >= RANKS[i].at) r = i;
    return r;
  }
  function frozen() {
    const g = G();
    return !!(g.fin || g.chaos || g.intro || g.dead || g.won || g.perk || g.clearT > 0 || g.card > 0 || g.stealth);
  }
  function add(x) {
    const s = S();
    const r0 = rank();
    s.v = Math.min(1, s.v + x);
    const r1 = rank();
    if (r1 > r0) { s.pop = 1; if (r1 >= 3) A.tone(r1 === 4 ? 660 : 520, 0.12, "triangle", 0.05, r1 === 4 ? 990 : 780); }
  }

  function onKill(z, how) {
    const g = G(), p = g.p, s = S();
    if (g.stealth) return;                        // quiet knife kills in the opening are free: the meter starts at the first fight
    let x = z.boss ? 0.4 : z.role ? 0.11 : ({ 1: 0.045, 2: 0.08, 3: 0.14 })[z.tier] || 0.05;
    if (how === "melee" || how === "stomp") x *= 1.7;
    else if (how === "crit") x *= 1.4;
    const d = Math.abs((z.x + z.w / 2) - (p.x + p.w / 2));
    if (d < 170) x *= 1.4;
    if (Math.abs(p.vx) > 120 || !p.onGround || p.roll) x *= 1.25;
    if (z.climb) x *= 1.5;
    if (s.still > 1.5) x *= 0.3;                  // holding one spot and letting them come is worth little
    const k = how || "shot";
    if (!s.last.includes(k)) x *= 1.35;          // mixing it up is worth more than repeating one thing
    s.last.push(k); if (s.last.length > 3) s.last.shift();
    add(x * 0.75);
  }
  function onRoll(near) { add(near ? 0.06 : 0.015); }
  function onFin() { add(0.18); }
  function scoreMul() { const r = rank(); return 1 + Math.max(0, r + 1) * 0.15; }
  function finBonus() { return rank() >= 3 ? 1 : 0; }
  // standing still: their wind-up gets shorter (1 = normal, down to .55)
  function windMul() { const s = S(); return 1 - 0.45 * Math.min(1, Math.max(0, (s.still - 2.5) / 4)); }

  // called first thing inside hurtPlayer. true = the style took the hit, so no HP is lost.
  function absorb() {
    const s = S();
    if (rank() >= 4) {
      s.v = 0.5; s.broke = 1; s.pop = 0;
      A.tone(220, 0.25, "sawtooth", 0.05, 90);
      return true;
    }
    s.v = Math.max(0, s.v - 0.3);
    return false;
  }

  function update(dt) {
    const g = G(), p = g.p, s = S();
    if (s.pop > 0) s.pop = Math.max(0, s.pop - dt * 3);
    if (s.broke > 0) s.broke = Math.max(0, s.broke - dt * 1.6);
    if (!p) return;
    if (s.ax == null || Math.abs(p.x - s.ax) > 70 || p.roll || !p.onGround) { s.ax = p.x; s.still = 0; }      // "still" = has not covered 70 px
    else s.still += dt;
    if (frozen()) return;
    const decay = 0.04 + 0.12 * s.v + (s.still > 2.5 ? 0.15 : 0);
    s.v = Math.max(0, s.v - decay * dt);
    s.shown += (s.v - s.shown) * Math.min(1, dt * 10);
  }

  function hud() {
    const g = G(), s = S(), ctx = A.ctx, W = A.W, r = rank();
    if (s.shown < 0.02 && s.broke <= 0) return;
    const x1 = W - 24, y = 104, bw = 84, top = r >= 4;
    const col = top ? A.GOLD : A.BONE;
    const name = r >= 0 ? RANKS[r].n : "";
    const a = Math.min(1, s.shown * 6 + s.broke);
    ctx.save(); ctx.globalAlpha = a;
    if (name) {
      const sz = 12 + s.pop * 5;
      A.txt(name, x1, y + 2, sz, col, "right", 800, top ? 4 : 3);
    }
    ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fillRect(x1 - bw, y + 8, bw, 3);
    ctx.fillStyle = col; ctx.fillRect(x1 - bw, y + 8, bw * s.shown, 3);
    for (const rk of RANKS) { ctx.fillStyle = "rgba(4,5,9,.9)"; ctx.fillRect(x1 - bw + bw * rk.at - 0.5, y + 7, 1, 5); }
    if (s.still > 2.5 && !frozen()) {
      const k = Math.min(1, (s.still - 2.5) / 2);
      A.txt("MOVE", x1, y + 24, 8, `rgba(244,237,224,${0.25 + 0.35 * k * (0.5 + 0.5 * Math.sin(g.t * 8))})`, "right", 800, 3);
    }
    if (s.broke > 0) { ctx.globalAlpha = s.broke; A.txt("STYLE TOOK THE HIT", x1, y + 24, 8, A.GOLD, "right", 800, 3); }
    ctx.restore();
  }

  // ---------------------------------------------------------------- ROLES
  // screamer: hangs back on screen and howls; every finished howl brings three more.
  // climber: comes down a building face head first and drops on you.
  // riot: holds a shield; bullets from the front spark off it. kick it, blow it up, or roll behind it.
  const ROLE = { screamer: "SCREAMER", climber: "CLIMBER", riot: "RIOT" };
  const seen = { screamer: false, climber: false, riot: false };
  let noRole = 0;

  function count(r) { let n = 0; for (const z of G().zombies) if (!z.dead && z.role === r) n++; return n; }

  function onSpawn(z) {
    const g = G();
    if (noRole > 0 || z.boss || g.stealth || g.kills < 8 || g.bossSpawned) return;
    const lv = A.LV;
    const pick = Math.random();
    const want = (r, first, often) => Math.random() < (seen[r] ? often : first);
    if (z.tier === 2 && !z.emerge && count("riot") < 2 && want("riot", 0.6, 0.35)) return makeRiot(z);
    if (pick < 0.5 && !z.emerge && count("screamer") < 1 && g.waveIdx >= (lv ? 1 : 2) && want("screamer", 0.25, 0.06)) return makeScreamer(z);
    if (z.tier === 1 && !z.emerge && count("climber") < 2 && g.waveIdx >= 1 && want("climber", 0.3, 0.08)) return makeClimber(z);
  }
  function makeRiot(z) {
    const T = A.TIER[2];
    if (z.tier !== 2) { const h = T.h * (0.97 + Math.random() * 0.06); z.y += z.h - h; z.h = h; z.w = h * 0.42; z.tier = 2; }
    z.role = "riot"; z.hp = z.maxhp = 10; z.spd = Math.max(30, T.spd * 0.9); z.shield = { hp: 3, crack: 0, hit: 0 };
    seen.riot = true;
  }
  function makeScreamer(z) {
    const T = A.TIER[2];
    if (z.tier !== 2) { const h = T.h * 0.96; z.y += z.h - h; z.h = h; z.w = h * 0.42; z.tier = 2; }
    z.role = "screamer"; z.hp = z.maxhp = 5; z.spd = 80; z.howl = { cd: 1.6, t: 0 };
    seen.screamer = true;
  }
  function makeClimber(z) {
    const g = G(), p = g.p, VW = A.VW;
    const lo = g.camX + VW * 0.22, hi = g.camX + VW * 0.8 - (A.TPADR || 0) / A.ZOOM;
    let x = lo + Math.random() * Math.max(10, hi - lo);
    if (Math.abs(x - (p.x + p.w / 2)) < 120) x += (x < p.x ? -1 : 1) * 160;
    z.role = "climber"; z.climb = { spd: 125 + Math.random() * 35, wob: Math.random() * 6 };
    z.x = Math.max(g.camX + 30, Math.min(g.camX + VW - 60, x)) - z.w / 2;
    z.y = -z.h * 0.6 - Math.random() * 30;
    z.emerge = false; z.emT = 0; z.emSpot = null; z.fly = false; z.stagger = 0;
    seen.climber = true;
  }

  // climbers own their whole update while on the wall
  function climbUpdate(z, dt) {
    const g = G(), p = g.p, C = z.climb;
    z.walk += dt * 5;
    const gy = A.GROUND;
    z.y += C.spd * dt * (0.75 + 0.25 * Math.sin(g.t * 3 + C.wob));
    z.x += Math.sin(g.t * 2.3 + C.wob) * 10 * dt;
    z.face = (p.x + p.w / 2) > (z.x + z.w / 2) ? 1 : -1;
    const dx = Math.abs((p.x + p.w / 2) - (z.x + z.w / 2)), bottom = z.y + z.h;
    const drop = (dx < 200 && bottom > gy - 320) || bottom > gy - z.h * 0.55;
    if (z.hitT > 0.08 && bottom > gy - 360 && Math.random() < 0.5) return letGo(z, 0);
    if (drop) letGo(z, dx < 160 ? Math.sign((p.x + p.w / 2) - (z.x + z.w / 2)) : 0);
  }
  function letGo(z, dir) {
    z.climb = null; z.fly = true; z.vy = -60; z.fvx = dir * 230; z.fell = 0; z.spinA = Math.PI;
    if (Math.random() < 0.7) A.SFX.snarl();
  }

  // ordinary AI is skipped when this returns true
  function ai(z, dt, p) {
    if (z.role === "screamer" && z.howl) {
      const g = G(), H = z.howl, dx = (p.x + p.w / 2) - (z.x + z.w / 2), ad = Math.abs(dx), onScr = z.x > g.camX + 30 && z.x + z.w < g.camX + A.VW - 30;
      z.face = dx > 0 ? 1 : -1;
      if (z.stagger > 0) { z.stagger -= dt; if (H.t > 0) { H.t = 0; H.cd = 2.2; } return true; }
      if (ad < 90) return false;                                   // in reach: it fights like any of them
      if (H.t > 0) {                                               // mid-howl: stands and screams
        H.t += dt;
        if (H.t > 1.15) { H.t = 0; H.cd = 5 + Math.random() * 1.5; summon(z); }
        return true;
      }
      if (ad > 230 || !onScr) { z.x += z.face * z.spd * dt; z.walk += dt * 6; }
      else if (ad < 200) { z.x -= z.face * z.spd * 0.6 * dt; z.walk += dt * 4; }
      H.cd -= dt;
      if (H.cd <= 0 && onScr) { H.t = 0.001; A.SFX.roar(); }
      return true;
    }
    return false;
  }
  function summon(z) {
    const g = G();
    if (g.zombies.filter(q => !q.dead).length > 24) return;
    noRole++;
    try { for (let i = 0; i < 3; i++) A.spawnZombie(Math.min(1, g.p.x / A.LEVEL.exit), true); }
    finally { noRole--; }
    g.shake = Math.max(g.shake, 6);
    if (g.arena) g.arena.total += 2;
  }

  function moveMul(z) { return z.role === "riot" ? 0.85 : 1; }

  // bullets: 0 = blocked, otherwise a damage multiplier. weak points are handled here too.
  function hitMult(z, b, sgn) {
    if (z.role === "riot" && z.shield && sgn === -z.face) {
      const sh = z.shield; sh.hit = 0.12; sh.crack = Math.min(1, sh.crack + 0.04);
      A.burstFx(b.x, b.y, "#d8e4f0", 3);
      if (Math.random() < 0.5) A.SFX.clink();
      return 0;
    }
    if (z.boss) return bossHit(z, b, sgn);
    return 1;
  }
  // melee, stomps, explosions: false = the damage is stopped (the shield ate it)
  function onDamage(z, dmg, how, dir) {
    if (z.role === "riot" && z.shield && (how === "melee" || how === "stomp")) {
      const sh = z.shield;
      if (how === "stomp" || dir === -z.face || !dir) {
        sh.hp--; sh.crack = Math.min(1, sh.crack + 0.35); sh.hit = 0.2; z.stagger = Math.max(z.stagger, 0.3); z.kv = (dir || -z.face) * 60;
        A.SFX.crack();
        if (sh.hp <= 0) dropShield(z, dir || -z.face);
        return false;
      }
    }
    if (z.role === "riot" && z.shield && (how === "boom" || how === "cat")) dropShield(z, dir || -z.face);
    return true;
  }
  function dropShield(z, dir) {
    if (!z.shield) return;
    z.shield = null;
    const g = G();
    g.tossed && g.tossed.length < 200 && g.tossed.push({ k: "shield", x: z.x + z.w / 2 + z.face * z.w * 0.4, y: z.y + z.h * 0.5, vx: dir * 160, vy: -260, rot: 0, vr: dir * 6, life: 6, w: z.w * 0.55, h: z.h * 0.6, gz: 0 });
    A.burstFx(z.x + z.w / 2 + z.face * z.w * 0.4, z.y + z.h * 0.45, "#d8e4f0", 10);
    A.SFX.glass && A.SFX.glass();
    add(0.05);
  }

  function pose(z, q) {
    const g = G();
    if (z.finLock || z.react || (g.death && (z.dRole || z.dCrowd)) || z.atkPh === 1 || z.atkPh === 2) return q;
    if (z.role === "screamer" && z.howl && z.howl.t > 0) {
      const k = Math.min(1, z.howl.t / 0.25);
      q.T = -12 * k; q.H = -38 * k; q.nUA = 40; q.fUA = 30; q.nFA = 70; q.fFA = 62;
      q.nTH = 14; q.nSH = -16; q.fTH = -10; q.fSH = -10;
    } else if (z.role === "riot" && z.shield && !(z.atkPh === 2)) {
      q.nUA = 72; q.nFA = -24; q.fUA = 60; q.fFA = -12; q.T = Math.min(q.T, 14);
    } else if (z.climb) {
      q.nUA = 150 + 14 * Math.sin(z.walk); q.fUA = 150 - 14 * Math.sin(z.walk); q.nFA = 16; q.fFA = 16;
      q.T = 8; q.H = 30; q.nTH = 30 + 20 * Math.sin(z.walk); q.fTH = 30 - 20 * Math.sin(z.walk); q.nSH = -60; q.fSH = -60; q.lift = 0;
    }
    return q;
  }

  // drawn after the body. return true from drawZ to replace the body draw (climbers)
  function drawZ(z, fr) {
    if (!z.climb) return false;
    const ctx = A.ctx, cx = z.x + z.w / 2;
    if (fr) A.chr(fr, cx, z.y, z.h, z.face, Math.PI, 1, 1, "z");
    // scrape marks on the facade above it
    ctx.save(); ctx.strokeStyle = "rgba(150,160,150,.18)"; ctx.lineWidth = 1;
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 6, z.y - 40); ctx.lineTo(cx + i * 6 + 1, z.y + 4); ctx.stroke(); }
    ctx.restore();
    return true;
  }
  function drawOver(z) {
    const ctx = A.ctx, g = G(), cx = z.x + z.w / 2;
    if (z.role === "riot" && z.shield) {
      const sh = z.shield, sw = z.w * 0.72, shh = z.h * 0.7, sx = cx + z.face * z.w * 0.46 - sw / 2, sy = z.y + z.h * 0.16 - (z.atkPh === 2 ? 4 : 0);
      ctx.save();
      const gr = ctx.createLinearGradient(sx, sy, sx + sw, sy + shh); gr.addColorStop(0, "rgba(150,165,182,.55)"); gr.addColorStop(1, "rgba(70,80,94,.62)");
      ctx.fillStyle = gr; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(sx, sy, sw, shh, 4) : ctx.rect(sx, sy, sw, shh); ctx.fill();
      ctx.fillStyle = "rgba(230,238,248,.22)"; ctx.fillRect(sx + 4, sy + 5, sw - 8, shh * 0.26);
      ctx.strokeStyle = sh.hit > 0 ? "rgba(250,252,255,1)" : "rgba(214,222,232,.85)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(sx + 1, sy + 1, sw - 2, shh - 2, 4) : ctx.rect(sx + 1, sy + 1, sw - 2, shh - 2); ctx.stroke();
      ctx.fillStyle = "rgba(20,22,26,.6)"; ctx.fillRect(sx + 5, sy + shh * 0.6, sw - 10, 3);
      if (sh.crack > 0.05) {
        ctx.strokeStyle = "rgba(230,238,248,.55)"; ctx.lineWidth = 0.8; ctx.beginPath();
        const n = Math.ceil(sh.crack * 6), ox = sx + sw * 0.55, oy = sy + shh * 0.35;
        for (let i = 0; i < n; i++) { const a = i * 1.9 + 0.4; ctx.moveTo(ox, oy); ctx.lineTo(ox + Math.cos(a) * sw * 0.5, oy + Math.sin(a) * shh * 0.4); }
        ctx.stroke();
      }
      if (sh.hit > 0) sh.hit -= 1 / 60;
      ctx.restore();
    }
    if (z.role === "screamer" && z.howl) {
      const hx = cx + z.face * z.w * 0.18, hy = z.y + z.h * 0.12;
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      const glow = z.howl.t > 0 ? 0.55 + 0.4 * Math.sin(g.t * 30) : 0.16 + 0.08 * Math.sin(g.t * 4);
      ctx.fillStyle = `rgba(140,255,90,${glow})`; ctx.beginPath(); ctx.arc(hx, hy + z.h * 0.07, 3.2, 0, 6.28); ctx.fill();
      if (z.howl.t > 0) {
        for (let i = 0; i < 3; i++) {
          const u = ((z.howl.t * 1.6 + i / 3) % 1), r = 10 + u * 70;
          ctx.strokeStyle = `rgba(140,255,90,${0.5 * (1 - u)})`; ctx.lineWidth = 2 * (1 - u) + 0.5;
          ctx.beginPath(); ctx.arc(hx, hy, r, z.face > 0 ? -1.1 : Math.PI - 1.1 + 0.0, z.face > 0 ? 1.1 : Math.PI + 1.1); ctx.stroke();
        }
      }
      ctx.restore();
    }
  }
  function drawTossed(t) {
    if (t.k !== "shield") return false;
    const ctx = A.ctx;                       // already moved and turned to the piece by drawTossed
    ctx.fillStyle = "rgba(26,30,36,.85)"; ctx.fillRect(-t.w / 2, -t.h / 2, t.w, t.h);
    ctx.strokeStyle = "rgba(190,200,212,.5)"; ctx.lineWidth = 1.2; ctx.strokeRect(-t.w / 2, -t.h / 2, t.w, t.h);
    return true;
  }

  // ---------------------------------------------------------------- BOSS WEAK POINTS
  // Three red sores. The two on its front only open while it winds up or reels; the one on its back is
  // always open, so dodge the charge (roll through it) and hit it from behind. Body hits do a third.
  const WP = [
    { id: "heart", fx: 0.2, fy: 0.38, back: false },
    { id: "gut", fx: 0.15, fy: 0.5, back: false },
    { id: "spine", fx: -0.24, fy: 0.34, back: true },
  ];
  function wps(z) {
    if (!z.wps) z.wps = WP.map(w => ({ ...w, hp: z.maxhp * 0.045, max: z.maxhp * 0.045, hit: 0, dead: false }));
    return z.wps;
  }
  function wpPos(z, w) {
    const lean = z.state === "charge" ? 0.08 : z.state === "stun" ? 0.12 : 0;
    const by = z.y + z.h * (w.fy + lean * (w.back ? -0.3 : 0.5));
    return { x: z.x + z.w / 2 + z.face * z.w * w.fx * (z.state === "stun" ? 0.8 : 1), y: by };
  }
  function wpOpen(z, w) { return w.back || z.state === "wind" || z.state === "charge" || z.state === "stun"; }      // its front opens when it comes for you
  function bossHit(z, b, sgn) {
    const ws = wps(z), r = z.h * 0.1;
    for (const w of ws) {
      if (w.dead) continue;
      if (w.back ? sgn !== z.face : sgn !== -z.face) continue;     // you must be on its side to reach it
      const P = wpPos(z, w), vx = b.vx || 1, t = (P.x - b.x) / vx;
      if (t < -0.02 || t > 0.2) continue;
      const yAt = b.y + b.vy * t;
      if (Math.abs(yAt - P.y) > r) continue;
      w.hit = 0.15;
      if (!wpOpen(z, w)) { A.burstFx(P.x, P.y, "#c9a7a0", 2); return 0.3; }
      w.hp -= b.dmg;
      A.blood(P.x, P.y, 4, sgn, 0.8);
      if (w.hp <= 0) breakWp(z, w, P, sgn);
      return 3;
    }
    return 0.5;
  }
  function breakWp(z, w, P, sgn) {
    const g = G();
    w.dead = true;
    A.blood(P.x, P.y, 26, sgn, 1.4); A.gibs && A.gibs(P.x, P.y, 4, sgn);
    g.hitStop = Math.max(g.hitStop, 0.09); g.shake = Math.max(g.shake, 16);
    A.SFX.crack(); A.SFX.flesh();
    z.state = "stun"; z.stateT = 1.4; z.cd = Math.max(z.cd, 1.6);
    add(0.2);
    const left = wps(z).filter(q => !q.dead).length;
    A.damageZombie(z, left === 0 ? z.hp + 1 : z.maxhp * 0.17, "crit", sgn);
  }
  function drawBossWps(z) {
    if (z.dead) return;
    const ctx = A.ctx, g = G(), ws = wps(z);
    for (const w of ws) {
      const P = wpPos(z, w), open = wpOpen(z, w), r = z.h * 0.04;
      ctx.save();
      if (w.dead) {
        ctx.fillStyle = "rgba(20,4,4,.9)"; ctx.beginPath(); ctx.arc(P.x, P.y, r * 0.9, 0, 6.28); ctx.fill();
        ctx.fillStyle = "rgba(150,14,18,.8)"; ctx.fillRect(P.x - 1, P.y, 2, 6 + 4 * Math.sin(g.t * 2 + P.x));
        ctx.restore(); continue;
      }
      const pulse = 0.5 + 0.5 * Math.sin(g.t * (open ? 9 : 3) + w.fx * 10);
      ctx.fillStyle = open ? `rgba(226,59,46,${0.85})` : "rgba(110,22,20,.75)";
      ctx.beginPath(); ctx.arc(P.x, P.y, r * (open ? 1 + 0.15 * pulse : 0.7), 0, 6.28); ctx.fill();
      if (open) {
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = `rgba(255,90,70,${0.35 + 0.3 * pulse + (w.hit > 0 ? 0.4 : 0)})`;
        ctx.beginPath(); ctx.arc(P.x, P.y, r * 1.9, 0, 6.28); ctx.fill();
        ctx.strokeStyle = `rgba(255,120,100,${0.5 * (1 - pulse)})`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(P.x, P.y, r * (1.6 + 1.2 * pulse), 0, 6.28); ctx.stroke();
      } else {
        ctx.strokeStyle = "rgba(60,58,56,.9)"; ctx.lineWidth = 2;               // scar tissue closed over it
        ctx.beginPath(); ctx.moveTo(P.x - r, P.y); ctx.lineTo(P.x + r, P.y); ctx.stroke();
      }
      if (w.hit > 0) w.hit -= 1 / 60;
      ctx.restore();
      if (open && !w.dead) A.light(P.x, P.y, 60, 0.35, "255,60,40", 1, 0.3);
    }
  }
  function bossHud(z, x0, by, bw) {
    const ctx = A.ctx, ws = wps(z);
    ws.forEach((w, i) => {
      const x = x0 + bw / 2 + (i - 1) * 16, y = by + 14;
      ctx.fillStyle = w.dead ? "rgba(255,255,255,.18)" : wpOpen(z, w) ? A.RED : "rgba(150,30,26,.8)";
      ctx.beginPath(); ctx.arc(x, y, w.dead ? 2.5 : 4, 0, 6.28); ctx.fill();
    });
  }
  // where the guns aim on a boss: the next sore on the side you are standing on (null = the old aim)
  function aimY(z) {
    const p = G().p, front = ((p.x + p.w / 2) - (z.x + z.w / 2)) * z.face > 0;
    const ws = wps(z).filter(w => !w.dead && w.back !== front);
    if (!ws.length) return null;
    const w = ws.find(q => wpOpen(z, q)) || ws[0];
    return wpPos(z, w).y;
  }
  function bossAlive() { return G().zombies.some(z => z.boss && !z.dead); }

  // ---------------------------------------------------------------- hints (shown once each, a few seconds)
  if (A.HINTS) {
    const onScreen = r => G().zombies.some(z => !z.dead && z.role === r && z.x > G().camX && z.x < G().camX + A.VW);
    A.HINTS.push(
      ["scream", "THE SCREAMER CALLS MORE.   KILL IT FIRST.", () => onScreen("screamer")],
      ["riot", "SHIELDS STOP BULLETS.   ROLL BEHIND IT OR KICK IT.", () => onScreen("riot")],
      ["climb", "ONE IS COMING DOWN THE WALL.", () => onScreen("climber")],
      ["wps", "SHOOT THE RED.   THE ONE ON ITS BACK IS ALWAYS OPEN.", () => bossAlive()],
      ["style", "KEEP MOVING.   STYLE TAKES A HIT FOR YOU.", () => rank() >= 3],
    );
  }

  return {
    rank, onKill, onRoll, onFin, scoreMul, finBonus, windMul, absorb, update, hud,
    onSpawn, climbUpdate, ai, moveMul, hitMult, onDamage, pose, drawZ, drawOver, drawTossed,
    drawBossWps, bossHud, aimY, dropShield, get style() { return S(); }, seen,
    // test hooks
    force: { riot: makeRiot, screamer: makeScreamer, climber: makeClimber },
  };
}
