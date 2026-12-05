# NEXT AI HANDOFF — PIRATE WAR

**Bàn giao marker: `PIRATE_WAR_HANDOFF_V3`**  
**Bản hiện tại: `0.3.0`**

Khi chuyển dự án cho AI khác, gửi toàn bộ ZIP / thư mục dự án và yêu cầu AI đọc file này, `README.md` và `PROJECT_STATUS.md` trước khi sửa code. Không viết lại từ đầu.

## Prompt bàn giao có thể sao chép

> Bạn đang tiếp tục dự án PIRATE WAR từ một AI trước. Handoff marker là `PIRATE_WAR_HANDOFF_V3`, version `0.3.0`. Hãy đọc NEXT_AI_HANDOFF.md, README.md và PROJECT_STATUS.md, sau đó kiểm tra code hiện tại. Không tạo lại dự án từ đầu. Giữ kiến trúc Express + Socket.IO + vanilla JS. Luật đã chốt: 3 đội Đỏ/Vàng/Hồng, tối đa 11 người/đội, 20.000 HP/tàu, 20 câu hỏi xáo trộn độc lập từng người, reward deck chung 20 vị trí và gắn theo `question.id` (9 loại vũ khí ×2, heal 200 ×1, heal 500 ×1), reward phải hiển thị trước câu hỏi; chạm đáp án là tự gửi. Hết timer KHÔNG tự chấm sai / KHÔNG chuyển câu; giữ nguyên câu cho tới khi người chơi chọn, crit = 0% từ lúc timer hết. Một buff vũ khí đánh đồng thời cả hai tàu đối thủ còn HP, gây đủ sát thương gốc lên mỗi tàu; crit x1,5 trên mỗi mục tiêu. Không cần chọn mục tiêu. Host screen cần hoạt ảnh projectile tới từng tàu, impact/explosion/fire, hiển thị actual damage rồi tự biến mất, cập nhật HP sau impact. Để chơi qua Wi‑Fi/4G khác nhau, deploy public HTTPS, set `PUBLIC_URL`; phòng hiện lưu RAM nên chỉ chạy một Node instance cho đến khi có shared storage. Server là nguồn sự thật; client không tự quyết định đáp án, damage hoặc crit. Trước khi thay đổi luật, giải thích và cập nhật README + tests.

## Quy tắc không được làm sai

1. **Ba tàu:** red / gold / pink; mỗi tàu 20,000 HP.
2. **Đội:** tối đa 11 người thật trong mỗi đội.
3. **Câu hỏi:** đủ 20; mỗi người có thứ tự riêng.
4. **Buff:** một reward deck chung 20 phần thưởng; reward map keyed by `question.id`. Không tạo reward deck riêng cho từng người.
5. **Hiển thị buff:** `publicQuestion()` chỉ gửi metadata reward (id/name/icon/damage/heal), tuyệt đối không gửi đáp án đúng.
6. **Gửi đáp án:** chạm một option gửi ngay. Không có nút submit thứ hai.
7. **Timer:** timer là cửa sổ crit, không phải hard deadline. Khi hết giờ câu hỏi giữ nguyên; người chơi vẫn có thể chọn; server tính crit 0%. Không tự tăng `answered` hoặc `index` khi không có lựa chọn.
8. **Crit:** `getCritChance()` trong `combat.js` là nguồn logic; client chỉ vẽ timer/crit.
9. **Area attack:** `applyAreaAttack()` trong `combat.js` là nguồn logic. Vũ khí tấn công tất cả đối thủ còn HP, từng mục tiêu nhận full base damage (crit ×1.5), bỏ qua tàu đã chìm. Tính tổng actual damage sau khi giới hạn bởi HP còn lại.
10. **VFX:** event `battle:attack` từ server được host screen dùng cho projectile / impact / damage number. HP bar được hoãn cập nhật trong flight để impact hiển thị trước.
11. **Cross-network:** dùng `PUBLIC_URL=https://public-domain`; QR phải trỏ về origin công khai. Không dùng `localhost` hoặc LAN IP cho người chơi ở mạng khác.
12. **RAM rooms:** không autoscale nhiều instance, không restart server trong trận cho tới khi thêm Redis/database.
13. **Bot:** simulation ở room riêng; tuyệt đối không nhập bot vào live room.
14. **Server authoritative:** client không gửi `isCorrect`, `damage`, `crit` hoặc `targetTeamId` để quyết định kết quả.

## Files trọng tâm

- `server.js` — Express, Socket.IO, rooms, QR URL, game state, answer handling, `battle:attack` event.
- `combat.js` — `getCritChance()` và `applyAreaAttack()`.
- `questions.js` — 20 câu hỏi và đáp án tham khảo.
- `game-data.js` — weapons, reward deck generation.
- `public/index.html` — host view + player mobile view.
- `public/styles.css` — responsive UI and combat VFX.
- `public/client.js` — Socket.IO browser UI, auto-submit, reward preview and host animations.
- `public/demo.html`, `public/demo.js` — offline preview, same core rules.
- `self-test.js` — pure Node tests.

## Commands

```bash
npm install
npm test
npm start
```

For cross-network match, set environment variable `PUBLIC_URL` to the public HTTPS origin before starting the server. Test `/api/health` after deploy.

## Next development milestones

1. Create and configure a public hosting service with WebSocket support and `PUBLIC_URL`.
2. Run 3-device smoke test: one host + one participant per team, with phones on different networks.
3. Verify answer after timer expiry, shared reward preview, healing, dual-ship hit, crit, sunk ship, and reconnect.
4. Perform a 33-device test and a separate Socket.IO load test.
5. Add host authentication, database persistence, graceful restart / reconnection and rate limits.
6. Improve ship VFX (separate animation for every weapon), sound and optional WebGL/3D rendering only after core network/game rules pass.
