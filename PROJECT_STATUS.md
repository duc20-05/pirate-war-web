# PROJECT STATUS — PIRATE WAR

- **Handoff marker:** `PIRATE_WAR_HANDOFF_V3`
- **Current build:** `0.3.0`
- **Status:** Updated prototype source. Offline preview reflects the new rules. Public multiplayer networking is configured through `PUBLIC_URL`, but a public hosting service still needs to be created by the project owner.

## Implemented in 0.3.0

- Added weapon-specific projectile/impact styling and attacker recoil/launch flash to make the three-ship battle more legible. In the offline demo, both enemy HP bars update only after both impact animations have landed.

- Three ships (Red / Gold / Pink), 20,000 HP each, 11 real-player slots per team.
- 20 question bank with per-player independent shuffle.
- One shared reward deck of 20 slots, keyed by question ID: each of 9 weapons appears twice; heal 200 and heal 500 appear once each.
- Player sees the exact reward for the current question before answering.
- Tap A/B/C/D submits immediately; no second confirmation button.
- Timer expiry does not mark an answer wrong or advance the player. The question stays open until the player chooses; crit becomes 0% at timer expiry and remains 0 while waiting.
- A weapon answer attacks both living enemy ships at once; each receives the full weapon damage (×1.5 per target on crit). Sunk ships are skipped; actual damage is capped by remaining HP.
- Server emits `battle:attack` to the host screen. CSS/DOM weapon projectiles travel toward both enemies; impact shows explosion/fire, actual damage numbers, ship hit animation, HP update, and sunk state.
- Healing effect appears on host screen.
- `combat.js` shares crit and area-attack rules between real match and bot simulation.
- `PUBLIC_URL` configuration for cross-network QR links, plus proxy-aware forwarded headers.
- Offline single-device demo updated to the same timer/answer/area-attack rules.
- Bot simulation uses area damage but remains isolated in a separate room.

## Verification performed

- `node --check server.js`
- `node --check combat.js`
- `node --check public/client.js`
- `node --check public/demo.js`
- `npm test` (pure Node unit tests; does not require Express / Socket.IO dependencies)

## Not yet verified / remaining

- No public hosting service/domain created; set `PUBLIC_URL` on the chosen host before cross-network play.
- No real 33-device end-to-end test over multiple Wi-Fi / 4G networks yet.
- No load test using 33/100 real Socket.IO client connections.
- No persistent database; one Node process and one instance only until Redis/database is added.
- No host authentication or persistent host recovery.
- Visual effects are 2D CSS/DOM, not 3D models or physics.

## Build 0.3.1 — Battle Arena (canvas)

- Thêm `public/battle-arena.js`: đấu trường canvas (trời hoàng hôn, biển nhiều lớp sóng, 3 tàu bập bềnh theo đội hình tam giác).
- Mỗi vũ khí có đạn/hiệu ứng riêng (bom xăng, đại bác, bom, pháo hoa, ngư lôi, cung, súng, bazooka, phun lửa), nổ + khói + lửa, rung màn hình khi CRIT, tàu cháy khi HP thấp, chìm dần khi hết HP, hồi máu có hạt xanh.
- `client.js`: `animateBattleAttack` và `battle:heal` giờ gọi `PirateArena.fire/heal`; `updateShipHealth` gọi `PirateArena.setHp`. Logic hoãn cập nhật HP đến khi đạn trúng vẫn giữ nguyên. Server/luật không đổi.
- `demo.html` (offline) CHƯA dùng arena mới.

## Build 0.3.2 — Phòng cố định + QR in sẵn

- Biến môi trường `ROOM_CODE` (cố định mã phòng, tạo sẵn khi server khởi động), `HOST_KEY` (tùy chọn, mở máy chủ bằng `/?key=...`), `PUBLIC_URL`.
- `/print-qr`: trang in 3 mã QR (mỗi đội 1 trang A4) → link `/?join=CODE&team=red|gold|pink`, người chơi chỉ thấy đúng đội của mình.
- Host mở lại trang sẽ nhận lại đúng phòng cố định (giữ trạng thái); phòng đã `complete` sẽ được tạo mới cùng mã.
- `render.yaml` cho Render.com. Phòng vẫn trong RAM: server restart xóa người chơi đã vào (QR vẫn dùng được).

## Build 0.3.4 — Biển điện ảnh + thanh máu có số

- `public/assets/sea-bg.jpg`: nền biển (núi sương mù, đảo, nắng lấp lánh) vẽ bằng code. Có thể thay bằng ảnh khác cùng tên (16:9, đường chân trời khoảng 31% từ trên xuống, không có tàu).
- `battle-arena.js`: nắng lấp lánh + tia nắng + vệt sóng chuyển động, tàu nằm trong nước (bọt, gợn sóng), thanh máu trên mỗi tàu có số `HP / tối đa`, vệt mất máu, "ĐÃ CHÌM" khi hết máu. Thẻ HP bên dưới cũng hiện số trên thanh.

## Build 0.3.5

- Khói nổ/khói đạn/khói tàu cháy: xám nhạt, mỏng hơn để thấy rõ tàu. Số sát thương nhỏ hơn (16px, CRIT 21px).

## Build 0.3.6 — Tổng kết đội thắng + chịu tải nhiều đạn

- Server: trận kết thúc sớm (sau 3,5 giây để đạn cuối rơi xong) khi chỉ còn 1 tàu sống → `endReason: 'last_standing'`; hết 20 câu/host bấm kết thúc → đội nhiều máu nhất thắng (`highest_hp`). `broadcastState` gộp tối đa ~4 lần/giây khi trận đang diễn ra.
- `public/victory.js`: màn hình tổng kết (đội thắng, xếp hạng 3 đội, sát thương/hồi máu/tỷ lệ đúng, xạ thủ xuất sắc), nút "Xem lại chiến trường" và "Trận mới"; pháo hoa + hoa giấy trên đấu trường.
- `battle-arena.js`: hàng đợi đạn (xả đều thay vì nổ cùng lúc), quá tải thì bỏ đạn bay nhưng vẫn áp dụng sát thương, gộp số sát thương theo tàu, giới hạn hạt/vòng nổ, bỏ đổ bóng/phát sáng nặng khi tải cao, tự giảm chất lượng khi FPS thấp.
- `client.js`: bỏ toast mỗi lượt tấn công, gộp cập nhật danh sách (~6 lần/giây), giới hạn hiệu ứng thẻ HP.

## Build 0.3.7 — 33 mã QR dùng 1 lần

- Khi đặt `ROOM_CODE` thì chế độ vé tự bật (tắt bằng `TICKETS=off`). Mỗi vé = HMAC(`TICKET_SECRET`|`HOST_KEY`|`ROOM_CODE`, đội, số 1–11) → ổn định giữa các lần khởi động, in trước được.
- `/print-qr?key=HOST_KEY`: 33 vé (mỗi đội 1 trang, 11 vé). Cần HOST_KEY, không có khóa thì không mở được.
- Join: phải có vé đúng đội; vé đã dùng bị từ chối; cùng thiết bị vào lại được (không tốn vé mới), không lấy thêm vé khác. Vé reset khi tạo phòng mới / bấm LÀM MỚI PHÒNG.
- Hòa máu → đội gây nhiều sát thương hơn thắng. Preview: tổng kết mẫu giờ ngẫu nhiên đội thắng; tàu chìm không bắn được.
- Đổi ROOM_CODE / TICKET_SECRET (hoặc HOST_KEY nếu không đặt TICKET_SECRET) sẽ làm mọi mã QR đã in vô hiệu.
