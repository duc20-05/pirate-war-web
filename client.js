// HANDOFF MARKER: PIRATE_WAR_HANDOFF_V3 — see ../NEXT_AI_HANDOFF.md.
/*
 * PIRATE WAR v0.3.2
 * AI HANDOFF CHECKPOINT: read ../NEXT_AI_HANDOFF.md before changing game rules.
 * Front-end is a vanilla JS client; authoritative match state is managed by server.js.
 */
(() => {
  const socket = io({ transports: ['websocket', 'polling'] });
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const teamMeta = {
    red: { name: 'HẢI TẶC ĐỎ', color: '#f16c68', ship: 'ship-red.png' },
    gold: { name: 'HẢI TẶC VÀNG', color: '#f2c65c', ship: 'ship-yellow.png' },
    pink: { name: 'HẢI TẶC HỒNG', color: '#f28fbe', ship: 'ship-pink.png' }
  };
  const answerLetters = ['A', 'B', 'C', 'D'];
  let currentMode = 'host';
  let roomCode = '';
  let joinUrl = '';
  let playerId = '';
  let playerName = '';
  let playerTeam = '';
  let selectedTeam = '';
  let selectedAnswer = null;
  let activeQuestion = null;
  let timerInterval = null;
  let lastRoomState = null;
  let lastHostState = null;
  let lastHp = {};
  let simRoomCode = '';
  let resultLocked = false;
  const pendingCombatHits = new Map();
  const cardHitAt = {};
  let simLastState = null;

  function show(id) { $(id)?.classList.remove('hidden'); }
  function hide(id) { $(id)?.classList.add('hidden'); }
  function toast(message, kind = '') {
    const el = $('toast'); if (!el) return;
    el.textContent = message; el.className = `toast ${kind}`.trim();
    setTimeout(() => el.classList.add('hidden'), 3000);
  }
  function errorBox(id, message) {
    const el = $(id); if (!el) return;
    el.textContent = message; el.classList.remove('hidden');
  }
  function clearError(id) { $(id)?.classList.add('hidden'); }
  function fmt(num) { return Math.round(Number(num) || 0).toLocaleString('vi-VN'); }
  function setTopStatus(text) { $('topStatus').textContent = text; }
  function make(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  // ---------------- HOST SCREEN ----------------
  function bootHost() {
    currentMode = 'host';
    if (window.PirateArena && $('arenaCanvas') && !window.__arenaOn) { window.__arenaOn = true; PirateArena.init($('arenaCanvas')); }
    show('hostView'); hide('joinView'); hide('playerView');
    setTopStatus('MÁY CHỦ ĐANG KHỞI TẠO');
    socket.emit('host:create', { timeLimit: Number($('timeLimit').value) || 20, key: params.get('key') || '' }, response => {
      if (!response?.ok) { toast(response?.error || 'Không thể tạo phòng máy chủ.', 'error'); setTopStatus('KHÔNG VÀO ĐƯỢC MÁY CHỦ'); return; }
      roomCode = response.code; joinUrl = response.joinUrl;
      $('roomCodeHero').textContent = roomCode;
      $('roomCode').textContent = roomCode;
      $('joinUrlText').textContent = joinUrl;
      $('roomStateLabel').textContent = 'PHÒNG ĐANG MỞ';
      $('battleStatus').textContent = 'ĐANG CHỜ THUYỀN VIÊN';
      setTopStatus('MÁY CHỦ · PHÒNG ' + roomCode);
      loadQr(joinUrl);
      const pl = $('printQrLink'); if (pl) { pl.href = '/print-qr' + (params.get('key') ? '?key=' + encodeURIComponent(params.get('key')) : ''); if (response.tickets) pl.textContent = 'In 33 mã QR (dùng 1 lần) ↗'; }
      const hint = document.querySelector('.join-hint'); if (hint && response.tickets) hint.lastChild.textContent = '. Chế độ vé: mỗi người quét mã QR riêng đã phát (11 mã mỗi đội, mỗi mã chỉ vào 1 lần).';
      renderHostState(response.state);
    });
    $('copyUrlBtn').addEventListener('click', () => {
      if (!joinUrl) return;
      navigator.clipboard?.writeText(joinUrl).then(() => toast('Đã sao chép liên kết tham gia.', 'success')).catch(() => toast(joinUrl));
    });
    $('resetRoomBtn')?.addEventListener('click', () => {
      if (!confirm('Làm mới phòng: xóa toàn bộ người chơi và mở lại tất cả mã QR. Tiếp tục?')) return;
      socket.emit('host:resetRoom', { code: roomCode }, response => { if (response?.ok) location.reload(); else toast(response?.error || 'Không làm mới được phòng.', 'error'); });
    });
    $('startMatchBtn').addEventListener('click', () => {
      socket.emit('host:start', { code: roomCode }, response => {
        if (!response?.ok) return toast(response?.error || 'Không thể bắt đầu trận đấu.', 'error');
        toast('Trận đấu đã bắt đầu!', 'success');
      });
    });
    $('endMatchBtn').addEventListener('click', () => {
      if (!confirm('Kết thúc trận đấu hiện tại?')) return;
      socket.emit('host:end', { code: roomCode }, response => {
        if (!response?.ok) toast(response?.error || 'Không thể kết thúc trận.', 'error');
        else toast('Đã kết thúc trận đấu.', 'success');
      });
    });
    $('createSimulationBtn').addEventListener('click', () => {
      $('createSimulationBtn').disabled = true;
      socket.emit('host:createSimulation', {
        count: Number($('simCount').value), accuracy: Number($('simAccuracy').value),
        speed: $('simSpeed').value, timeLimit: Number($('timeLimit').value) || 20
      }, response => {
        $('createSimulationBtn').disabled = false;
        if (!response?.ok) return toast(response?.error || 'Không tạo được phòng giả lập.', 'error');
        simRoomCode = response.code;
        show('simulationSummary');
        updateSimulationState(response.state);
        toast('Đã tạo phòng bot riêng, không ảnh hưởng trận thật.', 'success');
      });
    });
    $('stopSimulationBtn').addEventListener('click', () => {
      if (!simRoomCode) return;
      socket.emit('host:stopSimulation', { code: simRoomCode }, response => {
        if (!response?.ok) toast(response?.error || 'Không dừng được phòng giả lập.', 'error');
        else toast('Đã dừng phòng giả lập riêng.', 'success');
      });
    });
    $('timeLimit').addEventListener('change', () => {
      socket.emit('host:setTimeLimit', { code: roomCode, timeLimit: Number($('timeLimit').value) }, response => {
        if (response?.ok) toast(`Đã đặt ${response.timeLimit} giây mỗi câu.`);
      });
    });
  }

  async function loadQr(url) {
    try {
      const res = await fetch('/api/qr?data=' + encodeURIComponent(url));
      const data = await res.json();
      if (!data.dataUrl) throw new Error('QR missing');
      $('roomQR').src = data.dataUrl;
      show('roomQR'); hide('qrLoading');
    } catch (_error) {
      $('qrLoading').textContent = 'QR CHƯA SẴN SÀNG';
    }
  }

  function renderHostState(state) {
    if (!state) return;
    lastHostState = state;
    const total = state.players.length;
    $('totalPlayers').textContent = `${total}/33`;
    $('startMatchBtn').disabled = total === 0 || state.status !== 'waiting';
    $('endMatchBtn').disabled = state.status !== 'active';
    const rb = $('resetRoomBtn'); if (rb) rb.disabled = state.status === 'active';
    $('timeLimit').disabled = state.status !== 'waiting';
    $('battleStatus').textContent = state.status === 'waiting' ? 'ĐANG CHỜ THUYỀN VIÊN' : state.status === 'active' ? 'GIAO TRANH ĐANG DIỄN RA' : 'TRẬN ĐẤU ĐÃ KẾT THÚC';
    $('roomStateLabel').textContent = state.status === 'waiting' ? 'PHÒNG ĐANG MỞ' : state.status === 'active' ? 'ĐANG CHIẾN ĐẤU' : 'ĐÃ KẾT THÚC';
    $('controlNote').textContent = state.status === 'waiting' ? (total ? `${total} thuyền viên đã lên tàu. Có thể bắt đầu khi bạn sẵn sàng.` : 'Đang chờ người chơi quét QR và chọn hạm đội.') : state.status === 'active' ? 'Trận đấu đang diễn ra. Theo dõi HP và nhật ký chiến trường bên dưới.' : 'Trận đấu đã kết thúc. Hãy lưu kết quả trước khi tạo phòng mới.';
    for (const team of state.teams) {
      if (!(pendingCombatHits.get(team.id) > 0)) updateShipHealth(team, false);
      $(`members-${team.id}`).textContent = `${team.members}/11`;
      $(`capacity-${team.id}`).textContent = `${team.members}/11`;
      $(`rosterCount-${team.id}`).textContent = `${team.members}/11`;
      $(`damage-${team.id}`).textContent = fmt(team.totalDamage);
      if (!(pendingCombatHits.get(team.id) > 0)) lastHp[team.id] = team.hp;
      const roster = $(`roster-${team.id}`); roster.replaceChildren();
      const members = state.players.filter(p => p.teamId === team.id);
      if (!members.length) { roster.classList.add('empty-list'); roster.textContent = 'Chưa có thuyền viên'; }
      else {
        roster.classList.remove('empty-list');
        members.forEach(p => {
          const chip = make('span', `player-chip${p.online ? '' : ' offline'}`);
          chip.append(make('i', 'online-dot'), make('span', '', p.name), make('small', 'player-chip-progress', `${p.answered}/20`));
          if (p.done) chip.append(make('small', '', '✓'));
          roster.append(chip);
        });
      }
    }
    const feed = $('hostFeed'); feed.replaceChildren();
    if (!state.feed?.length) feed.append(make('div', 'feed-empty', 'Chưa có hoạt động. Nhật ký sẽ cập nhật khi thuyền viên tham gia và chiến đấu.'));
    else state.feed.slice(0, 10).forEach(item => {
      const node = make('div', `feed-item ${item.type || ''}`, item.text);
      feed.append(node);
    });
  }

  function updateShipHealth(team, animateHit = false) {
    const pct = Math.max(0, team.hp / team.maxHp * 100);
    $(`hp-${team.id}`).style.width = pct + '%';
    $(`hp-label-${team.id}`).textContent = `${fmt(team.hp)} / ${fmt(team.maxHp)}`;
    const hn = $(`hpnum-${team.id}`); if (hn) hn.textContent = team.hp <= 0 ? 'ĐÃ CHÌM' : `${fmt(team.hp)} / ${fmt(team.maxHp)}`;
    const card = document.querySelector(`.ship-card[data-team="${team.id}"]`);
    if (team.hp <= 0) card?.classList.add('ship-sunk');
    else card?.classList.remove('ship-sunk');
    if (animateHit) {
      card?.classList.remove('ship-hit'); void card?.offsetWidth; card?.classList.add('ship-hit');
      setTimeout(() => card?.classList.remove('ship-hit'), 850);
    }
    lastHp[team.id] = team.hp;
    window.PirateArena?.setHp(team.id, team.hp, team.maxHp);
  }

  function animateBattleAttack(event) {
    const isSim = event && simRoomCode && event.roomCode === simRoomCode && lastHostState?.status !== 'active';
    if (!event || (event.roomCode !== roomCode && !isSim) || !window.PirateArena) return;
    (event.targets || []).forEach(target => pendingCombatHits.set(target.teamId, (pendingCombatHits.get(target.teamId) || 0) + 1));
    PirateArena.fire(event, target => {
      const targetCard = document.querySelector(`.ship-card[data-team="${target.teamId}"]`);
      const nowT = performance.now();
      if (!cardHitAt[target.teamId] || nowT - cardHitAt[target.teamId] > 350) {
        cardHitAt[target.teamId] = nowT;
        targetCard?.classList.remove('ship-hit'); void targetCard?.offsetWidth; targetCard?.classList.add('ship-hit');
        setTimeout(() => targetCard?.classList.remove('ship-hit'), 800);
      }
      if (target.sunk) targetCard?.classList.add('ship-sunk');
      const remaining = Math.max(0, (pendingCombatHits.get(target.teamId) || 1) - 1);
      if (remaining) pendingCombatHits.set(target.teamId, remaining);
      else {
        pendingCombatHits.delete(target.teamId);
        const latest = (isSim ? simLastState : lastHostState)?.teams?.find(team => team.id === target.teamId);
        if (latest) updateShipHealth(latest, false);
      }
    });
  }

  socket.on('battle:attack', animateBattleAttack);
  socket.on('battle:heal', event => {
    if (currentMode !== 'host' || !event || !roomCode) return;
    if (event.roomCode && event.roomCode !== roomCode && !(event.roomCode === simRoomCode && lastHostState?.status !== 'active')) return;
    window.PirateArena?.heal(event.teamId, event.amount);
  });

  let victoryKey = null, hostRenderT = null;
  const hostPending = {};
  function maybeShowVictory(state) {
    if (!window.PirateVictory || !state || state.status !== 'complete') return;
    const key = `${state.code}:${state.winner}`; if (victoryKey === key) return; victoryKey = key;
    const started = Date.now();
    const tick = () => {
      if (victoryKey !== key) return;
      const idle = !window.PirateArena || PirateArena.busy() === 0, waited = Date.now() - started;
      if ((idle && waited > 1500) || waited > 7000) {
        PirateVictory.show(state, document.querySelector('.arena-wrap'), {});
        window.PirateArena?.celebrate(state.winner);
      } else setTimeout(tick, 350);
    };
    tick();
  }
  function resetVictory() {
    if (!victoryKey) return; victoryKey = null;
    window.PirateVictory?.hide(true); window.PirateArena?.stopCelebrate();
  }
  function handleHostState(state) {
    if (!state) return;
    if (state.isSimulation && state.code === simRoomCode) {
      updateSimulationState(state); simLastState = state;
      // Chế độ xem thử: khi trận thật chưa chạy, đấu trường hiển thị diễn biến của phòng bot.
      const realActive = lastHostState?.status === 'active';
      const src = state.status === 'active' ? state : lastHostState;
      if (!realActive && src) src.teams.forEach(team => { if (!(pendingCombatHits.get(team.id) > 0)) updateShipHealth(team, false); });
      if (state.status === 'complete') maybeShowVictory(state); else resetVictory();
    } else if (state.code === roomCode) {
      renderHostState(state);
      if (state.status === 'complete') maybeShowVictory(state); else resetVictory();
    }
  }
  // Gộp cập nhật dồn dập: tối đa ~6 lần vẽ lại danh sách mỗi giây.
  socket.on('host:state', state => {
    if (currentMode !== 'host' || !state) return;
    hostPending[state.code] = state;
    if (hostRenderT) return;
    hostRenderT = setTimeout(() => { hostRenderT = null; Object.keys(hostPending).forEach(k => { const st = hostPending[k]; delete hostPending[k]; handleHostState(st); }); }, 160);
  });

  function updateSimulationState(state) {
    if (!state) return;
    show('simulationSummary');
    $('simRoomCode').textContent = state.code;
    $('simStatusBadge').textContent = state.status === 'active' ? 'ĐANG CHẠY' : 'ĐÃ DỪNG';
    $('simStatusBadge').classList.toggle('stopped', state.status !== 'active');
    const totalAnswered = state.players.reduce((sum, p) => sum + p.answered, 0);
    const totalPossible = state.players.length * 20;
    $('simAnsweredCount').textContent = `${totalAnswered.toLocaleString('vi-VN')} / ${totalPossible.toLocaleString('vi-VN')}`;
    $('simProgressText').textContent = `${state.players.filter(p => p.done).length}/${state.players.length} bot đã hoàn thành · Phòng thử nghiệm tách biệt`;
    state.teams.forEach(team => {
      $('simHp-' + team.id).textContent = `${fmt(team.hp)} HP`;
      $('simBar-' + team.id).style.width = `${Math.max(0, team.hp / team.maxHp * 100)}%`;
    });
    $('createSimulationBtn').disabled = state.status === 'active';
    $('stopSimulationBtn').disabled = state.status !== 'active';
  }

  // ---------------- PLAYER JOIN SCREEN ----------------
  function bootJoin(code) {
    currentMode = 'join'; roomCode = String(code || '').toUpperCase();
    hide('hostView'); show('joinView'); hide('playerView');
    $('joinRoomCode').textContent = roomCode || '-----';
    setTopStatus('ĐĂNG KÝ THUYỀN VIÊN');
    const ticketParam = params.get('t') || '', idKeyPeek = `piratewar:${roomCode}:player`;
    socket.emit('room:peek', { code: roomCode, team: params.get('team') || '', t: ticketParam }, response => {
      if (!response?.ok) { errorBox('joinError', response?.error || 'Không thể tìm phòng.'); return; }
      updateJoinCapacities(response.teams, response.status);
      if (response.ticketsOn) {
        const tk = response.ticket;
        if (!tk || !tk.ok) { errorBox('joinError', 'Mã QR không hợp lệ. Hãy quét đúng mã QR được phát cho bạn.'); $('joinSubmitBtn').disabled = true; $('playerName').disabled = true; return; }
        const saved = localStorage.getItem(idKeyPeek);
        if (tk.used) {
          if (saved) { bootPlayer(roomCode, saved, false); return; }
          errorBox('joinError', 'Mã QR này đã được sử dụng. Mỗi mã chỉ vào được một lần — hãy báo người tổ chức.'); $('joinSubmitBtn').disabled = true; $('playerName').disabled = true; return;
        }
      }
      if (response.status !== 'waiting') errorBox('joinError', 'Trận đấu đã bắt đầu và không nhận thêm thành viên.');
      const lockTeam = params.get('team');
      if (['red', 'gold', 'pink'].includes(lockTeam)) {
        document.querySelectorAll('.join-team-choice').forEach(b => { if (b.dataset.team !== lockTeam) b.classList.add('hidden'); });
        const mine = document.querySelector(`.join-team-choice[data-team="${lockTeam}"]`);
        if (mine && !mine.disabled) mine.click();
        else if (response.status === 'waiting') errorBox('joinError', 'Đội này đã đủ 11 thành viên. Hãy báo giáo viên để được xếp đội khác.');
      }
    });
    document.querySelectorAll('.join-team-choice').forEach(button => {
      button.addEventListener('click', () => {
        if (button.disabled) return;
        document.querySelectorAll('.join-team-choice').forEach(b => b.classList.remove('selected'));
        button.classList.add('selected'); selectedTeam = button.dataset.team;
        $('joinSubmitBtn').disabled = !$('playerName').value.trim();
        clearError('joinError');
      });
    });
    $('playerName').addEventListener('input', () => { $('joinSubmitBtn').disabled = !selectedTeam || !$('playerName').value.trim(); });
    $('joinSubmitBtn').addEventListener('click', () => {
      const name = $('playerName').value.trim();
      if (!name || !selectedTeam) return;
      const idKey = `piratewar:${roomCode}:player`;
      const existingId = localStorage.getItem(idKey) || '';
      socket.emit('player:join', { code: roomCode, name, teamId: selectedTeam, playerId: existingId, ticket: params.get('t') || '' }, response => {
        if (!response?.ok) { errorBox('joinError', response?.error || 'Không thể tham gia đội.'); return; }
        localStorage.setItem(idKey, response.playerId);
        playerId = response.playerId; playerName = name; playerTeam = selectedTeam;
        history.replaceState({}, '', `/?play=${roomCode}&pid=${encodeURIComponent(playerId)}`);
        bootPlayer(roomCode, playerId, true);
      });
    });
  }

  function updateJoinCapacities(teams, roomStatus = 'waiting') {
    teams.forEach(team => {
      const maxMembers = team.maxMembers || 11;
      $(`joinCount-${team.id}`).textContent = `${team.members}/${maxMembers} THÀNH VIÊN`;
      const button = document.querySelector(`.join-team-choice[data-team="${team.id}"]`);
      if (button) button.disabled = team.members >= maxMembers || roomStatus !== 'waiting';
    });
  }

  // ---------------- PLAYER GAME SCREEN ----------------
  function bootPlayer(code, id, alreadyJoined = false) {
    currentMode = 'player'; roomCode = code; playerId = id;
    hide('hostView'); hide('joinView'); show('playerView');
    hide('waitingCard'); hide('questionCard'); hide('completeCard');
    setTopStatus('THUYỀN VIÊN · ' + code);
    if (!alreadyJoined) {
      socket.emit('player:resume', { code, playerId: id }, response => {
        if (!response?.ok) { toast(response?.error || 'Không thể khôi phục phiên chơi.', 'error'); return; }
        playerName = response.name; playerTeam = response.teamId;
        updatePlayerTeam(response.teamId);
      });
    } else updatePlayerTeam(playerTeam);
  }

  function updatePlayerTeam(teamId, showWaitingCard = true) {
    playerTeam = teamId;
    $('playerTeamName').textContent = teamMeta[teamId]?.name || 'THUYỀN VIÊN';
    $('waitingTeamName').textContent = teamMeta[teamId]?.name || 'HẢI TẶC';
    if (showWaitingCard) { show('waitingCard'); hide('questionCard'); hide('completeCard'); }
  }

  socket.on('player:lobby', data => {
    if (currentMode !== 'player') return;
    if (data.teamId) updatePlayerTeam(data.teamId, data.status === 'waiting');
    if (data.status === 'waiting') { show('waitingCard'); hide('questionCard'); hide('completeCard'); }
  });
  socket.on('match:started', () => { toast('Trận đấu bắt đầu! Hãy sẵn sàng.', 'success'); });
  socket.on('player:question', question => {
    if (currentMode !== 'player') return;
    activeQuestion = question; selectedAnswer = null; resultLocked = false;
    hide('waitingCard'); hide('completeCard'); show('questionCard');
    hide('answerResult');
    $('questionLevel').textContent = `MỨC ${question.level.toUpperCase()}`;
    $('questionNumber').textContent = `CÂU ${String(question.orderIndex + 1).padStart(2, '0')} / 20`;
    $('playerProgressText').textContent = `CÂU ${String(question.orderIndex + 1).padStart(2, '0')} / 20`;
    $('playerProgressBar').style.width = `${question.orderIndex / 20 * 100}%`;
    $('questionText').textContent = question.text;
    renderRewardPreview(question.reward);
    const answerGrid = $('answerGrid'); answerGrid.replaceChildren();
    question.options.forEach((option, index) => {
      const button = make('button', 'answer-choice'); button.type = 'button';
      button.append(make('b', '', answerLetters[index]), make('span', '', option));
      button.addEventListener('click', () => {
        if (resultLocked) return;
        selectedAnswer = index;
        [...answerGrid.children].forEach((item, i) => {
          item.classList.toggle('selected', i === index);
          item.disabled = true;
        });
        sendAnswer();
      });
      answerGrid.append(button);
    });
    startQuestionClock(question);
  });

  function renderRewardPreview(reward) {
    const panel = $('rewardPreview');
    panel.classList.toggle('is-heal', Boolean(reward?.heal));
    $('rewardPreviewIcon').textContent = reward?.icon || '🎁';
    $('rewardPreviewName').textContent = reward?.name || 'Phần thưởng';
    $('rewardPreviewMeta').textContent = reward?.heal
      ? `Hồi ${fmt(reward.heal)} HP cho tàu đội bạn`
      : `${fmt(reward?.damage || 0)} sát thương lên MỖI tàu đối thủ`;
  }

  function startQuestionClock(question) {
    clearInterval(timerInterval);
    const clockOffset = question.serverNow ? Date.now() - question.serverNow : 0;
    const update = () => {
      const elapsed = Math.max(0, ((Date.now() - clockOffset) - question.startedAt) / 1000);
      const remain = Math.max(0, question.timeLimit - elapsed);
      const crit = elapsed >= question.timeLimit ? 0 : Math.max(0, 100 - Math.floor(elapsed) * 5);
      $('questionTimer').textContent = remain > 0 ? `${remain.toFixed(1)}s` : 'HẾT GIỜ';
      $('questionTimer').classList.toggle('expired', remain <= 0);
      $('critPercent').textContent = `${crit}%`;
      $('critBar').style.width = `${crit}%`;
      $('critPercent').style.color = crit > 60 ? '#f0c45c' : crit > 25 ? '#f2a16a' : '#ef7974';
      if (remain <= 0) clearInterval(timerInterval);
    };
    update(); timerInterval = setInterval(update, 100);
  }

  function sendAnswer() {
    if (!activeQuestion || selectedAnswer === null || resultLocked) return;
    resultLocked = true; clearInterval(timerInterval);
    socket.emit('player:answer', { code: roomCode, playerId, questionIndex: activeQuestion.orderIndex, choice: selectedAnswer }, response => {
      if (!response?.ok) {
        resultLocked = false;
        [...$('answerGrid').children].forEach(button => { button.disabled = false; button.classList.remove('selected'); });
        toast(response?.error || 'Không gửi được đáp án. Hãy chọn lại.', 'error');
        if (activeQuestion) startQuestionClock(activeQuestion);
      }
    });
  }

  socket.on('player:result', result => {
    if (currentMode !== 'player') return;
    clearInterval(timerInterval); resultLocked = true;
    const box = $('answerResult'); box.replaceChildren(); box.className = `answer-result ${result.outcome}`; show('answerResult');
    if (result.outcome === 'correct') {
      box.append(make('div', 'reward-line', '✓ CHÍNH XÁC!'));
      if (result.reward?.heal) {
        box.append(make('div', '', `${result.reward.icon} ${result.reward.name}: +${fmt(result.reward.applied)} HP cho hạm đội của bạn.`));
      } else if (result.reward) {
        const critical = result.isCrit ? 'CHÍ MẠNG! SÁT THƯƠNG ×1,5' : `Crit lúc trả lời: ${result.critChance}%`;
        box.append(make('div', 'reward-line', `${result.reward.icon} NHẬN ĐƯỢC: ${result.reward.name.toUpperCase()}`));
        box.append(make('div', '', `${critical}. Tàu của bạn khai hỏa đồng thời vào cả hai tàu đối thủ.`));
        const targets = result.attack?.targets || [];
        targets.forEach(target => box.append(make('div', '', `${target.teamName}: −${fmt(target.damage)} HP · còn ${fmt(target.hpAfter)} HP${target.sunk ? ' · ĐÃ CHÌM' : ''}`)));
        if (!targets.length) box.append(make('div', '', 'Không còn tàu đối thủ hợp lệ để tấn công.'));
        if (result.attack?.totalDamage) box.append(make('small', '', `Tổng sát thương gây ra: ${fmt(result.attack.totalDamage)} HP.`));
      }
    } else {
      box.append(make('div', 'reward-line', '✕ CHƯA CHÍNH XÁC'));
      box.append(make('div', '', `Đáp án đúng là ${answerLetters[result.correctAnswer]}. Bạn không nhận buff ở lượt này.`));
    }
  });

  socket.on('player:complete', stats => {
    if (currentMode !== 'player') return;
    clearInterval(timerInterval); hide('questionCard'); hide('waitingCard'); show('completeCard');
    $('playerProgressText').textContent = '20 / 20 HOÀN THÀNH'; $('playerProgressBar').style.width = '100%';
    $('completeStats').textContent = `${stats.correct} / ${stats.answered} CÂU ĐÚNG`;
  });
  socket.on('room:state', state => {
    lastRoomState = state;
    if (currentMode === 'player') updatePlayerShipStatus(state);
    if (currentMode === 'join' && state.teams) updateJoinCapacities(state.teams, state.status);
  });

  function updatePlayerShipStatus(state) {
    if (!state?.teams) return;
    const own = state.teams.find(t => t.id === playerTeam);
    if (own) $('ownHpText').textContent = `${fmt(own.hp)} / ${fmt(own.maxHp)}`;
    const enemyRow = $('enemyMiniRow'); enemyRow.replaceChildren();
    state.teams.filter(t => t.id !== playerTeam).forEach(team => {
      const item = make('div', 'enemy-mini'); item.append(make('span', '', team.name.replace('HẢI TẶC ', ''))); item.append(make('b', '', `${fmt(team.hp)} HP`)); enemyRow.append(item);
    });
  }

  socket.on('room:closed', () => {
    if (currentMode !== 'player' && currentMode !== 'join') return;
    localStorage.removeItem(`piratewar:${roomCode}:player`);
    toast('Phòng đã được làm mới. Hãy quét lại mã QR của bạn.', 'error'); setTopStatus('PHÒNG ĐÃ ĐÓNG');
  });
  socket.on('match:complete', result => {
    if (currentMode === 'player') toast(result?.winner && result.winner === playerTeam ? '🏆 Đội của bạn đã chiến thắng! Xem kết quả trên màn hình lớn.' : 'Trận đấu đã kết thúc. Hãy xem kết quả trên màn hình lớn.', 'success');
    if (currentMode === 'host') toast('Trận đấu đã kết thúc!', 'success');
  });
  socket.on('connect_error', () => toast('Mất kết nối máy chủ. Đang thử kết nối lại...', 'error'));

  // ---------------- INITIAL ROUTING ----------------
  const joinCode = params.get('join');
  const playCode = params.get('play');
  const pid = params.get('pid');
  if (joinCode) bootJoin(joinCode);
  else if (playCode && pid) bootPlayer(playCode, pid, false);
  else bootHost();
})();
