# PIRATE WAR — Đại chiến hải tặc

**Phiên bản:** 0.3.0  
**Nền tảng:** Web desktop cho máy chủ + web mobile cho người chơi  
**Mã bàn giao:** `PIRATE_WAR_HANDOFF_V3`

PIRATE WAR là trò chơi trắc nghiệm theo nhóm: ba đội điều khiển ba con tàu, mỗi đội tối đa 11 người. Người chơi quét QR để vào đội, trả lời bộ 20 câu hỏi xáo trộn riêng từng người; trả lời đúng sẽ nhận phần thưởng chung theo mã câu hỏi. Vũ khí của một câu trả lời đúng tấn công đồng thời tất cả tàu đối thủ còn nổi.

## 1. Chơi qua các mạng khác nhau (Wi‑Fi / 4G)

**33 người chơi không cần dùng chung Wi‑Fi.** Máy chủ phải được triển khai lên một dịch vụ Node.js có địa chỉ Internet công khai và hỗ trợ WebSocket (Socket.IO). Khi đó máy chủ, người chơi dùng Wi‑Fi hay 4G đều kết nối tới cùng tên miền HTTPS.

### Triển khai công khai

1. Đưa toàn bộ thư mục dự án lên một kho Git (ví dụ GitHub).
2. Tạo một dịch vụ Web Service / Node.js trên nền tảng hosting hỗ trợ Node.js và WebSocket.
3. Đặt lệnh cài đặt: `npm install`.
4. Đặt lệnh khởi chạy: `npm start`.
5. Trong Environment Variables của dịch vụ, đặt `PUBLIC_URL` bằng **origin HTTPS công khai**, ví dụ `https://pirate-war.example.com` (không thêm `/` ở cuối, không thêm `/join`).
6. Triển khai ứng dụng. Mở đúng địa chỉ HTTPS công khai trên máy tính của người điều khiển; website sẽ tạo QR chứa liên kết công khai.
7. Người chơi quét QR bằng điện thoại, dù đang dùng Wi‑Fi khác hoặc 4G. Không dùng `localhost`, địa chỉ LAN `192.168...` hoặc IP máy chủ cá nhân cho trận đấu liên mạng.

**Quan trọng về hosting:** bản hiện tại lưu phòng và trạng thái trận trong bộ nhớ của một tiến trình Node.js. Hãy dùng **một instance duy nhất** cho mỗi trận; không bật autoscaling nhiều instance, không để dịch vụ tự khởi động lại trong khi chơi. Nếu tiến trình restart, phòng đang diễn ra sẽ mất. Phải dùng HTTPS và nền tảng có hỗ trợ WebSocket. Nếu nền tảng có proxy/reverse proxy, proxy phải cho phép nâng cấp kết nối WebSocket.

Nếu không đặt `PUBLIC_URL`, ứng dụng sẽ tự suy ra URL từ request host; chế độ này tiện khi chạy LAN hoặc khi proxy gửi đúng `Host` và `X-Forwarded-Proto`. Khi deploy chính thức, nên đặt `PUBLIC_URL` để QR luôn trỏ đúng tên miền công khai.

### Chạy thử nội bộ trên cùng Wi‑Fi

Yêu cầu Node.js 20 trở lên:

```bash
npm install
npm start
```

- Máy tính điều khiển: `http://localhost:3000`.
- Điện thoại cùng Wi‑Fi: quét QR, QR sẽ dùng địa chỉ LAN của máy tính.
- Điện thoại khác Wi‑Fi/4G: không thể truy cập địa chỉ LAN; phải dùng bản đã deploy công khai như hướng dẫn trên.

Kiểm tra server tại `/api/health`.

## 2. Luồng chơi và luật đã chốt

### Ba hạm đội

| Đội | Tàu | HP ban đầu | Người tối đa |
|---|---|---:|---:|
| Hải tặc Đỏ | Ảnh tàu đỏ từ ảnh người dùng gửi | 20.000 | 11 |
| Hải tặc Vàng | Ảnh tàu vàng từ ảnh người dùng gửi | 20.000 | 11 |
| Hải tặc Hồng | Ảnh tàu Big Mom từ ảnh người dùng gửi | 20.000 | 11 |

### Bộ câu hỏi

