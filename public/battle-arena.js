/* PIRATE WAR — Battle Arena (canvas). Chỉ vẽ; luật/damage do server quyết định.
   API: PirateArena.init(canvas) · fire(event, onImpact(target)) · heal(teamId, amount) · setHp(teamId, hp, maxHp) */
(function () {
  const TEAMS = ['red', 'gold', 'pink'];
  const IMG = { red: '/assets/ship-red.png', gold: '/assets/ship-yellow.png', pink: '/assets/ship-pink.png' };
  const GLOW = { red: '#ff6a5f', gold: '#ffd166', pink: '#ff8cc6' };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

  let cv, ctx, W = 0, H = 0, dpr = 1, last = 0, time = 0, shake = 0;
  const imgs = {};
  const ships = {};
  const shots = [], floats = [], rings = [];
  const partsN = [], partsA = [], queue = [], aggF = {};
  const MAXP = 800, MAXSHOTS = 70, MAXQ = 60;
  let Q = 1, emaDt = .016, qT = 1, pumpT = 0, celeb = null, dprCap = 1.5;

  const bg = { x: 0, y: 0, w: 1, h: 1, hz: 0, sunx: 0, suny: 0 };
  const bgImg = new Image();
  let dtf = .016;
  function layout() {
    const iw = bgImg.naturalWidth || 1920, ih = bgImg.naturalHeight || 1080;
    const sc = Math.max(W / iw, H / ih) * 1.03;
    bg.w = iw * sc; bg.h = ih * sc; bg.x = (W - bg.w) / 2; bg.y = (H - bg.h) / 2;
    bg.hz = bg.y + bg.h * .31; bg.sunx = bg.x + bg.w * .37; bg.suny = bg.y + bg.h * .2;
    const seaH = H - bg.hz, size = Math.min(W * .22, seaH * .62);
    const spots = { red: [.19, .66], gold: [.5, .42], pink: [.81, .66] };
    TEAMS.forEach(t => { const s = ships[t]; if (!s) return; s.bx = W * spots[t][0]; s.by = bg.hz + seaH * spots[t][1]; s.size = size * (t === 'gold' ? .88 : 1); });
  }
  function resize() {
    const r = cv.getBoundingClientRect();
    dpr = Math.min(dprCap, window.devicePixelRatio || 1);
    W = Math.max(300, r.width); H = Math.max(220, r.height);
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layout();
  }
  function shipBox(t) {
    const s = ships[t], im = imgs[t];
    const ratio = im && im.naturalWidth ? im.naturalWidth / im.naturalHeight : .85;
    const h = s.size, w = h * ratio;
    return { x: s.x, y: s.y, w, h };
  }
  function anchor(t, fx = .5, fy = .5) { const b = shipBox(t); return [b.x + (fx - .5) * b.w, b.y + (fy - .5) * b.h]; }

  // ---------- hạt ----------
  const load = () => shots.length + queue.length * 1.5;
  const lod = () => { const n = load(); return n > 45 ? .3 : n > 20 ? .55 : 1; };
  function spawn(p) {
    if (!p.force) { if (Q < 1 && Math.random() > Q) return; if (partsA.length + partsN.length > MAXP) return; }
    const add = p.add === undefined ? true : p.add;
    (add ? partsA : partsN).push({ x: p.x, y: p.y, vx: p.vx || 0, vy: p.vy || 0, life: p.life || 1, age: 0, size: p.size || 4, grow: p.grow || 0, g: p.g || 0, drag: p.drag === undefined ? .98 : p.drag, color: p.color || '#fff', fade: p.fade === undefined ? 1 : p.fade });
  }
  function explosion(x, y, big = 1, kind = 'blast') {
    const L = lod();
    if (rings.length < 40) rings.push({ x, y, r: 6, max: 70 * big, life: 0, color: kind === 'water' ? '#bfeaff' : '#ffd9a0' });
    const n = Math.max(5, Math.round(34 * big * L));
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 6.283), v = rnd(40, 240) * big;
      const col = kind === 'water' ? ['#e8fbff', '#8fd8f0', '#fff'][i % 3] : ['#fff6c8', '#ffc14d', '#ff7a2e', '#ff4b2b'][i % 4];
      spawn({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (kind === 'water' ? 120 : 20), life: rnd(.4, .95), size: rnd(2.5, 6) * big, grow: -3, g: kind === 'water' ? 380 : 60, color: col, drag: .94 });
    }
    for (let i = 0, ns = Math.round(7 * big * L); i < ns; i++) spawn({ x: x + rnd(-14, 14), y: y + rnd(-10, 10), vx: rnd(-30, 30), vy: rnd(-90, -35), life: rnd(.9, 1.7), size: rnd(8, 15) * big, grow: 11, color: 'rgba(190,195,205,.2)', add: false, drag: .97, fade: 1 });
    shake = Math.max(shake, 7 * big * (L < 1 ? .5 : 1));
  }
  function trail(x, y, col, size = 5, life = .35) { spawn({ x: x + rnd(-2, 2), y: y + rnd(-2, 2), vx: rnd(-14, 14), vy: rnd(-14, 14), life, size, grow: -6, color: col, drag: .9 }); }

  // ---------- đạn theo vũ khí ----------
  const WEAPON = {
    molotov: { dur: 1.05, arc: .55, spin: true, col: '#ff9a2e', draw: 'bottle', fire: true },
    cannon: { dur: .7, arc: .12, col: '#222', draw: 'ball', smoke: true },
    bomb: { dur: 1.2, arc: .8, col: '#1c1c20', draw: 'bomb' },
    firework: { dur: 1.0, arc: .35, col: '#ffe36e', draw: 'rocket', sparks: true },
    torpedo: { dur: 1.45, arc: 0, col: '#9aa8b4', draw: 'torpedo', water: true },
    bow: { dur: .62, arc: .2, col: '#e8d6a8', draw: 'arrow' },
    gun: { dur: .4, arc: 0, col: '#ffe9a0', draw: 'bullet', rapid: true },
    bazooka: { dur: .9, arc: .1, col: '#ff8a3d', draw: 'rocket', smoke: true, big: true },
    flamethrower: { dur: .85, arc: 0, col: '#ff7a1a', draw: 'flame', stream: true }
  };

  function fire(ev, onImpact) { queue.push({ ev, onImpact }); }
  function launch(item) {
    const ev = item.ev, onImpact = item.onImpact, w = WEAPON[ev.weaponId] || WEAPON.cannon, A = ships[ev.attackerTeamId];
    if (!A) { (ev.targets || []).forEach(tg => onImpact && onImpact(tg)); return; }
    const L = lod();
    A.recoil = 1; A.flash = 1;
    const muzzle = anchor(ev.attackerTeamId, .5 + rnd(-.12, .12), .38);
    for (let i = 0, n = Math.round(16 * L); i < n; i++) spawn({ x: muzzle[0], y: muzzle[1], vx: rnd(-120, 120), vy: rnd(-120, 40), life: rnd(.2, .5), size: rnd(4, 9), grow: -8, color: i % 2 ? '#fff2b0' : '#ffb347', drag: .9 });
    (ev.targets || []).forEach((tg, i) => {
      const n = w.rapid ? Math.max(2, Math.round(5 * L)) : w.stream ? Math.max(5, Math.round(18 * L)) : 1;
      for (let k = 0; k < n; k++) shots.push({ w, ev, tg, from: muzzle, delay: i * .14 + k * (w.rapid ? .07 : w.stream ? .035 : 0), t: 0, lastHit: k === n - 1, rot: 0, onImpact, tick: 0 });
    });
  }
  function collapse(item) { // quá tải: bỏ đạn bay nhưng vẫn áp dụng kết quả
    const ev = item.ev;
    (ev.targets || []).forEach(tg => {
      const T = ships[tg.teamId]; if (!T) return;
      const [x, y] = hitPoint(tg);
      if (Math.random() < .35) explosion(x, y, .35);
      T.hit = 1; T.shakeT = .3; T.burn = Math.max(T.burn, 1.2);
      addFloat('d' + tg.teamId, tg.damage, { x, y: y - 20, crit: !!ev.isCrit });
      if (tg.sunk && !T.sunk && !T.sinking) T.sinking = .001;
      item.onImpact && item.onImpact(tg);
    });
  }
  function pump(dt) {
    while (queue.length > MAXQ) collapse(queue.shift());
    pumpT -= dt;
    if (pumpT <= 0 && queue.length && shots.length < MAXSHOTS) { launch(queue.shift()); pumpT = clamp(1.8 / (queue.length + 1), .04, .15); }
  }
  function addFloat(key, amount, o) {
    const text = v => (o.heal ? '+' : '−') + Math.round(v).toLocaleString('vi-VN') + (o.heal ? ' HP' : o.crit ? '  CRIT!' : '');
    const g = aggF[key];
    if (g && g.f.age < .9 && floats.includes(g.f)) { g.sum += amount; g.crit = g.crit || !!o.crit; o.crit = g.crit; g.f.crit = g.crit; g.f.text = text(g.sum); g.f.age = Math.min(g.f.age, .35); return; }
    if (floats.length > 12) floats.shift();
    const f = { x: o.x, y: o.y, text: text(amount), crit: !!o.crit, age: 0, life: 1.9, color: o.heal ? '#6bf0a6' : '#ff5d52' };
    floats.push(f); aggF[key] = { f, sum: amount, crit: !!o.crit };
  }
  function celebrate(teamId) { celeb = { id: teamId, until: time + 14, t: 0 }; }
  function stopCelebrate() { celeb = null; }
  function stepCelebrate(dt) {
    if (!celeb) return;
    if (time > celeb.until) { celeb = null; return; }
    const s = ships[celeb.id]; if (!s) return;
    s.flash = Math.max(s.flash, .5); celeb.t -= dt;
    if (celeb.t <= 0) {
      celeb.t = rnd(.22, .4);
      const cx = s.bx + rnd(-W * .2, W * .2), cy = Math.max(60, s.by - s.size * .6 - rnd(20, H * .25));
      const cols = [['#ff6ad5', '#ffd1f2'], ['#6af0ff', '#d4fbff'], ['#ffe36e', '#fff5c2'], ['#9dff6a', '#e6ffd4']][(Math.random() * 4) | 0];
      for (let i = 0; i < 38; i++) { const an = rnd(0, 6.283), v = rnd(60, 230); spawn({ x: cx, y: cy, vx: Math.cos(an) * v, vy: Math.sin(an) * v, life: rnd(.8, 1.5), size: rnd(2, 4.2), grow: -1.4, g: 120, drag: .965, color: cols[i % 2], force: true }); }
      if (rings.length < 40) rings.push({ x: cx, y: cy, r: 4, max: 60, life: 0, color: cols[0] });
    }
    for (let i = 0; i < 2; i++) spawn({ x: rnd(0, W), y: -8, vx: rnd(-25, 25), vy: rnd(70, 150), g: 25, life: rnd(3, 4.5), size: rnd(2.5, 4.5), drag: 1, color: ['#ffd166', '#ff6a5f', '#6af0ff', '#ff8cc6', '#9dff6a'][(Math.random() * 5) | 0], add: false, force: true });
  }
  function hitPoint(tg) { const p = anchor(tg.teamId, .5 + rnd(-.1, .1), .52 + rnd(-.08, .08)); return p; }

  function stepShot(s, dt) {
    if (s.delay > 0) { s.delay -= dt; return true; }
    if (!s.to) { s.to = s.w.water ? anchor(s.tg.teamId, .5, .82) : hitPoint(s.tg); s.from = s.from.slice(); }
    s.t += dt / s.w.dur;
    const k = clamp(s.t, 0, 1);
    const e = s.w.arc > 0 ? k : ease(k) * .35 + k * .65;
    const dx = s.to[0] - s.from[0], dy = s.to[1] - s.from[1];
    const dist = Math.hypot(dx, dy);
    const lift = -Math.sin(Math.PI * k) * dist * s.w.arc;
    const px = s.from[0] + dx * e, py = s.from[1] + dy * e + lift;
    const nx = s.from[0] + dx * clamp(e + .01, 0, 1), ny = s.from[1] + dy * clamp(e + .01, 0, 1) - Math.sin(Math.PI * clamp(k + .01, 0, 1)) * dist * s.w.arc;
    s.x = px; s.y = py; s.ang = Math.atan2(ny - py, nx - px);
    const c = s.w.col; s.tick++;
    if (load() > 20 && (s.tick & 1)) { /* bớt vệt khi quá tải */ }
    else if (s.w.fire || s.w.stream) trail(px, py, ['#ffd24a', '#ff8a1f', '#ff4a1a'][(Math.random() * 3) | 0], rnd(6, 11), .4);
    else if (s.w.smoke) { spawn({ x: px, y: py, life: .8, size: 8, grow: 12, color: 'rgba(205,210,220,.16)', add: false, vx: rnd(-8, 8), vy: rnd(-8, 8) }); trail(px, py, '#ffb25c', 4, .2); }
    else if (s.w.sparks) { trail(px, py, ['#ffe36e', '#ff7ae0', '#7ae8ff'][(Math.random() * 3) | 0], 4, .5); }
    else if (s.w.water) { spawn({ x: px, y: py, life: .9, size: 6, grow: 10, color: 'rgba(220,245,255,.45)', add: false, vx: rnd(-10, 10), vy: rnd(-4, 8) }); }
    else trail(px, py, c, 3, .25);
    if (s.t >= 1) {
      impact(s);
      return false;
    }
    return true;
  }

  function impact(s) {
    const [x, y] = s.to, id = s.ev.weaponId;
    const T = ships[s.tg.teamId];
    const water = id === 'torpedo';
    explosion(x, y, id === 'bazooka' || id === 'bomb' ? 1.5 : id === 'torpedo' ? 1.3 : id === 'gun' || id === 'bow' ? .45 : 1, water ? 'water' : 'blast');
    if (water) explosion(x, y - 10, 1, 'blast');
    if (id === 'firework') for (let i = 0, nf = Math.round(50 * lod()); i < nf; i++) { const a = rnd(0, 6.283), v = rnd(80, 220); spawn({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(.6, 1.2), size: rnd(2, 4.5), grow: -2, g: 140, drag: .96, color: ['#ff6ad5', '#6af0ff', '#ffe36e', '#9dff6a'][i % 4] }); }
    if (id === 'molotov' || id === 'flamethrower') T.burn = Math.max(T.burn, 4.5);
    T.hit = 1; T.shakeT = .5; T.burn = Math.max(T.burn, 1.6);
    if (s.lastHit) {
      addFloat('d' + s.tg.teamId, s.tg.damage, { x, y: y - 20, crit: !!s.ev.isCrit });
      if (s.ev.isCrit) { shake = Math.max(shake, 14 * (lod() < 1 ? .6 : 1)); if (rings.length < 40) rings.push({ x, y, r: 10, max: 120, life: 0, color: '#ffd166' }); }
      if (s.tg.sunk && !T.sunk && !T.sinking) T.sinking = 0.001;
      s.onImpact && s.onImpact(s.tg);
    }
  }

  function heal(teamId, amount) {
    const s = ships[teamId]; if (!s) return;
    s.heal = 1;
    for (let i = 0, n = Math.round(40 * lod()); i < n; i++) { const p = anchor(teamId, rnd(.2, .8), rnd(.3, .9)); spawn({ x: p[0], y: p[1], vx: rnd(-20, 20), vy: rnd(-90, -40), life: rnd(1, 1.8), size: rnd(3, 6), grow: -1.5, color: ['#7dffb5', '#c9ffd9', '#4be08c'][i % 3], drag: .985 }); }
    const p = anchor(teamId, .5, .2); addFloat('h' + teamId, amount, { x: p[0], y: p[1], heal: true });
  }
  function setHp(teamId, hp, maxHp) {
    const s = ships[teamId]; if (!s) return;
    s.hp = hp; s.maxHp = maxHp;
    if (hp <= 0 && !s.sinking && !s.sunk) s.sinking = 0.001;
    if (hp > 0 && (s.sinking || s.sunk)) { s.sinking = 0; s.sunk = false; }
  }

  // ---------- vẽ ----------
  const NAME = { red: 'HẢI TẶC ĐỎ', gold: 'HẢI TẶC VÀNG', pink: 'HẢI TẶC HỒNG' };
  const DARK = { red: '#a8322c', gold: '#b58412', pink: '#b04a84' };
  const SP = [];
  (function () { const g = () => { let u = 0, v = 0; while (!u) u = Math.random(); v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283 * v); };
    for (let i = 0; i < 200; i++) SP.push({ d: Math.pow(Math.random(), .8), g: i < 140 ? g() : null, u: Math.random(), ph: rnd(0, 6.283), sp: rnd(1.5, 5) }); })();

  function drawBackdrop() {
    ctx.fillStyle = '#0a2f49'; ctx.fillRect(0, 0, W, H);
    if (bgImg.complete && bgImg.naturalWidth) ctx.drawImage(bgImg, bg.x + Math.sin(time * .17) * 6, bg.y + Math.sin(time * .11) * 2, bg.w, bg.h);
    const seaH = H - bg.hz;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < (Q > .5 ? 5 : 2); i++) { // tia nắng
      const ang = Math.PI * (.22 + i * .11) + Math.sin(time * .25 + i * 1.7) * .05, len = H * 1.4, wd = .06 + (i % 3) * .025;
      const gr = ctx.createLinearGradient(bg.sunx, bg.suny, bg.sunx + Math.cos(ang) * len, bg.suny + Math.sin(ang) * len);
      gr.addColorStop(0, 'rgba(255,236,190,.075)'); gr.addColorStop(1, 'rgba(255,236,190,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(bg.sunx, bg.suny);
      ctx.lineTo(bg.sunx + Math.cos(ang - wd) * len, bg.suny + Math.sin(ang - wd) * len);
      ctx.lineTo(bg.sunx + Math.cos(ang + wd) * len, bg.suny + Math.sin(ang + wd) * len); ctx.fill();
    }
    const stride = Q > .8 ? 1 : Q > .5 ? 2 : 3;
    for (let kk = 0; kk < SP.length; kk += stride) { const p = SP[kk]; // nắng lấp lánh trên mặt nước
      const y = bg.hz + 6 + p.d * seaH, x = p.g !== null ? bg.sunx + p.g * (30 + p.d * seaH * .33) : p.u * W;
      const k = Math.pow(Math.max(0, Math.sin(time * p.sp + p.ph)), 5) * (p.g !== null ? 1 : .45);
      if (k < .05) continue;
      const r = .8 + p.d * 2.4;
      ctx.globalAlpha = k * .95; ctx.fillStyle = p.g !== null ? '#fff6d8' : '#d8f3ff'; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
      if (r > 2.2 && k > .6) { ctx.fillRect(x - r * 3, y - .6, r * 6, 1.2); ctx.fillRect(x - .6, y - r * 3, 1.2, r * 6); }
    }
    ctx.restore();
    ctx.save(); ctx.strokeStyle = '#eaf8ff'; ctx.lineCap = 'round'; // vệt sóng trôi theo phối cảnh
    for (let i = 0, nS = Math.round(46 * Math.max(.4, Q)); i < nS; i++) {
      const d = Math.pow((i * .6180339) % 1, 1.6), y = bg.hz + 12 + d * (seaH - 12), len = 24 + d * 170;
      const x = ((((i * .7548776662) % 1) * (W + 300)) + time * (8 + d * 30)) % (W + 300) - 150;
      ctx.globalAlpha = (.07 + d * .16) * (.6 + .4 * Math.sin(time * 1.3 + i)); ctx.lineWidth = .8 + d * 2.2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + len / 2, y - 2 - d * 4 * Math.sin(time + i), x + len, y); ctx.stroke();
    }
    ctx.restore();
  }
  function drawWaterline(t) {
    const s = ships[t], b = shipBox(t), wy = s.by + s.size * .3, half = b.w * .66, depth = b.h * .2;
    if (!s.rip) { s.rip = []; s.ripT = 0; }
    s.ripT -= dtf; if (s.ripT <= 0) { s.ripT = rnd(.7, 1.2); s.rip.push({ r: b.w * .3, a: .55 }); }
    const top = x => wy + Math.sin(x / 24 + time * 2.2 + s.ph) * 3.2 + Math.sin(x / 10 - time * 3.1) * 1.4;
    const env = x => Math.pow(Math.max(0, 1 - Math.pow((x - b.x) / half, 2)), .7);
    ctx.save();
    ctx.beginPath(); ctx.moveTo(b.x - half, top(b.x - half));
    for (let x = b.x - half; x <= b.x + half; x += 6) ctx.lineTo(x, top(x));
    for (let x = b.x + half; x >= b.x - half; x -= 6) ctx.lineTo(x, top(x) + depth * env(x));
    ctx.closePath();
    const gr = ctx.createLinearGradient(0, wy - 4, 0, wy + depth);
    gr.addColorStop(0, 'rgba(90,175,215,.5)'); gr.addColorStop(.3, 'rgba(22,84,138,.82)'); gr.addColorStop(1, 'rgba(10,46,86,0)');
    ctx.fillStyle = gr; ctx.fill();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); for (let x = b.x - half * .92; x <= b.x + half * .92; x += 5) { const y = top(x) + 1; x === b.x - half * .92 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.strokeStyle = 'rgba(245,253,255,.78)'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath(); for (let x = b.x - half * .8; x <= b.x + half * .8; x += 5) { const y = top(x) + 6 + Math.sin(x / 15 - time * 2) * 1.5; x === b.x - half * .8 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.strokeStyle = 'rgba(220,245,255,.32)'; ctx.lineWidth = 1.6; ctx.stroke();
    for (let i = s.rip.length - 1; i >= 0; i--) {
      const r = s.rip[i]; r.r += dtf * b.w * .3; r.a -= dtf * .35; if (r.a <= 0) { s.rip.splice(i, 1); continue; }
      ctx.globalAlpha = r.a; ctx.strokeStyle = '#e6faff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(b.x, wy + 8, r.r, r.r * .14, 0, 0, 6.283); ctx.stroke();
    }
    ctx.restore();
    if (!s.sunk && Math.random() < .1) spawn({ x: b.x + rnd(-half * .7, half * .7), y: wy, vx: rnd(-15, 15), vy: rnd(-45, -15), life: rnd(.5, .9), size: rnd(1.5, 3.5), grow: -2, g: 140, color: 'rgba(235,250,255,.9)', add: false, fade: 1 });
  }
  function drawShip(t) {
    const s = ships[t], im = imgs[t]; if (!s || !im || !im.complete || !im.naturalWidth) return;
    const bob = Math.sin(time * 1.5 + s.ph) * 5, roll = Math.sin(time * 1.1 + s.ph) * .035;
    let rec = 0, tilt = 0, sink = 0, alpha = 1;
    if (s.recoil > 0) { rec = -Math.sin((1 - s.recoil) * Math.PI) * 9; s.recoil = Math.max(0, s.recoil - .04); }
    if (s.hit > 0) { tilt = Math.sin(s.hit * 18) * .05 * s.hit; s.hit = Math.max(0, s.hit - .035); }
    if (s.sinking > 0) { s.sinking = Math.min(1, s.sinking + .0045); sink = ease(s.sinking); tilt += .35 * sink; alpha = 1 - sink * .5; if (s.sinking >= 1) { s.sunk = true; s.sinking = 0; } }
    if (s.sunk) { sink = 1; tilt += .35; alpha = .5; }
    s.x = s.bx + rec * (s.bx < W / 2 ? 1 : -1) * .3 + (s.shakeT > 0 ? rnd(-3, 3) * s.shakeT : 0); s.y = s.by + bob + sink * s.size * .46;
    if (s.shakeT > 0) s.shakeT = Math.max(0, s.shakeT - .016);
    const b = shipBox(t);
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(roll + tilt); ctx.globalAlpha = alpha;
    if ((s.flash > 0 || s.heal > 0) && Q >= .8 && load() <= 18) { ctx.shadowColor = s.heal > 0 ? '#6bf0a6' : GLOW[t]; ctx.shadowBlur = 30 * Math.max(s.flash, s.heal); }
    ctx.drawImage(im, -b.w / 2, -b.h / 2, b.w, b.h);
    if (s.hit > 0 && load() <= 30) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = s.hit * .55; ctx.drawImage(im, -b.w / 2, -b.h / 2, b.w, b.h); }
    ctx.restore();
    s.flash = Math.max(0, s.flash - .05); s.heal = Math.max(0, s.heal - .02);
    drawWaterline(t);
    const hpPct = s.maxHp ? s.hp / s.maxHp : 1;
    const fireLevel = (s.burn > 0 ? 1 : 0) + (hpPct < .5 ? 1 : 0) + (hpPct < .2 ? 1 : 0);
    if (s.burn > 0) s.burn -= .016;
    if (!s.sunk && fireLevel > 0 && Math.random() < .35 * fireLevel) {
      const p = anchor(t, rnd(.3, .7), rnd(.3, .55));
      spawn({ x: p[0], y: p[1], vx: rnd(-10, 10), vy: rnd(-70, -35), life: rnd(.45, .8), size: rnd(6, 12), grow: -6, color: ['#ffd24a', '#ff8a1f', '#ff4a1a'][(Math.random() * 3) | 0] });
      if (Math.random() < .5) spawn({ x: p[0], y: p[1] - 8, vx: rnd(-14, 14), vy: rnd(-60, -30), life: rnd(1.2, 2.4), size: rnd(10, 20), grow: 14, color: 'rgba(175,180,190,.2)', add: false, fade: 1 });
    }
  }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function drawLabel(t) {
    const s = ships[t], cx = s.bx, bw = clamp(W * .2, 170, 250), top = Math.max(8, s.by - s.size * .5 - 62), pw = bw + 24, ph = 56, mx = s.maxHp || 1;
    ctx.save();
    rr(cx - pw / 2, top, pw, ph, 14); ctx.fillStyle = 'rgba(4,18,32,.68)'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = s.hit > 0 ? '#fff' : GLOW[t]; ctx.stroke();
    ctx.textAlign = 'center'; ctx.font = '900 13px "Be Vietnam Pro",sans-serif'; ctx.fillStyle = GLOW[t]; ctx.fillText('☠ ' + NAME[t], cx, top + 19);
    const bx = cx - bw / 2, by = top + 28, bh = 18;
    s.shown += (s.hp - s.shown) * .12; if (s.chip < s.shown) s.chip = s.shown; else s.chip += (s.shown - s.chip) * .025;
    rr(bx, by, bw, bh, 9); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fill();
    ctx.save(); rr(bx, by, bw, bh, 9); ctx.clip();
    ctx.fillStyle = '#ffe9b0'; ctx.fillRect(bx, by, bw * clamp(s.chip / mx, 0, 1), bh);
    const gr = ctx.createLinearGradient(0, by, 0, by + bh); gr.addColorStop(0, GLOW[t]); gr.addColorStop(1, DARK[t]);
    const fw = bw * clamp(s.shown / mx, 0, 1); ctx.fillStyle = gr; ctx.fillRect(bx, by, fw, bh);
    ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(bx, by + 2, fw, 4);
    ctx.restore();
    ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(255,255,255,.4)'; rr(bx, by, bw, bh, 9); ctx.stroke();
    const txt = s.sunk ? 'ĐÃ CHÌM' : `${Math.round(Math.max(0, s.shown)).toLocaleString('vi-VN')} / ${mx.toLocaleString('vi-VN')}`;
    ctx.font = '900 12px "Be Vietnam Pro",sans-serif'; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(txt, cx, by + 13.5); ctx.fillStyle = '#fff'; ctx.fillText(txt, cx, by + 13.5);
    ctx.restore();
  }
  function drawShot(s) {
    if (s.delay > 0 || s.x === undefined) return;
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.ang);
    const d = s.w.draw, big = s.w.big ? 1.4 : 1;
    if (Q >= .8 && load() <= 18) { ctx.shadowColor = s.w.col; ctx.shadowBlur = 14; }
    if (d === 'ball') { ctx.fillStyle = '#16161a'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, 6.283); ctx.fill(); ctx.fillStyle = '#ffb25c'; ctx.beginPath(); ctx.arc(-2, -2, 2, 0, 6.283); ctx.fill(); }
    else if (d === 'bomb') { ctx.rotate(-s.ang + Math.PI / 2 + Math.sin(s.t * 6) * .3); ctx.fillStyle = '#1b1b20'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#c9a36a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -9); ctx.quadraticCurveTo(6, -16, 2, -20); ctx.stroke(); trail(s.x + 2, s.y - 20, '#ffd24a', 3, .2); }
    else if (d === 'bottle') { s.rot += .25; ctx.rotate(s.rot); ctx.fillStyle = '#3d8f4f'; ctx.fillRect(-4, -9, 8, 16); ctx.fillRect(-2, -13, 4, 5); ctx.fillStyle = '#ff9a2e'; ctx.beginPath(); ctx.arc(0, -15, 4, 0, 6.283); ctx.fill(); }
    else if (d === 'rocket') { ctx.fillStyle = s.w.big ? '#5b6b3a' : '#ff5ca8'; ctx.fillRect(-14 * big, -4 * big, 24 * big, 8 * big); ctx.fillStyle = '#e8e8ee'; ctx.beginPath(); ctx.moveTo(10 * big, -4 * big); ctx.lineTo(18 * big, 0); ctx.lineTo(10 * big, 4 * big); ctx.fill(); ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.moveTo(-14 * big, -3); ctx.lineTo(-26 * big - rnd(0, 8), 0); ctx.lineTo(-14 * big, 3); ctx.fill(); }
    else if (d === 'torpedo') { ctx.fillStyle = '#8c98a4'; ctx.beginPath(); ctx.ellipse(0, 0, 16, 5, 0, 0, 6.283); ctx.fill(); ctx.fillStyle = '#c0453a'; ctx.fillRect(8, -3, 5, 6); }
    else if (d === 'arrow') { ctx.strokeStyle = '#e8d6a8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(10, 0); ctx.stroke(); ctx.fillStyle = '#cfd6dc'; ctx.beginPath(); ctx.moveTo(10, -3); ctx.lineTo(17, 0); ctx.lineTo(10, 3); ctx.fill(); ctx.fillStyle = '#e24b4b'; ctx.fillRect(-16, -3, 5, 6); }
    else if (d === 'bullet') { ctx.fillStyle = '#ffe9a0'; ctx.fillRect(-9, -1.6, 16, 3.2); }
    else if (d === 'flame') { const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 14); g.addColorStop(0, '#fff3b0'); g.addColorStop(.5, '#ff9a2e'); g.addColorStop(1, 'rgba(255,60,20,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 14, 0, 6.283); ctx.fill(); }
    ctx.restore();
  }
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; time += dt; dtf = dt;
    emaDt += (dt - emaDt) * .05; qT -= dt;
    if (qT <= 0) { qT = 1; if (emaDt > .028 && Q > .35) Q = Math.max(.35, Q - .15); else if (emaDt < .019 && Q < 1) Q = Math.min(1, Q + .05); if (Q <= .5 && dprCap > 1) { dprCap = 1; resize(); } }
    pump(dt); stepCelebrate(dt);
    ctx.save();
    if (shake > .3) { ctx.translate(rnd(-shake, shake), rnd(-shake, shake)); shake *= .88; } else shake = 0;
    drawBackdrop();
    [...TEAMS].sort((a, b) => ships[a].by - ships[b].by).forEach(drawShip);
    TEAMS.forEach(drawLabel);
    for (let i = shots.length - 1; i >= 0; i--) { if (!stepShot(shots[i], dt)) { shots[i] = shots[shots.length - 1]; shots.pop(); } }
    shots.forEach(drawShot);
    // hạt (thường rồi cộng sáng)
    const stepParts = (arr, add) => {
      ctx.globalCompositeOperation = add ? 'lighter' : 'source-over';
      for (let i = arr.length - 1; i >= 0; i--) {
        const p = arr[i]; p.age += dt;
        if (p.age >= p.life) { arr[i] = arr[arr.length - 1]; arr.pop(); continue; }
        p.vy += p.g * dt; const d = Math.pow(p.drag, dt * 60); p.vx *= d; p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.size = Math.max(.3, p.size + p.grow * dt);
        ctx.globalAlpha = clamp(Math.pow(1 - p.age / p.life, p.fade), 0, 1);
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.283); ctx.fill();
      }
    };
    stepParts(partsN, false); stepParts(partsA, true);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.life += dt * 2.2; if (r.life >= 1) { rings[i] = rings[rings.length - 1]; rings.pop(); continue; } ctx.strokeStyle = r.color; ctx.globalAlpha = 1 - r.life; ctx.lineWidth = 4 * (1 - r.life) + 1; ctx.beginPath(); ctx.arc(r.x, r.y, r.r + (r.max - r.r) * ease(r.life), 0, 6.283); ctx.stroke(); }
    ctx.globalAlpha = 1;
    const vg = ctx.createRadialGradient(W / 2, H * .55, Math.min(W, H) * .35, W / 2, H * .55, Math.max(W, H) * .75); vg.addColorStop(0, 'rgba(0,10,25,0)'); vg.addColorStop(1, 'rgba(0,10,25,.5)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i]; f.age += dt; if (f.age > f.life) { floats.splice(i, 1); continue; }
      const k = f.age / f.life, pop = f.age < .18 ? 1 + (1 - f.age / .18) * .35 : 1;
      ctx.save(); ctx.globalAlpha = k > .7 ? 1 - (k - .7) / .3 : 1; ctx.translate(f.x, f.y - f.age * 38); ctx.scale(pop, pop); ctx.textAlign = 'center';
      ctx.font = `900 ${f.crit ? 21 : 16}px "Be Vietnam Pro",sans-serif`; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(10,6,6,.85)'; ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.crit ? '#ffd166' : f.color; ctx.fillText(f.text, 0, 0); ctx.restore();
    }
    ctx.restore();
    requestAnimationFrame(frame);
  }

  function init(canvas) {
    cv = canvas; ctx = cv.getContext('2d');
    TEAMS.forEach((t, i) => {
      ships[t] = { bx: 0, by: 0, x: 0, y: 0, size: 200, hp: 20000, maxHp: 20000, shown: 20000, chip: 20000, ph: i * 2.1, recoil: 0, flash: 0, hit: 0, burn: 0, heal: 0, sinking: 0, sunk: false, shakeT: 0 };
      const im = new Image(); im.src = IMG[t]; imgs[t] = im;
    });
    bgImg.onload = layout; bgImg.src = '/assets/sea-bg.jpg';
    resize(); window.addEventListener('resize', resize);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(cv);
    requestAnimationFrame(frame);
  }
  window.PirateArena = { init, fire, heal, setHp, busy: () => shots.length + queue.length, celebrate, stopCelebrate };
})();
