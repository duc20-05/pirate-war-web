/* PIRATE WAR — Màn hình tổng kết đội thắng. API: PirateVictory.show(state, mountEl, {onNew}) · hide(reset) */
(function () {
  const TEAM = {
    red: { n: 'HẢI TẶC ĐỎ', c: '#ff6a5f', img: '/assets/ship-red.png' },
    gold: { n: 'HẢI TẶC VÀNG', c: '#ffd166', img: '/assets/ship-yellow.png' },
    pink: { n: 'HẢI TẶC HỒNG', c: '#ff8cc6', img: '/assets/ship-pink.png' }
  };
  const fmt = n => Math.round(n || 0).toLocaleString('vi-VN');
  let root = null, reopen = null;
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function css() {
    if (document.getElementById('vic-css')) return;
    const s = document.createElement('style'); s.id = 'vic-css';
    s.textContent = `.vic{position:absolute;inset:0;z-index:5;display:grid;place-items:center;padding:12px;background:radial-gradient(ellipse at 50% 40%,rgba(4,18,34,.4),rgba(2,10,22,.88));animation:vicFade .5s ease both;font-family:'Be Vietnam Pro',system-ui,sans-serif;color:#f2f8fb}
.vic.hidden,.vic-reopen.hidden{display:none}
.vic-card{display:grid;grid-template-columns:minmax(220px,.8fr) 1.4fr;gap:14px 26px;align-items:center;width:min(96%,940px);max-height:100%;overflow:auto;padding:18px 24px;border-radius:20px;background:linear-gradient(160deg,rgba(10,32,56,.93),rgba(5,18,34,.95));border:2px solid var(--c);box-shadow:0 0 50px color-mix(in srgb,var(--c) 40%,transparent),0 24px 60px rgba(0,0,0,.5);animation:vicPop .6s cubic-bezier(.2,1.3,.4,1) both}
.vic-win{text-align:center}.vic-crown{font-weight:900;letter-spacing:3px;font-size:clamp(13px,1.5vw,18px);color:#ffd166;text-shadow:0 0 18px rgba(255,209,102,.6)}
.vic-ship{height:clamp(80px,15vw,160px);margin:4px auto;display:block;filter:drop-shadow(0 8px 14px rgba(0,0,0,.5)) drop-shadow(0 0 18px var(--c));animation:vicBob 3s ease-in-out infinite}
.vic-win h2{margin:2px 0 4px;font-size:clamp(20px,3vw,32px);font-weight:900;color:var(--c);letter-spacing:1px}.vic-reason{margin:0;font-size:clamp(12px,1.2vw,14px);opacity:.88;line-height:1.4}
.vic-rank{display:grid;gap:8px}.vic-row{display:grid;grid-template-columns:34px 1fr;gap:4px 10px;align-items:center;padding:8px 12px;border-radius:12px;background:rgba(255,255,255,.05);border-left:4px solid var(--rc)}
.vic-row.first{background:rgba(255,209,102,.11)}.vic-medal{font-size:24px;grid-row:span 3;text-align:center}
.vic-name{display:flex;justify-content:space-between;gap:8px;font-weight:800;font-size:14px;color:var(--rc)}.vic-name small{color:#cfe3ec;font-weight:700}
.vic-bar{position:relative;height:16px;border-radius:8px;background:rgba(0,0,0,.45);overflow:hidden}.vic-bar i{position:absolute;inset:0 auto 0 0;background:linear-gradient(180deg,var(--rc),color-mix(in srgb,var(--rc) 55%,#000))}
.vic-bar b{position:absolute;inset:0;display:grid;place-items:center;font-size:11px;font-weight:900;text-shadow:0 1px 3px #000}
.vic-stats{display:flex;flex-wrap:wrap;gap:2px 12px;font-size:11.5px;color:#cfe3ec}.vic-stats b{color:#fff}
.vic-foot{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:space-between}.vic-mvp{font-size:13px;font-weight:700;color:#ffe9a8}
.vic-actions{display:flex;gap:8px}.vic-actions button,.vic-reopen{border:0;border-radius:10px;padding:9px 15px;font-weight:800;cursor:pointer;background:#f0c45c;color:#241800;font-family:inherit}
.vic-actions button.ghost{background:rgba(255,255,255,.14);color:#fff}.vic-reopen{position:absolute;top:10px;right:10px;z-index:6;padding:7px 12px;font-size:12px}
@keyframes vicFade{from{opacity:0}to{opacity:1}}@keyframes vicPop{from{opacity:0;transform:scale(.86) translateY(20px)}to{opacity:1;transform:none}}@keyframes vicBob{50%{transform:translateY(-6px) rotate(-1.2deg)}}
@media(max-width:760px){.vic-card{grid-template-columns:1fr}}`;
    document.head.append(s);
  }
  function analyze(state) {
    const players = state.players || [];
    const teams = (state.teams || []).map(t => {
      const ps = players.filter(p => p.teamId === t.id);
      const answered = ps.reduce((s, p) => s + (p.answered || 0), 0), correct = ps.reduce((s, p) => s + (p.correct || 0), 0);
      const top = ps.slice().sort((a, b) => (b.dealt || 0) - (a.dealt || 0))[0];
      return { id: t.id, hp: t.hp, maxHp: t.maxHp, dmg: t.totalDamage || 0, heal: t.totalHealing || 0, members: ps.length, answered, correct, acc: answered ? Math.round(correct / answered * 100) : 0, top };
    });
    teams.sort((a, b) => (b.id === state.winner) - (a.id === state.winner) || (b.hp > 0) - (a.hp > 0) || b.hp - a.hp);
    const mvp = players.slice().sort((a, b) => (b.dealt || 0) - (a.dealt || 0))[0];
    return { teams, mvp, alive: teams.filter(t => t.hp > 0).length };
  }
  function show(state, mount, hooks) {
    css(); hooks = hooks || {}; mount = mount || document.body;
    const a = analyze(state), w = a.teams[0], wt = TEAM[w.id] || TEAM.red;
    if (!root) {
      root = el('div', 'vic'); reopen = el('button', 'vic-reopen hidden', '🏆 Xem tổng kết');
      reopen.onclick = () => { root.classList.remove('hidden'); reopen.classList.add('hidden'); };
    }
    mount.append(root, reopen); root.classList.remove('hidden'); reopen.classList.add('hidden'); root.replaceChildren();
    const card = el('div', 'vic-card'); card.style.setProperty('--c', wt.c);
    const win = el('div', 'vic-win'); win.append(el('div', 'vic-crown', '🏆 CHIẾN THẮNG 🏆'));
    const img = el('img', 'vic-ship'); img.src = wt.img; img.alt = '';
    const reason = (state.endReason === 'last_standing' || a.alive <= 1) ? 'Đội duy nhất còn sống sót đến cuối trận.' : `Đội còn nhiều máu nhất khi trận đấu kết thúc (${fmt(w.hp)} HP).`;
    win.append(img, el('h2', '', wt.n), el('p', 'vic-reason', reason));
    const rank = el('div', 'vic-rank');
    a.teams.forEach((t, i) => {
      const tt = TEAM[t.id] || TEAM.red, row = el('div', 'vic-row' + (i === 0 ? ' first' : '')); row.style.setProperty('--rc', tt.c);
      const bar = el('div', 'vic-bar'), fill = el('i'); fill.style.width = Math.max(0, Math.min(100, t.hp / (t.maxHp || 1) * 100)) + '%';
      bar.append(fill, el('b', '', t.hp <= 0 ? 'ĐÃ CHÌM' : `${fmt(t.hp)} / ${fmt(t.maxHp)}`));
      const name = el('div', 'vic-name'); name.append(el('span', '', tt.n), el('small', '', `${t.members} thuyền viên`));
      const st = el('div', 'vic-stats');
      [['⚔ Sát thương gây ra: ', fmt(t.dmg)], ['💚 Hồi máu: ', fmt(t.heal)], ['✔ Trả lời đúng: ', `${t.correct}/${t.answered} (${t.acc}%)`]].forEach(([l, v]) => { const s = el('span', '', l); s.append(el('b', '', v)); st.append(s); });
      if (t.top && t.top.dealt > 0) { const s = el('span', '', '⭐ '); s.append(el('b', '', t.top.name)); st.append(s); }
      row.append(el('div', 'vic-medal', ['🥇', '🥈', '🥉'][i] || ''), name, bar, st); rank.append(row);
    });
    const foot = el('div', 'vic-foot');
    const mt = a.mvp && a.mvp.dealt > 0 ? `⭐ Xạ thủ xuất sắc nhất: ${a.mvp.name} (${(TEAM[a.mvp.teamId] || TEAM.red).n.replace('HẢI TẶC ', '')}) — ${fmt(a.mvp.dealt)} sát thương` : 'Cảm ơn mọi người đã tham gia!';
    const acts = el('div', 'vic-actions'), b1 = el('button', 'ghost', 'Xem lại chiến trường'), b2 = el('button', '', 'Trận mới');
    b1.onclick = () => { root.classList.add('hidden'); reopen.classList.remove('hidden'); };
    b2.onclick = () => (hooks.onNew ? hooks.onNew() : location.reload());
    acts.append(b1, b2); foot.append(el('div', 'vic-mvp', mt), acts);
    card.append(win, rank, foot); root.append(card);
  }
  function hide(reset) { if (!root) return; root.classList.add('hidden'); reopen.classList.add('hidden'); if (reset) { root.replaceChildren(); } }
  window.PirateVictory = { show, hide };
})();
