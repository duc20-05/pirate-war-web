// HANDOFF MARKER: PIRATE_WAR_HANDOFF_V3 — see ../NEXT_AI_HANDOFF.md.
(() => {
  const $ = id => document.getElementById(id);
  const TEAMS = {
    red: { name: 'HẢI TẶC ĐỎ', hp: 20000, maxHp: 20000, damage: 0 },
    gold: { name: 'HẢI TẶC VÀNG', hp: 20000, maxHp: 20000, damage: 0 },
    pink: { name: 'HẢI TẶC HỒNG', hp: 20000, maxHp: 20000, damage: 0 }
  };
  const WEAPONS = [
    { id: 'molotov', name: 'Bom xăng', icon: '🧨', damage: 400 },
    { id: 'cannon', name: 'Đại bác', icon: '💣', damage: 500 },
    { id: 'bomb', name: 'Bom', icon: '💥', damage: 550 },
    { id: 'firework', name: 'Pháo nổ', icon: '🎆', damage: 450 },
    { id: 'torpedo', name: 'Ngư lôi', icon: '🚀', damage: 700 },
    { id: 'bow', name: 'Bắn cung', icon: '🏹', damage: 300 },
    { id: 'gun', name: 'Bắn súng', icon: '🔫', damage: 350 },
    { id: 'bazooka', name: 'Súng bazooka', icon: '🚀', damage: 650 },
    { id: 'flamethrower', name: 'Phun lửa', icon: '🔥', damage: 550 }
  ];
  const LETTERS = ['A', 'B', 'C', 'D'];
  const PROJECTILES = { molotov: '🧨', cannon: '🟠', bomb: '💣', firework: '🎆', torpedo: '🚀', bow: '➶', gun: '✹', bazooka: '🚀', flamethrower: '🔥' };
  let ownTeam = 'red', order = [], rewards = {}, index = 0, correct = 0, totalDamage = 0;
  let startedAt = 0, timer = null, finished = false, locked = false, nextTimer = null;
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const fmt = n => Math.round(Number(n) || 0).toLocaleString('vi-VN');
  function resetState() {
    Object.values(TEAMS).forEach(t => { t.hp = t.maxHp; t.damage = 0; });
    index = 0; correct = 0; totalDamage = 0; finished = false; locked = false;
    clearInterval(timer); clearTimeout(nextTimer);
  }
  function paintShips() {
    Object.entries(TEAMS).forEach(([id, team]) => {
      $(`demo-hp-${id}`).style.width = `${team.hp / team.maxHp * 100}%`;
      $(`demo-hplabel-${id}`).textContent = `${fmt(team.hp)} / ${fmt(team.maxHp)}`;
      $(`demo-damage-${id}`).textContent = fmt(team.damage);
      $(`demo-state-${id}`).textContent = team.hp > 0 ? 'SẴN SÀNG' : 'ĐÃ CHÌM';
      const card = document.querySelector(`.ship-card[data-team="${id}"]`);
      card?.classList.toggle('ship-sunk', team.hp <= 0);
    });
    $('demoOwnHp').textContent = fmt(TEAMS[ownTeam].hp);
  }
  function paintStats() {
    $('demoTeamName').textContent = TEAMS[ownTeam].name;
    $('demoProgress').textContent = `${Math.min(index, 20)} / 20`;
    $('demoCorrect').textContent = correct;
    $('demoTotalDamage').textContent = fmt(totalDamage);
    $('demoOwnHp').textContent = fmt(TEAMS[ownTeam].hp);
  }
  function log(text) { $('demoLog').textContent = text; }
  function make(tag, className, text) { const el = document.createElement(tag); if (className) el.className = className; if (text !== undefined) el.textContent = text; return el; }
  function makeDeck() {
    const attacks = WEAPONS.flatMap(weapon => [{ ...weapon }, { ...weapon }]);
    const shuffled = shuffle([...attacks, { id: 'heal200', name: 'Hồi 200 máu', icon: '💚', heal: 200 }, { id: 'heal500', name: 'Hồi 500 máu', icon: '💚', heal: 500 }]);
    return Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, shuffled[i]]));
  }
  function start() {
    resetState(); ownTeam = $('demoOwnTeam').value; order = shuffle(window.PW_QUESTIONS); rewards = makeDeck();
    $('demoBattleStatus').textContent = 'GIAO TRANH ĐANG DIỄN RA';
    hide('demoReady'); hide('demoFinished'); show('demoQuestionCard');
    paintShips(); paintStats(); log('Bạn đã ra khơi. Buff được hiển thị trước mỗi câu; trả lời đúng sẽ tấn công đồng thời hai tàu còn lại.');
    renderQuestion();
  }
  function renderRewardPreview(reward) {
    $('demoRewardPreview').classList.toggle('is-heal', Boolean(reward.heal));
    $('demoRewardIcon').textContent = reward.icon;
    $('demoRewardName').textContent = reward.name;
    $('demoRewardMeta').textContent = reward.heal ? `Hồi ${fmt(reward.heal)} HP cho tàu đội bạn` : `${fmt(reward.damage)} sát thương lên MỖI tàu đối thủ`;
  }
  function renderQuestion() {
    if (index >= 20) { finish(); return; }
    locked = false;
    const question = order[index];
    const reward = rewards[question.id];
    $('demoLevel').textContent = `MỨC ${question.level.toUpperCase()}`;
    $('demoQuestionNo').textContent = `CÂU ${String(index + 1).padStart(2, '0')} / 20`;
    $('demoQuestionText').textContent = question.text;
    renderRewardPreview(reward);
    $('demoOptions').replaceChildren();
    question.options.forEach((text, i) => {
      const button = make('button', 'answer-choice'); button.type = 'button';
      button.append(make('b', '', LETTERS[i]), make('span', '', text));
      button.addEventListener('click', () => {
        if (locked) return;
        locked = true;
        [...$('demoOptions').children].forEach((el, n) => { el.classList.toggle('selected', n === i); el.disabled = true; });
        resolve(i === question.answer, i);
      });
      $('demoOptions').append(button);
    });
    $('demoResult').className = 'answer-result hidden'; $('demoResult').replaceChildren();
    startedAt = Date.now(); clearInterval(timer);
    const tick = () => {
      const elapsed = (Date.now() - startedAt) / 1000;
      const remaining = Math.max(0, 20 - elapsed);
      const crit = elapsed >= 20 ? 0 : Math.max(0, 100 - Math.floor(elapsed) * 5);
      $('demoTimer').textContent = remaining > 0 ? `${remaining.toFixed(1)}s` : 'HẾT GIỜ';
      $('demoTimer').classList.toggle('expired', remaining <= 0);
      $('demoCritPercent').textContent = `${crit}%`; $('demoCritBar').style.width = `${crit}%`;
      if (remaining <= 0) clearInterval(timer); // Keep answer buttons active; wait for the player.
    };
    tick(); timer = setInterval(tick, 100);
    paintStats();
  }
  function resolve(isCorrect, choice) {
    clearInterval(timer);
    const question = order[index]; const reward = rewards[question.id];
    const elapsed = (Date.now() - startedAt) / 1000;
    const critChance = elapsed >= 20 ? 0 : Math.max(0, 100 - Math.floor(elapsed) * 5);
    const isCrit = isCorrect && !reward.heal && Math.random() * 100 < critChance;
    const result = $('demoResult'); result.replaceChildren(); result.className = `answer-result ${isCorrect ? 'correct' : 'wrong'}`; show('demoResult');
    if (!isCorrect) {
      result.append(make('div', 'reward-line', '✕ CHƯA CHÍNH XÁC'));
      result.append(document.createTextNode(`Đáp án đúng là ${LETTERS[question.answer]}. Bạn không nhận buff ở lượt này.`));
      log(`Trả lời sai câu ${index + 1}.`); paintStats(); nextAfterDelay(); return;
    }
    correct++;
    result.append(make('div', 'reward-line', '✓ CHÍNH XÁC!'));
    if (reward.heal) {
      const ship = TEAMS[ownTeam]; const healed = Math.min(reward.heal, ship.maxHp - ship.hp); ship.hp += healed;
      result.append(document.createTextNode(`${reward.icon} ${reward.name}: +${fmt(healed)} HP cho hạm đội.`));
      floatStageText(ownTeam, `+${fmt(healed)} HP 💚`, 'battle-heal-float');
      log(`Bạn trả lời đúng câu ${index + 1}; nhận ${reward.name}.`); paintShips(); paintStats(); nextAfterDelay(); return;
    }
    result.append(make('div', 'reward-line', `${reward.icon} NHẬN ĐƯỢC: ${reward.name.toUpperCase()}`));
    result.append(document.createTextNode(`${isCrit ? 'CHÍ MẠNG ×1,5' : `Crit ${critChance}%`}. Tàu của bạn khai hỏa cả hai tàu đối thủ.`));
    if (TEAMS[ownTeam].hp <= 0) {
      result.append(make('div', '', 'Tàu đội bạn đã chìm, không thể khai hỏa.'));
      nextAfterDelay(); paintStats(); return;
    }
    attackBothTargets(reward, isCrit, result);
    paintStats();
  }
  function attackBothTargets(reward, isCrit, resultBox) {
    const stage = document.querySelector('.battle-stage'); const layer = $('demoFxLayer');
    const sourceCard = document.querySelector(`.ship-card[data-team="${ownTeam}"]`);
    const sourceArt = sourceCard?.querySelector('.ship-art');
    const sourceRect = sourceArt?.getBoundingClientRect(); const stageRect = stage?.getBoundingClientRect();
    const targets = Object.entries(TEAMS).filter(([id, team]) => id !== ownTeam && team.hp > 0);
    if (!targets.length) { resultBox.append(make('div', '', 'Không còn tàu đối thủ có thể bị tấn công.')); nextAfterDelay(); return; }
    const hits = targets.map(([id, target]) => {
      const hpBefore = target.hp; const rawDamage = Math.round(reward.damage * (isCrit ? 1.5 : 1));
      target.hp = Math.max(0, target.hp - rawDamage);
      const damage = hpBefore - target.hp;
      TEAMS[ownTeam].damage += damage; totalDamage += damage;
      return { id, target, damage, sunk: target.hp <= 0 };
    });
    const total = hits.reduce((sum, hit) => sum + hit.damage, 0);
    hits.forEach(hit => resultBox.append(make('div', '', `${hit.target.name}: −${fmt(hit.damage)} HP · còn ${fmt(hit.target.hp)} HP${hit.sunk ? ' · ĐÃ CHÌM' : ''}`)));
    resultBox.append(make('small', '', `Tổng sát thương gây ra: ${fmt(total)} HP.`));
    log(`${TEAMS[ownTeam].name} dùng ${reward.name} tấn công đồng thời hai tàu đối thủ, tổng ${fmt(total)} sát thương${isCrit ? ' chí mạng' : ''}.`);

    if (!sourceRect || !stageRect || !layer) { paintShips(); nextAfterDelay(); return; }
    const sx = sourceRect.left + sourceRect.width / 2 - stageRect.left;
    const sy = sourceRect.top + sourceRect.height / 2 - stageRect.top;
    const icon = PROJECTILES[reward.id] || reward.icon;
    const impactIcons = { molotov: '🔥', cannon: '💥', bomb: '💥', firework: '✨', torpedo: '💦', bow: '✴', gun: '💥', bazooka: '💥', flamethrower: '🔥' };
    sourceCard.classList.remove('ship-firing'); void sourceCard.offsetWidth; sourceCard.classList.add('ship-firing');
    setTimeout(() => sourceCard.classList.remove('ship-firing'), 650);
    const launch = make('div', `battle-launch launch-${reward.id}`, reward.id === 'flamethrower' ? '🔥' : '✦');
    launch.style.left = `${sx}px`; launch.style.top = `${sy}px`; layer.append(launch);
    setTimeout(() => launch.remove(), 600);
    let impactsRemaining = hits.length;
    hits.forEach((hit, i) => {
      const card = document.querySelector(`.ship-card[data-team="${hit.id}"]`);
      const art = card?.querySelector('.ship-art'); const rect = art?.getBoundingClientRect();
      if (!rect) return;
      const tx = rect.left + rect.width / 2 - stageRect.left; const ty = rect.top + rect.height / 2 - stageRect.top;
      const projectile = make('div', `battle-projectile projectile-${reward.id}`, icon);
      projectile.style.left = `${sx}px`; projectile.style.top = `${sy}px`;
      projectile.style.setProperty('--dx', `${tx - sx}px`); projectile.style.setProperty('--dy', `${ty - sy}px`);
      projectile.style.setProperty('--mid-x', `${(tx - sx) * 0.68}px`); projectile.style.setProperty('--mid-y', `${(ty - sy) * 0.68}px`);
      projectile.style.animationDelay = `${i * 90}ms`; layer.append(projectile);
      setTimeout(() => {
        projectile.remove();
        const burst = make('div', `battle-impact impact-${reward.id}`, impactIcons[reward.id] || '💥');
        burst.style.left = `${tx}px`; burst.style.top = `${ty}px`; layer.append(burst);
        let damage;
        setTimeout(() => {
          damage = make('div', `battle-damage${isCrit ? ' is-crit' : ''}`, `−${fmt(hit.damage)} HP${isCrit ? ' · CRIT!' : ''}`);
          damage.style.left = `${tx}px`; damage.style.top = `${ty - 22}px`; layer.append(damage);
          setTimeout(() => damage.remove(), 1750);
        }, 650);
        card.classList.remove('ship-hit'); void card.offsetWidth; card.classList.add('ship-hit');
        if (hit.sunk) card.classList.add('ship-sunk');
        impactsRemaining -= 1;
        if (impactsRemaining <= 0) paintShips();
        setTimeout(() => { burst.remove(); card.classList.remove('ship-hit'); }, 1850);
      }, 880 + i * 90);
    });
    nextAfterDelay(1750);
  }
  function floatStageText(teamId, text, className) {
    const layer = $('demoFxLayer'); const stage = document.querySelector('.battle-stage'); const card = document.querySelector(`.ship-card[data-team="${teamId}"]`);
    if (!layer || !stage || !card) return;
    const rect = card.getBoundingClientRect(); const stageRect = stage.getBoundingClientRect();
    const el = make('div', className, text); el.style.left = `${rect.left + rect.width / 2 - stageRect.left}px`; el.style.top = `${rect.top + rect.height / 2 - stageRect.top}px`;
    layer.append(el); setTimeout(() => el.remove(), 1700);
  }
  function nextAfterDelay(delay = 2300) {
    clearTimeout(nextTimer);
    nextTimer = setTimeout(() => { index++; paintStats(); renderQuestion(); }, delay);
  }
  function finish() {
    finished = true; clearInterval(timer); hide('demoQuestionCard'); show('demoFinished');
    $('demoBattleStatus').textContent = 'ĐÃ HOÀN THÀNH PHẦN THI';
    $('demoFinalText').textContent = `Bạn trả lời đúng ${correct}/20 câu và gây tổng cộng ${fmt(totalDamage)} sát thương lên các hạm đội đối thủ.`;
    log('Hoàn tất 20 câu hỏi. Nhấn Chơi lại để bắt đầu ván demo mới.');
  }
  function show(id) { $(id).classList.remove('hidden'); }
  function hide(id) { $(id).classList.add('hidden'); }
  $('demoStart').addEventListener('click', start);
  $('demoReset').addEventListener('click', () => {
    resetState(); paintShips(); paintStats(); hide('demoQuestionCard'); hide('demoFinished'); show('demoReady');
    $('demoBattleStatus').textContent = 'CHƯA BẮT ĐẦU'; log('Đã đặt lại mô phỏng.');
  });
  $('demoOwnTeam').addEventListener('change', () => { ownTeam = $('demoOwnTeam').value; paintStats(); });
  paintShips(); paintStats();
})();