- Gồm 20 câu ABCD do người dùng cung cấp.
- Server xáo trộn thứ tự 20 câu riêng cho từng người chơi.
- Mỗi người có tiến trình riêng; cần tự trả lời đủ 20 câu.
- Người chơi **chạm A/B/C/D là gửi đáp án ngay**; không có nút “Chốt đáp án” thứ hai.
- Khi đồng hồ hết thời gian, câu hỏi vẫn được giữ nguyên và bốn lựa chọn vẫn hoạt động. Người chơi có thể trả lời muộn; câu chỉ được khóa sau khi họ chọn một đáp án.
- Hết giờ, tỷ lệ crit lập tức về 0% và giữ 0% trong lúc người chơi tiếp tục suy nghĩ. Không tự động đánh dấu sai, không tự chuyển câu khi người chơi chưa chọn.
- Sau khi người chơi chọn đáp án, server chấm câu trả lời, phát kết quả và tự chuyển sang câu tiếp theo sau khoảng 2,3 giây.

### Buff hiển thị trước khi trả lời

Bên cạnh phần nội dung câu hỏi trên điện thoại có một thẻ nhỏ hiển thị trước phần thưởng người chơi sẽ nhận nếu trả lời đúng: biểu tượng, tên buff và lượng hồi máu / sát thương lên **mỗi** tàu đối thủ. Reward map là duy nhất cho phòng, được xáo trộn một lần và gắn với `question.id`; vì vậy mọi người gặp cùng một mã câu hỏi sẽ thấy cùng một buff, dù thứ tự câu hỏi đã xáo trộn riêng.

- 18 phần thưởng vũ khí: mỗi một trong 9 loại vũ khí xuất hiện đúng 2 lần.
- 2 phần thưởng hồi máu duy nhất: `Hồi 200 máu` đúng 1 lần và `Hồi 500 máu` đúng 1 lần.
- Buff hồi máu tự động hồi HP cho tàu đội mình; HP không vượt quá 20.000.

### Sát thương cơ bản

| Vũ khí | Sát thương lên mỗi tàu đối thủ |
|---|---:|
| Bom xăng | 400 |
| Đại bác | 500 |
| Bom | 550 |
| Pháo nổ | 450 |
| Ngư lôi | 700 |
| Bắn cung | 300 |
| Bắn súng | 350 |
| Súng bazooka | 650 |
| Phun lửa | 550 |

### Tấn công diện rộng

- Trả lời đúng với buff vũ khí sẽ tự động khai hỏa vào **cả hai tàu đối thủ còn HP**, không phải yêu cầu người chơi chọn mục tiêu.
- Mỗi tàu đối thủ còn nổi nhận đủ sát thương của vũ khí. Ví dụ bom xăng gây 400 lên tàu Đỏ và đồng thời 400 lên tàu Hồng nếu người tấn công thuộc đội Vàng và cả hai tàu còn HP.
- Nếu một tàu đối thủ đã chìm, tàu đó được bỏ qua; tàu đối thủ còn lại vẫn bị đánh. Nếu cả hai tàu đã chìm, không có mục tiêu để bắn.
- Nếu tàu của người chơi đã chìm, người chơi vẫn tiếp tục làm câu hỏi nhưng không thể khai hỏa.
- Sát thương chí mạng nhân 1,5 cho **mỗi** mục tiêu trúng đòn; lượng sát thương thực tế không thể vượt quá HP còn lại của tàu.

### Crit và đồng hồ

- Tỷ lệ gốc: 100%.
- Mỗi giây suy nghĩ giảm 5 điểm phần trăm.
- Hết thời gian cài đặt: tỷ lệ crit bắt buộc bằng 0%, dù người chơi chưa chọn đáp án.
- Công thức phía server: `elapsed >= timeLimit ? 0 : max(0, 100 - floor(elapsedSeconds) * 5)`.
- Server tự quyết định có chí mạng hay không ngay khi nhận đáp án. Client chỉ hiển thị tỷ lệ ước tính theo đồng hồ server.
- Crit không nhân buff hồi máu.

## 3. Hiệu ứng trên màn hình máy chủ

Khi người chơi trả lời đúng với buff vũ khí, màn hình trình chiếu nhận một sự kiện `battle:attack` từ server:

