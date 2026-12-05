// HANDOFF MARKER: PIRATE_WAR_HANDOFF_V3 — read NEXT_AI_HANDOFF.md before extending.
const express = require('express');
const http = require('http');
const os = require('os');
const crypto = require('crypto');
const QRCode = require('qrcode');
const { Server } = require('socket.io');
const { QUESTIONS } = require('./questions');
const { shuffle, makeSharedRewardDeck } = require('./game-data');
const { getCritChance, applyAreaAttack } = require('./combat');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_URL = String(process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');
const FIXED_CODE = String(process.env.ROOM_CODE || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
const HOST_KEY = String(process.env.HOST_KEY || '').trim();
const TICKETS_ON = Boolean(FIXED_CODE) && String(process.env.TICKETS || '').toLowerCase() !== 'off';
const TICKET_SECRET = String(process.env.TICKET_SECRET || HOST_KEY || FIXED_CODE);
function ticketToken(team, n) { return crypto.createHmac('sha256', TICKET_SECRET).update(`${FIXED_CODE}|${team}|${n}`).digest('base64url').slice(0, 10); }
function verifyTicket(team, token) {
  const t = String(token || '');
  if (!/^[A-Za-z0-9_-]{10}$/.test(t)) return 0;
  for (let n = 1; n <= 11; n++) if (crypto.timingSafeEqual(Buffer.from(ticketToken(team, n)), Buffer.from(t))) return n;
  return 0;
}
const app = express();
const server = http.createServer(app);
app.set('trust proxy', 1);
const io = new Server(server, { cors: { origin: true }, maxHttpBufferSize: 1e6 });
app.use(express.static('public'));
app.get('/api/health', (_req, res) => res.json({ ok: true, name: 'PIRATE WAR', version: '0.3.7', publicUrlConfigured: Boolean(PUBLIC_URL), fixedRoom: FIXED_CODE || null, hostKeyRequired: Boolean(HOST_KEY), tickets: TICKETS_ON }));
app.get('/api/qr', async (req, res) => {
  try {
    const data = String(req.query.data || '');
    if (!data || data.length > 1000) return res.status(400).json({ error: 'Thiếu hoặc sai dữ liệu QR.' });
    const dataUrl = await QRCode.toDataURL(data, { width: 280, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#10253a', light: '#ffffff' } });
    res.json({ dataUrl });
  } catch (error) { res.status(500).json({ error: 'Không tạo được mã QR.' }); }
});

app.get('/print-qr', async (req, res) => {
  const msg = (t, b) => res.status(400).send(`<meta charset="utf-8"><body style="font-family:sans-serif;padding:30px;max-width:640px"><h2>${t}</h2><p>${b}</p>`);
  try {
    if (!FIXED_CODE) return msg('Chưa đặt ROOM_CODE', 'Hãy đặt biến môi trường <b>ROOM_CODE</b> (ví dụ <code>HAITAC</code>) và <b>PUBLIC_URL</b> rồi khởi động lại server để in mã QR cố định.');
    if (TICKETS_ON && !HOST_KEY) return msg('Cần đặt HOST_KEY', 'Chế độ mã QR dùng 1 lần cần biến môi trường <b>HOST_KEY</b> (mật khẩu máy chủ) để trang in vé không bị người khác mở. Đặt HOST_KEY rồi mở <code>/print-qr?key=MẬT_KHẨU</code>.');
    if (TICKETS_ON && String(req.query.key || '') !== HOST_KEY) return msg('Sai khóa máy chủ', 'Mở lại bằng <code>/print-qr?key=MẬT_KHẨU</code>.');
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol).split(',')[0].trim();
    const base = PUBLIC_URL || `${proto}://${req.headers['x-forwarded-host'] || req.headers.host}`;
    const teams = [
      { id: 'red', name: 'HẢI TẶC ĐỎ', ship: 'ship-red.png', color: '#d9463f' },
      { id: 'gold', name: 'HẢI TẶC VÀNG', ship: 'ship-yellow.png', color: '#c8920f' },
      { id: 'pink', name: 'HẢI TẶC HỒNG', ship: 'ship-pink.png', color: '#d4569b' }
    ];
    const css = `@page{size:A4;margin:8mm}*{box-sizing:border-box}body{margin:0;font-family:'Be Vietnam Pro',Arial,sans-serif;background:#eee}.bar{padding:14px 20px;background:#10253a;color:#fff;font-size:14px}.bar button{margin-left:12px;padding:8px 16px;font-weight:700;border:0;border-radius:8px;background:#f0c45c;cursor:pointer}@media print{body{background:#fff}.bar{display:none}}`;
    if (!TICKETS_ON) {
      const cards = [];
      for (const t of teams) {
        const url = `${base}/?join=${FIXED_CODE}&team=${t.id}`;
        const img = await QRCode.toDataURL(url, { width: 700, margin: 2, errorCorrectionLevel: 'Q' });
        cards.push(`<section class="card" style="--c:${t.color}"><h1>${t.name}</h1><img class="qr" src="${img}" alt=""><p class="cta">QUÉT MÃ ĐỂ VÀO ĐỘI</p><p class="url">${url}</p></section>`);
      }
      return res.type('html').send(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>In QR 3 đội</title><style>${css}.card{width:194mm;height:280mm;margin:10px auto;background:#fff;border:14px solid var(--c);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;page-break-after:always;text-align:center}.card h1{font-size:46px;margin:0;color:var(--c)}.qr{width:125mm;height:125mm}.cta{font-size:30px;font-weight:900;margin:0}.url{font-size:12px;color:#666;word-break:break-all;max-width:150mm}</style></head><body><div class="bar">QR theo đội (đặt TICKETS=on để dùng mã 1 lần cho từng người). <button onclick="window.print()">IN / LƯU PDF</button></div>${cards.join('')}</body></html>`);
    }
    // Chế độ vé: 33 mã, mỗi đội 11 mã, mỗi mã chỉ vào phòng được 1 lần.
    const pages = [];
    for (const t of teams) {
      const cells = [];
      for (let n = 1; n <= 11; n++) {
        const url = `${base}/?join=${FIXED_CODE}&team=${t.id}&t=${ticketToken(t.id, n)}`;
        const img = await QRCode.toDataURL(url, { width: 520, margin: 1, errorCorrectionLevel: 'M' });
        cells.push(`<div class="cell"><div class="hd">${t.name} · #${String(n).padStart(2, '0')}</div><img src="${img}" alt=""><div class="ft">Quét để vào đội · <b>chỉ dùng 1 lần</b></div></div>`);
      }
      cells.push(`<div class="cell info"><img class="ship" src="/assets/${t.ship}" alt=""><b>${t.name}</b><span>11 mã · mỗi mã 1 người</span><span>Cắt theo đường nét đứt</span></div>`);
      pages.push(`<section class="page" style="--c:${t.color}">${cells.join('')}</section>`);
    }
    res.type('html').send(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>In 33 mã QR — PIRATE WAR</title><style>${css}
.page{width:194mm;height:281mm;margin:10px auto;background:#fff;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(4,1fr);page-break-after:always}
.cell{border:1px dashed #888;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:3mm;text-align:center;gap:2mm}
.hd{background:var(--c);color:#fff;font-weight:900;font-size:12px;padding:3px 8px;border-radius:5px;width:100%}.cell img{width:46mm;height:46mm}.ft{font-size:11px;color:#333}
.info{background:#f6f6f6;font-size:12px;color:#444}.info .ship{width:auto;height:30mm}.info b{color:var(--c);font-size:15px}</style></head><body>
<div class="bar">33 mã QR (mỗi đội 11 mã, mỗi mã vào được 1 lần mỗi khi phòng được mở). In xong hãy cất kỹ — ai có mã thì vào được. <button onclick="window.print()">IN / LƯU PDF</button></div>${pages.join('')}</body></html>`);
  } catch (error) { res.status(500).send('Không tạo được trang in QR.'); }
});

const rooms = new Map();
const TEAM_META = [
  { id: 'red', name: 'HẢI TẶC ĐỎ', color: '#f16c68', ship: 'ship-red.png', shipName: 'Hải tặc Roger' },
  { id: 'gold', name: 'HẢI TẶC VÀNG', color: '#f2c65c', ship: 'ship-yellow.png', shipName: 'Thuyền vàng' },
  { id: 'pink', name: 'HẢI TẶC HỒNG', color: '#f28fbe', ship: 'ship-pink.png', shipName: 'Thuyền Big Mom' }
];

function lanAddress() {
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const net of list || []) {
      if (net && net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return 'localhost';
}
function roomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do { code = Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join(''); } while (rooms.has(code));
  return code;
}
function getHostBase(socket) {
  // Set PUBLIC_URL to the public HTTPS origin when deploying. This is what lets
  // players on unrelated Wi-Fi / 4G networks scan a QR that reaches the server.
  if (PUBLIC_URL) return PUBLIC_URL;
  const headers = (socket && socket.handshake && socket.handshake.headers) || {};
  const forwardedHost = String(headers['x-forwarded-host'] || '').split(',')[0].trim();
  let host = forwardedHost || headers.host || `localhost:${PORT}`;
  const proto = String(headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) host = `${lanAddress()}:${PORT}`;
  return `${proto}://${host}`;
}
function cleanName(value) {
  return String(value || '').replace(/[<>]/g, '').trim().slice(0, 22);
}
function makeRoom(socket, timeLimit, forcedCode) {
  const code = forcedCode || roomCode();
  const base = getHostBase(socket);
  const room = {
    code, hostSocketId: socket ? socket.id : null, base,
    status: 'waiting', isSimulation: false, simConfig: null, botTimers: new Set(), usedTickets: new Map(),
    timeLimit: Math.max(10, Math.min(60, Number(timeLimit) || 20)),
    createdAt: Date.now(), players: new Map(), rewardDeck: makeSharedRewardDeck(),
    teams: TEAM_META.map(t => ({ ...t, hp: 20000, maxHp: 20000, members: 0, totalDamage: 0, totalHealing: 0 })),
    feed: [], winner: null
  };
  rooms.set(code, room);
  return room;
}
function addFeed(room, text, type = 'info') {
  room.feed.unshift({ id: crypto.randomUUID(), text, type, at: Date.now() });
  room.feed = room.feed.slice(0, 16);
}
function publicQuestion(player) {
  const q = player.questionDeck[player.index];
  if (!q) return null;
  const reward = player.room.rewardDeck[q.id];
  return { id: q.id, orderIndex: player.index, total: 20, level: q.level, text: q.text, options: q.options, reward: { id: reward.id, name: reward.name, icon: reward.icon, damage: reward.damage || 0, heal: reward.heal || 0 }, startedAt: player.questionStartedAt, serverNow: Date.now(), timeLimit: player.room.timeLimit };
}
function hostState(room) {
  return {
    code: room.code, status: room.status, timeLimit: room.timeLimit, isSimulation: !!room.isSimulation, simConfig: room.simConfig,
    teams: room.teams.map(t => ({ id: t.id, name: t.name, color: t.color, ship: t.ship, shipName: t.shipName, hp: t.hp, maxHp: t.maxHp, members: [...room.players.values()].filter(p => p.teamId === t.id).length, totalDamage: t.totalDamage, totalHealing: t.totalHealing })),
    players: [...room.players.values()].map(p => ({ id: p.id, name: p.name, teamId: p.teamId, index: p.index, answered: p.answered, correct: p.correct, online: p.online, done: p.done, dealt: p.dealt })),
    feed: room.feed, winner: room.winner, endReason: room.endReason || null, questionCount: QUESTIONS.length
  };
}
function emitStateNow(room) {
  io.to(`host:${room.code}`).emit('host:state', hostState(room));
  io.to(room.code).emit('room:state', { status: room.status, teams: room.teams.map(t => ({ id: t.id, name: t.name, color: t.color, hp: t.hp, maxHp: t.maxHp, members: [...room.players.values()].filter(p => p.teamId === t.id).length, maxMembers: 11 })) });
}
function broadcastState(room) {
  // Gộp các lần cập nhật dồn dập (33 người trả lời cùng lúc) thành tối đa ~4 lần/giây.
  if (room.status !== 'active') { clearTimeout(room._bt); room._bt = null; return emitStateNow(room); }
  if (room._bt) return;
  room._bt = setTimeout(() => { room._bt = null; emitStateNow(room); }, 250);
}
function checkLastStanding(room) {
  if (room.status !== 'active' || room._endTimer) return;
  if (room.teams.filter(t => t.hp > 0).length > 1) return;
  // Chờ hoạt ảnh đạn cuối rơi xong rồi mới kết thúc.
  room._endTimer = setTimeout(() => {
    room._endTimer = null;
    if (room.status === 'active' && room.teams.filter(t => t.hp > 0).length <= 1) { finishRoom(room); broadcastState(room); }
  }, 3500);
}
function publishAreaAttack(room, attacker, reward, isCrit, hit) {
  const event = {
    id: crypto.randomUUID(), roomCode: room.code, at: Date.now(),
    attackerTeamId: attacker.teamId, attackerName: attacker.name,
    weaponId: reward.id, weaponName: reward.name, icon: reward.icon,
    isCrit, damagePerTarget: hit.damagePerTarget, targets: hit.targets
  };
  // Only the presentation/host screen consumes this event. Player phones receive
  // a compact result separately; this keeps all three ship animations in sync.
  io.to(`host:${room.code}`).emit('battle:attack', event);
  return event;
}

function emitPlayerQuestion(player) {
  if (!player.online || !player.socketId) return;
  if (player.index >= 20) {
    player.done = true;
    io.to(player.socketId).emit('player:complete', { answered: player.answered, correct: player.correct });
    return;
  }
  // The visible timer controls crit only. It does not expire the question.
  // A player may answer after it reaches zero; crit then remains 0%.
  if (!player.questionStartedAt) player.questionStartedAt = Date.now();
  player.locked = false;
  player.questionSerial = (player.questionSerial || 0) + 1;
  io.to(player.socketId).emit('player:question', publicQuestion(player));
}
function advancePlayer(code, playerId, expectedIndex) {
  const room = rooms.get(code);
  if (!room || room.status !== 'active') return;
  const player = room.players.get(playerId);
  if (!player || player.index !== expectedIndex || !player.locked || player.pending) return;
  player.index += 1;
  player.questionStartedAt = null;
  player.lastResult = null;
  if (player.index >= 20) {
    player.done = true;
    io.to(player.socketId).emit('player:complete', { answered: player.answered, correct: player.correct });
    addFeed(room, `${player.name} đã hoàn thành 20 câu hỏi.`, 'success');
    const allDone = [...room.players.values()].every(p => p.done);
    if (allDone) finishRoom(room);
    broadcastState(room);
    return;
  }
  emitPlayerQuestion(player);
  broadcastState(room);
}
function finishRoom(room) {
  if (room.status === 'complete') return;
  clearTimeout(room._endTimer); room._endTimer = null;
  room.status = 'complete';
  const rank = (a, b) => b.hp - a.hp || (b.totalDamage || 0) - (a.totalDamage || 0); // hòa máu: đội gây nhiều sát thương hơn thắng
  const living = room.teams.filter(t => t.hp > 0).sort(rank);
  room.endReason = living.length <= 1 ? 'last_standing' : 'highest_hp';
  room.winner = living.length ? living[0].id : room.teams.slice().sort(rank)[0].id;
  addFeed(room, `Trận đấu kết thúc! ${room.teams.find(t => t.id === room.winner)?.name || 'Một đội'} dẫn đầu.`, 'success');
  io.to(room.code).emit('match:complete', { winner: room.winner, teams: room.teams.map(t => ({ id: t.id, name: t.name, hp: t.hp })) });
}

function botDelay(room) {
  const ranges = { slow: [8, 12], normal: [4, 8], fast: [1, 4] };
  const [min, max] = ranges[room.simConfig?.speed] || ranges.normal;
  const safeMax = Math.min(max, Math.max(0.7, room.timeLimit - 0.25));
  const safeMin = Math.min(min, safeMax);
  return safeMin + Math.random() * Math.max(0.05, safeMax - safeMin);
}
function scheduleBotTimer(room, fn, delay) {
  const timer = setTimeout(() => { room.botTimers.delete(timer); fn(); }, delay);
  room.botTimers.add(timer);
}
function runBotQuestion(room, bot) {
  if (room.status !== 'active' || bot.done) return;
  if (bot.index >= 20) {
    bot.done = true;
    if ([...room.players.values()].every(p => p.done)) { finishRoom(room); broadcastState(room); }
    return;
  }
  const questionIndex = bot.index;
  const startedAt = Date.now();
  scheduleBotTimer(room, () => {
    if (room.status !== 'active' || bot.done || bot.index !== questionIndex) return;
    const elapsed = Math.max(0, (Date.now() - startedAt) / 1000);
    const correct = Math.random() < (room.simConfig.accuracy / 100);
    bot.answered += 1;
    if (correct) {
      bot.correct += 1;
      const reward = room.rewardDeck[bot.questionDeck[questionIndex].id];
      const critChance = getCritChance(elapsed, room.timeLimit);
      const isCrit = !reward.heal && Math.random() * 100 < critChance;
      const ownShip = room.teams.find(t => t.id === bot.teamId);
      if (reward.heal) {
        const healed = Math.min(reward.heal, ownShip.maxHp - ownShip.hp);
        ownShip.hp += healed; ownShip.totalHealing += healed;
      } else if (ownShip.hp > 0) {
        const hit = applyAreaAttack(room.teams, bot.teamId, reward, isCrit);
        bot.dealt += hit.totalDamage;
        if (hit.targets.length) {
          publishAreaAttack(room, bot, reward, isCrit, hit);
          checkLastStanding(room);
          addFeed(room, `${bot.name} dùng ${reward.name} tấn công cả hai tàu đối thủ, gây tổng ${hit.totalDamage.toLocaleString('vi-VN')} sát thương${isCrit ? ' chí mạng' : ''}.`, 'attack');
        }
      }
      if (Math.random() < 0.08) addFeed(room, `${bot.name} trả lời đúng và nhận ${reward.name}${isCrit ? ' chí mạng' : ''}.`, reward.heal ? 'heal' : 'weapon');
    } else if (Math.random() < 0.05) {
      addFeed(room, `${bot.name} trả lời sai ở lượt ${questionIndex + 1}.`, 'miss');
    }
    bot.index += 1;
    if (bot.index >= 20) {
      bot.done = true;
      if ([...room.players.values()].every(p => p.done)) finishRoom(room);
    } else {
      scheduleBotTimer(room, () => runBotQuestion(room, bot), 700 + Math.random() * 1200);
    }
    broadcastState(room);
  }, botDelay(room) * 1000);
}

function findPlayer(socket, code, playerId) {
  const room = rooms.get(String(code || '').toUpperCase());
  const player = room?.players.get(String(playerId || ''));
  if (!room || !player || player.socketId !== socket.id) return null;
  return { room, player };
}

io.on('connection', socket => {
  socket.on('host:create', ({ timeLimit, key } = {}, callback = () => {}) => {
    if (HOST_KEY && String(key || '') !== HOST_KEY) return callback({ ok: false, error: 'Sai khóa máy chủ. Hãy mở /?key=KHÓA_CỦA_BẠN.' });
    let room;
    if (FIXED_CODE) {
      // Phòng cố định: QR in sẵn luôn trỏ về cùng một mã phòng. Máy chủ chỉ "nhận lại" phòng.
      room = rooms.get(FIXED_CODE);
      if (!room || room.status === 'complete') { rooms.delete(FIXED_CODE); room = makeRoom(socket, timeLimit, FIXED_CODE); }
      room.hostSocketId = socket.id;
      if (!PUBLIC_URL) room.base = getHostBase(socket);
      if (room.status === 'waiting' && timeLimit) room.timeLimit = Math.max(10, Math.min(60, Number(timeLimit) || room.timeLimit));
    } else room = makeRoom(socket, timeLimit);
    socket.join(room.code);
    socket.join(`host:${room.code}`);
    callback({ ok: true, code: room.code, joinUrl: `${room.base}/?join=${room.code}`, state: hostState(room), base: room.base, tickets: TICKETS_ON });
  });

  socket.on('host:watch', ({ code } = {}, callback = () => {}) => {
    const room = rooms.get(String(code || '').toUpperCase());
    if (!room || room.hostSocketId !== socket.id) return callback({ ok: false, error: 'Không tìm thấy phòng máy chủ.' });
    socket.join(room.code); socket.join(`host:${room.code}`);
    callback({ ok: true, state: hostState(room), joinUrl: `${room.base}/?join=${room.code}` });
  });



  socket.on('host:createSimulation', ({ count = 33, accuracy = 70, speed = 'normal', timeLimit = 20 } = {}, callback = () => {}) => {
    const safeCount = Math.max(3, Math.min(100, Math.floor(Number(count) || 33)));
    const simCode = roomCode();
    const base = getHostBase(socket);
    const room = {
      code: simCode, hostSocketId: socket.id, base, status: 'active', isSimulation: true,
      simConfig: { count: safeCount, accuracy: Math.max(0, Math.min(100, Number(accuracy) || 0)), speed: ['slow','normal','fast'].includes(speed) ? speed : 'normal' },
      botTimers: new Set(), timeLimit: Math.max(10, Math.min(60, Number(timeLimit) || 20)),
      createdAt: Date.now(), players: new Map(), rewardDeck: makeSharedRewardDeck(), winner: null, feed: [],
      teams: TEAM_META.map(t => ({ ...t, hp: 20000, maxHp: 20000, members: 0, totalDamage: 0, totalHealing: 0 }))
    };
    rooms.set(simCode, room);
    socket.join(`host:${simCode}`);
    for (let i = 0; i < safeCount; i++) {
      const team = room.teams[i % 3];
      const number = Math.floor(i / 3) + 1;
      const bot = {
        id: `BOT-${simCode}-${i + 1}`, roomCode: simCode, room,
        name: `BOT ${team.id.toUpperCase()} ${String(number).padStart(2, '0')}`,
        teamId: team.id, socketId: null, online: true, isBot: true,
        questionDeck: shuffle(QUESTIONS.map(q => ({ ...q, options: [...q.options] }))),
        index: 0, answered: 0, correct: 0, dealt: 0, done: false, pending: null, locked: false
      };
      room.players.set(bot.id, bot);
    }
    addFeed(room, `Phòng thử nghiệm riêng được tạo: ${safeCount} bot, chính xác ${room.simConfig.accuracy}%, tốc độ ${room.simConfig.speed}.`, 'success');
    broadcastState(room);
    for (const bot of room.players.values()) scheduleBotTimer(room, () => runBotQuestion(room, bot), 500 + Math.random() * 2500);
    callback({ ok: true, code: simCode, state: hostState(room), config: room.simConfig });
  });

  socket.on('host:stopSimulation', ({ code } = {}, callback = () => {}) => {
    const room = rooms.get(String(code || '').toUpperCase());
    if (!room || room.hostSocketId !== socket.id || !room.isSimulation) return callback({ ok: false, error: 'Không tìm thấy phòng giả lập do máy chủ này tạo.' });
    for (const timer of room.botTimers) clearTimeout(timer);
    room.botTimers.clear();
    room.status = 'complete';
    const top = room.teams.slice().sort((a, b) => b.hp - a.hp)[0];
    room.winner = top?.id || null;
    addFeed(room, 'Chủ máy chủ đã dừng phòng giả lập. Phòng này hoàn toàn tách biệt với trận thật.', 'info');
    broadcastState(room);
    callback({ ok: true });
  });

  socket.on('host:setTimeLimit', ({ code, timeLimit } = {}, callback = () => {}) => {
    const room = rooms.get(String(code || '').toUpperCase());
    if (!room || room.hostSocketId !== socket.id) return callback({ ok: false, error: 'Không có quyền điều khiển phòng này.' });
    if (room.status !== 'waiting') return callback({ ok: false, error: 'Không thể đổi thời gian khi trận đấu đã bắt đầu.' });
    room.timeLimit = Math.max(10, Math.min(60, Number(timeLimit) || 20));
    callback({ ok: true, timeLimit: room.timeLimit });
    broadcastState(room);
  });

  socket.on('host:start', ({ code } = {}, callback = () => {}) => {
    const room = rooms.get(String(code || '').toUpperCase());
    if (!room || room.hostSocketId !== socket.id) return callback({ ok: false, error: 'Không có quyền điều khiển phòng này.' });
    if (room.status !== 'waiting') return callback({ ok: false, error: 'Trận đấu đã được bắt đầu.' });
    if (room.players.size === 0) return callback({ ok: false, error: 'Cần ít nhất một người chơi để bắt đầu.' });
    room.status = 'active';
    addFeed(room, 'Trận đấu bắt đầu! Chúc các đội may mắn.', 'success');
    for (const player of room.players.values()) {
      player.questionDeck = shuffle(QUESTIONS.map(q => ({ ...q, options: [...q.options] })));
      player.index = 0; player.answered = 0; player.correct = 0; player.dealt = 0; player.done = false; player.pending = null; player.locked = false; player.questionStartedAt = null; player.lastResult = null;
      io.to(player.socketId).emit('match:started', { timeLimit: room.timeLimit });
      emitPlayerQuestion(player);
    }
    broadcastState(room);
    callback({ ok: true });
  });

  socket.on('host:resetRoom', ({ code } = {}, callback = () => {}) => {
    const room = rooms.get(String(code || '').toUpperCase());
    if (!room || room.hostSocketId !== socket.id || room.isSimulation) return callback({ ok: false, error: 'Bạn không phải máy chủ của phòng này.' });
    if (room.status === 'active') return callback({ ok: false, error: 'Trận đang diễn ra. Hãy kết thúc trận trước.' });
    clearTimeout(room._bt); clearTimeout(room._endTimer);
    io.to(room.code).emit('room:closed', {});
    io.in(room.code).socketsLeave?.(room.code);
    rooms.delete(room.code);
    callback({ ok: true });
  });

  socket.on('host:end', ({ code } = {}, callback = () => {}) => {
    const room = rooms.get(String(code || '').toUpperCase());
    if (!room || room.hostSocketId !== socket.id) return callback({ ok: false, error: 'Không có quyền điều khiển phòng này.' });
    finishRoom(room); broadcastState(room); callback({ ok: true });
  });

  socket.on('room:peek', ({ code, team, t } = {}, callback = () => {}) => {
    const room = rooms.get(String(code || '').toUpperCase());
    if (!room) return callback({ ok: false, error: 'Mã phòng không tồn tại hoặc máy chủ đã khởi động lại.' });
    socket.join(room.code);
    let ticket = null;
    if (TICKETS_ON && room.code === FIXED_CODE) { const n = verifyTicket(team, t); ticket = { ok: n > 0, n, used: n > 0 && room.usedTickets.has(`${team}:${n}`) }; }
    callback({ ok: true, ticket, ticketsOn: TICKETS_ON && room.code === FIXED_CODE, code: room.code, status: room.status, timeLimit: room.timeLimit, teams: room.teams.map(t => ({ id: t.id, name: t.name, color: t.color, members: [...room.players.values()].filter(p => p.teamId === t.id).length, maxMembers: 11, hp: t.hp })) });
  });

  socket.on('player:join', ({ code, name, teamId, playerId, ticket } = {}, callback = () => {}) => {
    const room = rooms.get(String(code || '').toUpperCase());
    if (!room) return callback({ ok: false, error: 'Mã phòng không tồn tại hoặc máy chủ đã khởi động lại.' });
    if (room.status !== 'waiting') return callback({ ok: false, error: 'Trận đấu đã khóa đăng ký.' });
    const team = room.teams.find(t => t.id === teamId);
    if (!team) return callback({ ok: false, error: 'Đội không hợp lệ.' });
    const safeName = cleanName(name);
    if (!safeName) return callback({ ok: false, error: 'Bạn hãy nhập tên hiển thị.' });
    const knownId = playerId && room.players.has(playerId) ? playerId : null;
    let ticketKey = null;
    if (TICKETS_ON && room.code === FIXED_CODE) {
      const n = verifyTicket(teamId, ticket);
      if (!n) return callback({ ok: false, error: 'Mã QR không hợp lệ. Hãy quét đúng mã QR được phát cho bạn.' });
      ticketKey = `${teamId}:${n}`;
      const owner = room.usedTickets.get(ticketKey);
      if (owner && owner !== knownId) return callback({ ok: false, error: 'Mã QR này đã được sử dụng. Mỗi mã chỉ vào được một lần — hãy báo người tổ chức.' });
      const prev = knownId && room.players.get(knownId);
      if (prev && prev.ticketKey && prev.ticketKey !== ticketKey) return callback({ ok: false, error: 'Thiết bị này đã tham gia bằng một mã QR khác.' });
    }
    let id = knownId || crypto.randomUUID();
    let player = room.players.get(id);
    const occupied = [...room.players.values()].filter(p => p.teamId === teamId && p.id !== id).length;
    if (!player && occupied >= 11) return callback({ ok: false, error: 'Đội này đã đủ 11 thành viên. Hãy chọn đội khác.' });
    if (player) {
      player.socketId = socket.id; player.online = true; player.name = safeName; player.teamId = teamId;
    } else {
      player = { id, roomCode: room.code, room, name: safeName, teamId, socketId: socket.id, online: true, questionDeck: [], index: 0, answered: 0, correct: 0, dealt: 0, done: false, pending: null, locked: false, questionStartedAt: null, lastResult: null };
      room.players.set(id, player);
    }
    if (ticketKey) { player.ticketKey = ticketKey; room.usedTickets.set(ticketKey, id); }
    socket.join(room.code);
    addFeed(room, `${safeName} gia nhập ${team.name}.`, 'join');
    callback({ ok: true, playerId: id, team: { id: team.id, name: team.name, color: team.color }, status: room.status });
    socket.emit('player:lobby', { code: room.code, name: player.name, teamId: player.teamId, status: room.status, waitingCount: room.players.size });
    broadcastState(room);
  });

  socket.on('player:resume', ({ code, playerId } = {}, callback = () => {}) => {
    const room = rooms.get(String(code || '').toUpperCase());
    const player = room?.players.get(playerId);
    if (!room || !player) return callback({ ok: false, error: 'Không tìm thấy phiên chơi. Hãy quét lại QR.' });
    player.socketId = socket.id; player.online = true;
    socket.join(room.code);
    callback({ ok: true, name: player.name, teamId: player.teamId, status: room.status });
    broadcastState(room);
    if (room.status === 'active' && !player.done && !player.locked) {
      // Resume the same question with its original server timestamp; time/crit keep running.
      emitPlayerQuestion(player);
    } else if (room.status === 'active' && player.locked && player.lastResult) {
      socket.emit('player:result', player.lastResult);
    } else if (player.done) socket.emit('player:complete', { answered: player.answered, correct: player.correct });
    socket.emit('player:lobby', { code: room.code, name: player.name, teamId: player.teamId, status: room.status, waitingCount: room.players.size });
  });

  socket.on('player:answer', ({ code, playerId, questionIndex, choice } = {}, callback = () => {}) => {
    const found = findPlayer(socket, code, playerId);
    if (!found) return callback({ ok: false, error: 'Phiên chơi không hợp lệ.' });
    const { room, player } = found;
    if (room.status !== 'active' || player.done) return callback({ ok: false, error: 'Trận đấu hiện không nhận câu trả lời.' });
    if (player.locked || player.index !== Number(questionIndex)) return callback({ ok: false, error: 'Câu hỏi đã được trả lời hoặc không còn hiệu lực.' });
    const q = player.questionDeck[player.index];
    const choiceNumber = Number(choice);
    if (!Number.isInteger(choiceNumber) || choiceNumber < 0 || choiceNumber > 3) return callback({ ok: false, error: 'Đáp án không hợp lệ.' });

    const elapsed = Math.max(0, (Date.now() - player.questionStartedAt) / 1000);
    const correct = choiceNumber === q.answer;
    player.locked = true;
    player.answered += 1;
    const critChance = getCritChance(elapsed, room.timeLimit);
    const reward = room.rewardDeck[q.id];
    const isCrit = correct && !reward.heal && Math.random() * 100 < critChance;
    const response = {
      outcome: correct ? 'correct' : 'wrong', correctAnswer: q.answer,
      selected: choiceNumber, elapsed: Number(elapsed.toFixed(1)), critChance, isCrit,
      reward: null, nextIn: 2300
    };

    if (correct) {
      player.correct += 1;
      if (reward.heal) {
        const team = room.teams.find(t => t.id === player.teamId);
        const before = team.hp;
        team.hp = Math.min(team.maxHp, team.hp + reward.heal);
        const applied = team.hp - before;
        team.totalHealing += applied;
        response.reward = { ...reward, applied };
        io.to(`host:${room.code}`).emit('battle:heal', { roomCode: room.code, teamId: team.id, teamName: team.name, amount: applied, hpAfter: team.hp });
        addFeed(room, `${player.name} trả lời đúng và hồi ${applied.toLocaleString('vi-VN')} HP cho ${team.name}.`, 'heal');
      } else {
        response.reward = { ...reward };
        const ownShip = room.teams.find(t => t.id === player.teamId);
        if (ownShip.hp <= 0) {
          response.noTarget = true;
          response.attack = { targets: [], totalDamage: 0 };
          addFeed(room, `${player.name} nhận ${reward.name}, nhưng tàu đội mình đã chìm nên không thể khai hỏa.`, 'weapon');
        } else {
          const hit = applyAreaAttack(room.teams, player.teamId, reward, isCrit);
          player.dealt += hit.totalDamage;
          response.damage = hit.damagePerTarget;
          response.attack = { damagePerTarget: hit.damagePerTarget, totalDamage: hit.totalDamage, targets: hit.targets };
          if (hit.targets.length) {
            publishAreaAttack(room, player, reward, isCrit, hit);
            checkLastStanding(room);
            addFeed(room, `${ownShip.name} dùng ${reward.name} tấn công cả hai tàu đối thủ, gây tổng ${hit.totalDamage.toLocaleString('vi-VN')} sát thương${isCrit ? ' chí mạng' : ''}.`, 'attack');
          } else {
            response.noTarget = true;
            addFeed(room, `${player.name} nhận ${reward.name}, nhưng cả hai tàu đối thủ đã chìm.`, 'weapon');
          }
        }
      }
    } else {
      addFeed(room, `${player.name} trả lời sai ở câu ${player.index + 1}.`, 'miss');
    }

    player.lastResult = response;
    callback({ ok: true });
    socket.emit('player:result', response);
    broadcastState(room);
    // Every response advances after a short feedback window. No response means
    // no advancement: an unanswered question stays on the player's screen.
    setTimeout(() => advancePlayer(room.code, player.id, player.index), 2300);
  });

  socket.on('disconnect', () => {
    for (const room of rooms.values()) {
      const player = [...room.players.values()].find(p => p.socketId === socket.id);
      if (player) { player.online = false; broadcastState(room); }
    }
  });
});

if (FIXED_CODE) makeRoom(null, 20, FIXED_CODE);
server.listen(PORT, '0.0.0.0', () => {
  if (FIXED_CODE) console.log(`🔒 Phòng cố định: ${FIXED_CODE} — in QR tại /print-qr${HOST_KEY ? ' · máy chủ mở /?key=***' : ''}`);
  console.log(`\n🏴‍☠️ PIRATE WAR v0.3.2 running on port ${PORT}`);
  console.log(PUBLIC_URL ? `🌍 PUBLIC_URL: ${PUBLIC_URL}` : `📱 Local LAN: http://${lanAddress()}:${PORT}`);
  console.log('For players on different networks, deploy publicly and set PUBLIC_URL=https://your-domain.');
  console.log('PIRATE_WAR_HANDOFF_V3: read NEXT_AI_HANDOFF.md before extending the project.\n');
});