- Một/tối đa hai projectile bay từ tàu của đội tấn công đến từng tàu đối thủ còn nổi.
- Kiểu projectile / impact thay đổi theo vũ khí (bom xăng, đại bác, bom, pháo nổ, ngư lôi, cung, súng, bazooka, phun lửa).
- Khi projectile chạm tàu: tàu rung, hiệu ứng nổ/lửa xuất hiện, số sát thương thực tế nổi lên (ví dụ `−400 HP`, hoặc `−600 HP · CRIT!`) rồi tự biến mất.
- Thanh HP được cập nhật sau khi projectile tới mục tiêu, để không hiện mất máu trước hiệu ứng va chạm.
- Tàu hết HP hiển thị dấu `ĐÃ CHÌM`.
- Buff hồi máu hiển thị số HP màu xanh bay lên trên tàu.

Đây là hoạt ảnh DOM/CSS 2D nhẹ để ưu tiên chạy mượt trên máy chiếu và trình duyệt phổ thông; chưa phải mô phỏng 3D vật lý.

## 4. Chế độ kiểm thử bot

Khu vực `BOT SIMULATION` tạo một phòng riêng, tách room code, HP, reward deck và feed khỏi phòng QR chính. Bot mô phỏng logic trả lời và tấn công hai tàu đối thủ. Đây **không phải** 33 kết nối mạng Socket.IO thật; để kiểm tra kết nối liên mạng, cần chạy smoke test bằng điện thoại thật hoặc dùng công cụ load test riêng.

## 5. Cấu trúc dự án

```text
pirate-war-web/
├── server.js                 # Express + Socket.IO, rooms, chấm điểm và luật authoritative
├── combat.js                 # Crit timer và quy tắc area damage dùng chung
├── questions.js              # 20 câu hỏi gốc + đáp án
├── game-data.js              # Vũ khí, xáo trộn và reward deck chung
├── self-test.js              # Kiểm thử câu hỏi / reward / crit / area damage
├── package.json
├── Dockerfile                # Chạy trên hosting hỗ trợ Docker
├── README.md
├── PROJECT_STATUS.md
├── NEXT_AI_HANDOFF.md
└── public/
    ├── index.html            # Host desktop + player mobile
    ├── styles.css            # Responsive UI và VFX
    ├── client.js              # Socket.IO browser client
    ├── demo.html / demo.js    # Demo offline một thiết bị
    ├── questions-browser.js
    └── assets/                # 3 ảnh tàu + texture biển
```

## 6. Chạy demo offline

Mở `public/demo.html` trực tiếp hoặc dùng server tĩnh:

```bash
cd public
python -m http.server 8000
```

Sau đó mở `http://localhost:8000/demo.html`. Demo cho xem giao diện, buff, câu hỏi, timer/crit, auto-submit, tấn công hai tàu và hiệu ứng; không có QR thật và không đồng bộ người chơi khác.

## 7. Kiểm thử

```bash
npm test
```

Bài test kiểm tra 20 câu, cơ cấu buff, crit về 0 sau khi hết giờ, tấn công cả hai tàu, crit x1,5, bỏ qua tàu đã chìm và không cho tàu đã chìm tấn công.

Trước khi thuyết trình, cần chạy thêm kiểm thử thực tế: host desktop trên URL HTTPS, một số điện thoại ở Wi‑Fi khác và 4G, ít nhất một người mỗi đội; thử trường hợp chọn trước giờ, chọn sau khi hết giờ, trả lời sai, hồi máu, hai tàu cùng nhận damage, crit, reconnect và 33 kết nối đồng thời.

## 8. Giới hạn hiện tại

- Chưa deploy lên tên miền công khai thay người dùng; chủ dự án phải tạo dịch vụ hosting và điền `PUBLIC_URL`.
- Room state vẫn ở RAM của một Node process; restart sẽ mất trận. Cần một instance duy nhất; chưa có database / shared Redis adapter.
- Chưa kiểm thử end-to-end 33 điện thoại qua Wi‑Fi/4G thật trong môi trường này.
- Hoạt ảnh chiến đấu là 2D CSS/DOM, chưa có mô hình 3D, vật lý tàu, âm thanh và nhạc.
- Chưa có mật khẩu quản trị host hoặc chống gian lận nâng cao.
