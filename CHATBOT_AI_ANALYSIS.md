# Phân tích ChatBot AI hiện có của Fresh Garden

> Tài liệu này mô tả mã hiện tại trong workspace. Các phần “Cập nhật gần đây” ghi lại những thay đổi chatbot đã thực hiện trong các lượt làm việc gần đây. Nội dung chính sách viết sẵn trong code chỉ phản ánh chương trình, không xác nhận đó là chính sách đang áp dụng ngoài đời.

## 1. Tóm tắt nhanh

ChatBot hiện tại là widget JavaScript chạy trên trình duyệt, gọi API Node.js/Express tại `/api/chat`. Backend dùng SQL Server để lấy danh sách sản phẩm, danh mục, giá và tồn kho; sau đó tạo ngữ cảnh cho Google Gemini để trả lời câu hỏi tự do. Một số câu hỏi FAQ được backend trả lời bằng kịch bản cố định, không gọi Gemini. Nếu xử lý AI gặp lỗi thì backend dùng bộ trả lời dự phòng theo từ khóa. Với tài khoản đăng nhập, backend lưu cặp tin nhắn khách hàng và chatbot vào SQL; khách vãng lai không được lưu vào các bảng chat. Lịch sử tạm trong tab được lưu ở `sessionStorage`.

Luồng tổng quát:

```text
index.html + chatbot.js
  ├─ 5 FAQ backend / câu hỏi tự do ──POST /api/chat──> routes/chat.js
  │                                                      └─ chatController.js
  │                                                           ├─ FAQ cố định hoặc aiService.js
  │                                                           │    ├─ SQL Server: sản phẩm/giá/tồn kho
  │                                                           │    └─ Gemini: sinh câu trả lời
  │                                                           └─ lưu lịch sử nếu đã đăng nhập
  ├─ "Chính sách của cửa hàng?" hoặc câu hỏi chính sách
  │    └─ xử lý tại chatbot.js, hiển thị 5 lựa chọn chính sách
  │         └─ lưu preset qua /api/chat/preset nếu đã đăng nhập
  └─ hiển thị câu trả lời, lưu bản tạm vào sessionStorage
```

## 2. Các file và vai trò

| File | Vai trò |
| --- | --- |
| [index.html](index.html:648) | Khai báo nút mở chat, cửa sổ chat, ô nhập và các nút thao tác; nạp CSS và JavaScript chatbot ở trang chủ. |
| [chatbot.css](chatbot.css:1) | Giao diện, bố cục responsive, hoạt ảnh, trạng thái focus và mascot. |
| [chatbot.js](chatbot.js:17) | Điều khiển widget, FAQ hiển thị, gửi/nhận API, lịch sử tạm, dựng HTML tin nhắn. |
| [backend/server.js](backend/server.js:89) | Khởi tạo Express và gắn router `/api/chat`. |
| [backend/routes/chat.js](backend/routes/chat.js:18) | Giới hạn tốc độ, xác thực tùy chọn, khai báo các endpoint chatbot. |
| [backend/controllers/chatController.js](backend/controllers/chatController.js:92) | Kiểm tra câu hỏi, chọn FAQ/AI/fallback, lưu lịch sử và trả JSON. |
| [backend/services/aiService.js](backend/services/aiService.js:1) | Lọc dữ liệu cá nhân, lấy và xếp hạng dữ liệu sản phẩm SQL, xây prompt, gọi Gemini và dự phòng. |
| [backend/config/database.js](backend/config/database.js:1) | Tạo kết nối dùng chung đến SQL Server từ biến môi trường. |
| [backend/middlewares/auth.js](backend/middlewares/auth.js:1) | Đọc JWT; cho phép chat khách vãng lai và gắn thông tin người dùng nếu token hợp lệ. |

Trong các file HTML hiện có, widget được tìm thấy ở `index.html`; chưa thấy markup hoặc script chatbot được nhúng vào các trang HTML khác. Vì vậy không nên mặc định rằng widget xuất hiện trên toàn bộ website.

## 3. Giao diện và logic phía trình duyệt

### 3.1 Khởi tạo và cấu hình

Ở đầu `chatbot.js`, cấu hình đang bật API thật:

```js
const CHATBOT_CONFIG = {
  isLiveApi: true,
  apiUrl: '/api/chat',
  botName: 'ChatBot AI - FreshGarden',
};
```

Vì `isLiveApi` là `true`, câu hỏi tự do đi qua backend. `getLocalMockResponse()` và `mockTypingDelay` vẫn nằm trong file nhưng không phải đường trả lời thông thường khi cấu hình này giữ nguyên. Năm mục trong `FAQ_KNOWLEDGE_BASE` là FAQ gửi `faqId` để backend xử lý; `POLICY_MENU_FAQ` là nút riêng có tiêu đề `Chính sách của cửa hàng?`, đi vào xử lý chính sách phía frontend. Trường `answer` trong FAQ phía trình duyệt không phải câu trả lời được dùng trong luồng click hiện tại.

### 3.2 Khởi tạo widget và sự kiện

`FreshGardenChatbot` lấy các phần tử theo ID từ HTML, gắn sự kiện cho nút mở/đóng, gửi tin, phím Enter và Escape. Khi mở, chat focus ô nhập và cuộn xuống cuối; khi bot đang phản hồi thì nút gửi bị khóa. Gửi câu hỏi dài hơn 500 ký tự sẽ bị chặn cả ở giao diện lẫn backend.

Phương thức `renderWelcomeScreen()` tạo lời chào và sáu nút lựa chọn: năm FAQ do backend nhận diện và nút `Chính sách của cửa hàng?`. Năm FAQ thông thường gọi `handleUserSubmit(faqId)` để backend trả lời. Nút chính sách gọi `handleUserSubmit()` không kèm `faqId`, nên được `handlePolicyQuestion()` xử lý ngay trong `chatbot.js` và hiển thị năm chủ đề chính sách. Câu hỏi chính sách gõ tự do cũng được xử lý tại đây trước khi gọi API chat.

### 3.3 Gửi request

Phần cốt lõi trong `queryBackendApi()` có dạng:

```js
const payload = {
  message,
  history: this.history.slice(0, -1).slice(-20).map(({ sender, text }) => ({ sender, text })),
};
if (faqId) payload.faqId = faqId;

const token = localStorage.getItem('fg_token');
if (token) headers.Authorization = `Bearer ${token}`;

const res = await fetch('/api/chat', {
  method: 'POST', headers, body: JSON.stringify(payload),
});
```

`slice(0, -1)` loại tin nhắn người dùng vừa thêm khỏi lịch sử gửi lên; `slice(-20)` giữ tối đa 20 tin nhắn trước đó (thường tương đương 10 lượt hỏi–đáp). Payload thực tế gửi `sender`/`text`, không gửi `time`. Mã frontend cũng tạo `fg_chat_session_id`, nhưng request chat hiện tại không đưa `sessionId` này lên backend; định danh phiên SQL do backend tự quản lý. Lựa chọn chính sách không gửi `POST /api/chat`; nó được xử lý cục bộ và chỉ gọi `POST /api/chat/preset` để lưu nếu người dùng đã đăng nhập.

Frontend hiển thị chỉ báo đang gõ, gửi JSON, đọc `data.reply` từ phản hồi. Lỗi HTTP/mạng được bắt ở `handleUserSubmit()` và hiển thị câu báo trợ lý bận.

### 3.4 Lịch sử ở trình duyệt

`saveHistory()` ghi mảng hội thoại vào `sessionStorage` với khóa `fg_chat_history`, nên tồn tại trong phiên/tab trình duyệt và không phải cơ chế lưu lâu dài. Nếu có token, `restoreServerHistory()` gọi `GET /api/chat/history`, lấy dữ liệu từ server rồi chỉ dựng lại phiên SQL mới nhất. Khi phát hiện sự kiện `fg-auth-change` đăng xuất, phần lịch sử tạm trên tab được xóa.

### 3.5 Dựng tin nhắn và hiển thị

`appendUserMessage()`/`appendBotMessage()` thêm tin vào lịch sử và dựng bubble HTML. `formatMarkdown()` escape các ký tự HTML trước khi chuyển `**đậm**`, `*nghiêng*` và xuống dòng thành HTML, giúp tránh diễn giải trực tiếp thẻ HTML trong nội dung tin nhắn. `chatbot.css` định dạng cửa sổ nổi, bubble hai phía, FAQ, trạng thái gõ, thiết bị nhỏ và hỗ trợ `prefers-reduced-motion` cho một số hoạt ảnh.

## 4. API và xác thực

`server.js` gắn router chatbot dưới tiền tố `/api/chat`. Các endpoint khai báo trong `routes/chat.js`:

| HTTP | Endpoint | Yêu cầu/ý nghĩa |
| --- | --- | --- |
| POST | `/api/chat` | Gửi tin; khách và tài khoản đăng nhập đều được gọi. |
| POST | `/api/chat/message` | Alias cùng xử lý gửi tin. |
| GET | `/api/chat/history` | Cần JWT hợp lệ; trả lịch sử gắn với tài khoản hiện tại. |

`optionalAuth` cho phép thiếu token. Token hợp lệ được đối chiếu trạng thái tài khoản trong SQL; token sai được coi là khách. Nếu không thể xác minh trạng thái tài khoản do lỗi DB, controller trả lỗi 503. `authenticateToken` bảo vệ endpoint xem lịch sử.

Rate limiter trong `chat.js` giới hạn 20 request mỗi IP trong một cửa sổ 60 giây. Bộ đếm nằm trong `Map` của tiến trình Node hiện tại: dữ liệu bộ đếm không chia sẻ giữa nhiều instance và sẽ mất khi tiến trình khởi động lại.

## 5. Controller: chọn cách trả lời và lưu hội thoại

`sendMessage()` thực hiện các bước:

1. Dừng nếu xác minh phiên đăng nhập bị lỗi; kiểm tra `message` là chuỗi, sau trim phải dài từ 1 đến 500 ký tự.
2. Kiểm tra `faqId` thuộc một trong năm ID cho phép. Nếu không, chuẩn hóa câu hỏi (bỏ dấu, không phân biệt hoa thường/dấu câu) để nhận ra câu FAQ được gõ nguyên văn.
3. Câu FAQ gọi `generateSuggestedReply(faqId)`. Câu tự do gọi `generateBotReply(message, history)`.
4. Nếu bước tạo câu trả lời ném lỗi, gọi `getLocalFallbackReply()`; nếu fallback không có giá trị thì dùng thông báo lỗi AI.
5. Nếu không có `req.user.maKhachHang`, trả câu trả lời mà không ghi lịch sử SQL. Nếu đã đăng nhập, ghi cặp câu hỏi/câu trả lời bằng transaction.

Năm ID ở bước 2 là các FAQ backend (menu, giá, khuyến mãi, giao hàng và đặt bánh theo yêu cầu). Nút `Chính sách của cửa hàng?` và câu hỏi chính sách được giao diện bắt trước khi gọi endpoint này; `handlePolicyQuestion()` hiển thị các lựa chọn/chủ đề từ `POLICY_TOPICS`. Nếu đã đăng nhập, lượt chính sách được lưu riêng qua `POST /api/chat/preset`.

Việc ghi lịch sử dùng `PHIEN_CHAT` và `TIN_NHAN_CHAT`. Backend tìm phiên đang hoạt động của khách; nếu chưa có thì tạo phiên. Hai tin nhắn được ghi trong transaction rồi commit. Nếu không lưu được, API trả 503 dù phần trả lời AI có thể đã được tạo.

`GET /history` truy vấn các tin nhắn thuộc khách hàng JWT hiện tại. Frontend sau đó chỉ giữ phiên có `MaPhien` cuối cùng để hiển thị.

## 6. Dịch vụ AI: truy vấn SQL và tạo câu trả lời

### 6.1 Lấy dữ liệu sản phẩm

`fetchProductsFromDb()` truy vấn `SAN_PHAM`, nối `LOAI_CON`/`LOAI_CHA`, và cộng số lượng từ `CUAHANG_SANPHAM`. Các trường dùng gồm mã/tên/giá/đơn vị/kích thước/mô tả/danh mục/tồn kho. Kết quả được cache trong bộ nhớ 5 phút; câu hỏi tồn kho yêu cầu refresh để lấy dữ liệu mới hơn. Đây là cache theo tiến trình, không phải cache dùng chung giữa các server.

### 6.2 Tìm sản phẩm liên quan (retrieval kiểu từ khóa)

Đây là cách truy xuất đơn giản dựa trên chuẩn hóa văn bản, không phải vector database hay embedding. Mã bỏ dấu tiếng Việt, chuyển chữ thường, tách từ và bỏ stop-word. Mỗi sản phẩm được chấm điểm: từ xuất hiện trong tên có trọng số cao hơn danh mục, danh mục cao hơn mô tả; chọn tối đa 15 kết quả cho câu hỏi thông thường. Nếu không tìm thấy sản phẩm khớp thì không chủ động nhét danh sách sản phẩm ngẫu nhiên vào prompt.

Các câu hỏi danh mục và câu hỏi nối tiếp được bổ sung logic riêng. Ví dụ, câu hỏi dạng “còn hàng không” có thể tìm tên sản phẩm trong lịch sử gần nhất. Nếu hỏi tồn kho mà chưa xác định được duy nhất sản phẩm, backend yêu cầu khách nêu tên cụ thể.

### 6.3 Xử lý số liệu tồn kho

Tồn kho một sản phẩm được trả trực tiếp từ dữ liệu SQL đã lấy. Câu hỏi sản phẩm tồn nhiều/ít nhất được so sánh ở backend, rồi prompt yêu cầu Gemini chỉ diễn đạt kết quả SQL. Tồn kho âm được quy về 0. Điều này giúp số lượng không phụ thuộc vào phép suy đoán ngôn ngữ của mô hình, nhưng độ chính xác vẫn phụ thuộc dữ liệu SQL và thời điểm đọc dữ liệu.

### 6.4 Lọc thông tin riêng tư và lịch sử

Trước khi tạo prompt, `removeCustomerDetails()` thay email, số điện thoại, một số mẫu địa chỉ, tên và mã đơn bằng nhãn ẩn; sau đó giới hạn mỗi chuỗi ở 500 ký tự. `sanitizeConversationHistory()` chỉ nhận `sender` là `user`/`bot`, lấy tối đa 20 mục gần nhất và lọc nội dung tương tự. Prompt gửi Gemini gồm lịch sử đã lọc, câu hỏi đã lọc và phần dữ liệu sản phẩm liên quan. Số tin thực tế gửi không vượt quá 20 vì frontend cũng đã giới hạn lịch sử ở mức này.

Đây là lọc dựa trên biểu thức mẫu, không thể bảo đảm nhận ra mọi cách viết thông tin định danh. Dữ liệu hội thoại gốc của người dùng đăng nhập vẫn được lưu trong SQL theo chức năng lịch sử; phần lọc chỉ áp dụng cho ngữ cảnh chuyển sang dịch vụ AI.

### 6.5 Prompt và Gemini

`generateBotReply()` lấy khóa `GEMINI_API_KEY` từ môi trường backend; khóa không có hoặc còn giá trị mẫu thì ném lỗi. Mã khởi tạo `GoogleGenAI`, xây prompt tiếng Việt với hướng dẫn không bịa giá/tồn kho và chỉ dựa trên dữ liệu SQL, rồi thử lần lượt hai model được khai báo trong `FAST_MODELS`. Mỗi lần gọi có timeout và cấu hình retry ngắn; phản hồi bị cắt tối đa 1.500 ký tự.

Mô hình tạo câu chữ tự nhiên, nhưng nội dung sản phẩm thực tế được cung cấp qua kết quả truy vấn SQL và logic backend. Mã hiện tại không dùng OpenAI, không có vector database, và không thực thi SQL do Gemini tự sinh.

## 7. FAQ nào lấy từ dữ liệu và FAQ nào viết cố định?

Năm FAQ backend nhận diện là menu, giá bánh kem, khuyến mãi, giao hàng và đặt bánh theo yêu cầu.

| FAQ | Nguồn câu trả lời hiện tại |
| --- | --- |
| Loại bánh/menu | Lấy sản phẩm đại diện theo nhóm lớn từ SQL. |
| Giá bánh sinh nhật/bánh kem | Lọc một số sản phẩm danh mục bánh kem từ SQL, sắp theo giá. |
| Khuyến mãi | Chuỗi kịch bản cố định trong `aiService.js`. |
| Giao hàng | Chuỗi kịch bản cố định trong `aiService.js`. |
| Đặt bánh theo yêu cầu | Chuỗi kịch bản cố định trong `aiService.js`. |

Do đó, giá và menu FAQ có liên hệ dữ liệu hiện có; khuyến mãi/giao hàng/dịch vụ đặt riêng không được truy vấn từ bảng chương trình hay bảng chính sách trong luồng này. Nút chính sách trên màn hình là luồng riêng phía frontend, sử dụng câu trả lời và lựa chọn được khai báo trong `POLICY_TOPICS`, không thuộc năm `faqId` backend. FAQ `answer` ở frontend và `getLocalMockResponse()` cũng chứa các câu kịch bản dự phòng khác nhau, nhưng với `isLiveApi: true` chúng không phải tuyến trả lời trực tiếp thông thường.

## 8. Fallback và các trường hợp lỗi

Có nhiều lớp dự phòng:

- Nếu Gemini lỗi/không cấu hình khóa, controller thử trả lời từ khóa bằng `getLocalFallbackReply()`.
- Trong dịch vụ AI, các lỗi được phân loại là quá tải/timeout có thể trả thông báo AI bận; các lỗi khác sau khi thử cả hai model đi tới local fallback.
- Nếu request từ trình duyệt lỗi, giao diện hiện `AI_UNAVAILABLE_REPLY`.
- FAQ vẫn đi qua controller và có thể gặp lỗi truy vấn SQL; khi đó cũng được đưa về local fallback dựa trên câu hỏi.

Fallback là câu trả lời mẫu theo từ khóa, không xác thực giá/tồn kho từ SQL. Vì vậy câu trả lời dự phòng có thể khác dữ liệu thật hoặc khác nội dung FAQ lấy từ DB; người đọc nên coi đây là phương án hỗ trợ khi lỗi, không phải dữ liệu thời gian thực.

## 9. Giới hạn và điểm cần hiểu đúng

- “AI” ở đây là Gemini qua API phía server, kèm truy xuất dữ liệu SQL có chọn lọc; không phải chatbot chỉ dùng cơ sở tri thức tĩnh, cũng không phải hệ RAG vector.
- Chat tự do có dữ liệu sản phẩm SQL làm ngữ cảnh. Câu khuyến mãi/giao hàng/đặt riêng FAQ đang viết cố định trong code; chưa thấy truy vấn bảng khuyến mãi/chính sách ở `aiService.js`.
- Khách vãng lai có thể chat nhưng không lưu trong `PHIEN_CHAT`/`TIN_NHAN_CHAT`. Tài khoản đăng nhập lưu lịch sử SQL; client tải rồi hiển thị phiên cuối cùng.
- `sessionId` tạo ở trình duyệt không được gửi trong payload hiện tại; backend quyết định phiên theo khách hàng đăng nhập.
- Rate limit là bộ nhớ tiến trình, không phân tán.
- Widget hiện được nạp từ `index.html`; các trang khác chưa thấy nhúng trong HTML hiện tại.
- Dữ liệu giá/tồn kho phụ thuộc SQL. Nếu DB cũ hoặc cập nhật chậm, câu trả lời lấy dữ liệu đó cũng cũ.
- Fallback chứa một số thông tin cố định; cần phân biệt với dữ liệu đã truy vấn.
- `AI_SQL_INTEGRATION_GUIDE.md` là tài liệu hướng dẫn/mẫu tích hợp, không phải nguồn xác định luồng đang chạy. Nó mô tả mẫu MySQL và payload có `sessionId`/`timestamp`; mã đang dùng SQL Server, chỉ gửi `message`, `history`, đôi khi `faqId`. Khi tìm hiểu trạng thái thật, ưu tiên code runtime đã nêu ở trên.

## 10. Ví dụ đọc luồng thực tế

### Ví dụ A: người dùng hỏi giá một bánh cụ thể

1. Trình duyệt ghi bubble câu hỏi, chọn tối đa 20 tin nhắn trước đó và `POST /api/chat`.
2. `chatController.sendMessage()` xác thực độ dài, không khớp FAQ thì gọi `generateBotReply()`.
3. `aiService` ẩn thông tin cá nhân, đọc dữ liệu sản phẩm SQL (cache hoặc refresh tùy câu hỏi), xếp hạng sản phẩm khớp tên/danh mục/mô tả.
4. Nếu dữ liệu liên quan có giá, prompt đưa giá đó cho Gemini; Gemini soạn câu trả lời theo hướng dẫn không tự bịa.
5. Controller trả `{ success: true, data: { reply, isSaved } }`; `isSaved` chỉ true khi có người dùng đăng nhập và ghi DB thành công.

### Ví dụ B: bấm FAQ khuyến mãi

1. Frontend gửi nội dung câu FAQ cùng `faqId: "faq-promo"`.
2. Controller kiểm tra ID thuộc danh sách cho phép.
3. `generateSuggestedReply()` trả chuỗi khuyến mãi viết cố định; không gọi Gemini và không đọc bảng khuyến mãi SQL.
4. Nếu đã đăng nhập, câu hỏi/câu trả lời vẫn được lưu như cặp tin nhắn bình thường.

### Ví dụ C: khách vãng lai hỏi tồn kho

1. Không có token thì `optionalAuth` gắn `req.user = null`.
2. Backend lấy dữ liệu tồn kho SQL mới, cố xác định sản phẩm từ câu hỏi hoặc lịch sử gửi lên.
3. Nếu nhận ra duy nhất sản phẩm thì trả số lượng SQL; nếu mơ hồ thì hỏi lại tên sản phẩm.
4. API trả `isSaved: false`; lịch sử chỉ nằm trong `sessionStorage` tab hiện tại.

## 11. Kết luận

ChatBot hiện có kiến trúc frontend/backend tương đối rõ: widget xử lý tương tác, Express bảo vệ endpoint và điều phối, dịch vụ AI làm truy xuất SQL + gọi Gemini, controller quản lý câu trả lời và lịch sử. Chức năng dữ liệu động rõ nhất là tư vấn sản phẩm/giá/tồn kho dựa trên SQL. Nút chính sách và câu hỏi khớp chính sách được xử lý bằng nội dung cố định ở frontend; các FAQ khác dùng nhánh FAQ backend, Gemini hoặc fallback tùy loại câu hỏi và tình trạng dịch vụ. Khi đánh giá độ đúng của một câu trả lời, cần xác định đúng nhánh xử lý đó.

## 12. Các cập nhật gần đây về chatbot

Các thay đổi dưới đây đã được thực hiện trong mã nguồn, không chỉ là đề xuất:

| Thay đổi | Nơi sửa | Kết quả |
| --- | --- | --- |
| Tự kết thúc phiên chat không hoạt động | `backend/services/chatSessionScheduler.js`, được gọi từ `backend/server.js` | Khi backend khởi động, tác vụ chạy một lần rồi kiểm tra mỗi phút. Phiên có trạng thái `Đang hoạt động` và không có tin nhắn mới ít nhất 30 phút được đặt `TrangThai = N'Đã kết thúc'` và `ThoiGianKetThuc = SYSDATETIME()`. Mốc hoạt động là `MAX(TIN_NHAN_CHAT.ThoiGianGui)`; nếu chưa có tin nhắn thì dùng `PHIEN_CHAT.ThoiGianBatDau`. |
| Hiển thị giờ đúng theo giờ lưu trong SQL | `chatbot.js`, phương thức `formatStoredTime()` được dùng khi khôi phục lịch sử | Trước đây trình duyệt chuyển chuỗi thời gian API thành `Date` rồi hiển thị theo múi giờ máy, khiến giờ trong SQL như 22:16 có thể thành 05:16 hôm sau. Giờ lịch sử giữ phần giờ/phút trong giá trị SQL trả về. Tin mới trong tab vẫn lấy giờ từ đồng hồ trình duyệt. |

### Hành vi cần nhớ về tác vụ phiên

- Tác vụ không đóng phiên chỉ vì người dùng đóng cửa sổ chat, đăng xuất hay tắt trình duyệt. Nó đóng dựa trên thời gian không có tin nhắn.
- Tác vụ chạy trong tiến trình backend. Nếu backend tắt, lịch kiểm tra cũng dừng; khi backend chạy lại, nó kiểm tra ngay và cập nhật phiên đã quá hạn.
- Vì tác vụ kiểm tra mỗi phút, phiên thường được đóng sau khi đủ 30 phút và ở lượt kiểm tra kế tiếp; thời điểm kết thúc là lúc SQL chạy câu cập nhật, không phải thời điểm chính xác tin nhắn cuối + 30 phút.
- Tác vụ chỉ quản lý các phiên được ghi trong SQL. Khách vãng lai hiện không có phiên SQL để tác vụ đóng.
- Phần hiển thị giờ giả định giờ trong `DATETIME2` của SQL là giờ muốn cho người dùng xem. `DATETIME2` không tự lưu múi giờ; môi trường triển khai nên thống nhất giờ SQL, backend và trình duyệt để tránh lệch giữa các máy.

## 13. Học chức năng để tự giải thích

### 13.1 Hình dung hệ thống bằng bốn vai trò

1. **Giao diện (`chatbot.js`, `chatbot.css`)** là nơi khách nhập câu hỏi, xem FAQ và nhận bubble trả lời. JavaScript không tự truy cập SQL Server; nó gửi HTTP request tới backend.
2. **Router (`backend/routes/chat.js`)** là cửa vào API. Nó áp dụng giới hạn request, xác thực tùy chọn cho gửi tin và xác thực bắt buộc khi xem lịch sử.
3. **Controller (`backend/controllers/chatController.js`)** là điều phối viên: kiểm tra dữ liệu, chọn FAQ hay AI, gọi dịch vụ trả lời, lưu lịch sử nếu đủ điều kiện rồi trả JSON về giao diện.
4. **Dịch vụ (`backend/services/aiService.js`) và SQL Server** cung cấp dữ liệu sản phẩm/tồn kho cho câu trả lời tự do; Gemini giúp diễn đạt câu trả lời. SQL Server cũng lưu lịch sử chat của khách đã đăng nhập.

Cách nhớ ngắn: **giao diện nhận câu hỏi → API kiểm tra và điều phối → dữ liệu/AI tạo câu trả lời → controller lưu nếu đăng nhập → giao diện hiển thị**.

### 13.2 Điều gì xảy ra khi khách gửi một tin?

1. `chatbot.js` thêm câu khách vào giao diện và gửi `message` cùng tối đa 20 tin nhắn lịch sử trước đó. Nếu khách bấm một trong năm FAQ backend, request có thêm `faqId`. Riêng nút `Chính sách của cửa hàng?` và các câu hỏi chính sách được xử lý trước ở trình duyệt, hiển thị năm lựa chọn chính sách, rồi lưu qua `/api/chat/preset` khi có đăng nhập. Nếu có token đăng nhập, token được gửi trong header `Authorization`.
2. `chatRateLimiter` giới hạn tối đa 20 request mỗi IP trong một cửa sổ 60 giây. Đây là giới hạn trong bộ nhớ của một tiến trình Node.
3. `optionalAuth` cho phép cả khách chưa đăng nhập gửi câu hỏi. Token hợp lệ giúp backend nhận diện tài khoản; không có token thì vẫn tiếp tục như khách vãng lai.
4. `sendMessage()` từ chối câu rỗng hoặc dài hơn 500 ký tự. Nếu câu khớp FAQ đã biết, backend dùng nhánh FAQ. Nếu không, backend gọi `generateBotReply()`.
5. Nhánh AI có thể đọc sản phẩm, giá và tồn kho từ SQL, lọc thông tin cá nhân trong nội dung chuyển cho AI, rồi gọi Gemini để tạo câu chữ. Nếu có sự cố, các lớp fallback có thể trả lời theo mẫu.
6. Nếu có tài khoản, controller tìm phiên đang hoạt động của khách; không có thì tạo phiên. Câu của khách và câu trả lời bot được ghi vào `TIN_NHAN_CHAT` trong cùng transaction. Nếu là khách vãng lai, câu trả lời vẫn được trả nhưng không tạo phiên hoặc tin nhắn trong SQL.
7. API gửi JSON về trình duyệt; giao diện hiển thị câu trả lời và lưu bản tạm của lịch sử trong `sessionStorage`.

### 13.3 “Phiên chat” khác “cửa sổ chat” như thế nào?

- **Cửa sổ chat** là phần giao diện có nút mở/đóng. Đóng cửa sổ chỉ ẩn widget; nó không trực tiếp đổi trạng thái bản ghi SQL.
- **Phiên chat** là bản ghi trong `PHIEN_CHAT`, gắn với khách đã đăng nhập. Bảng này có mã phiên, mã khách, thời gian bắt đầu, thời gian kết thúc và trạng thái.
- **Tin nhắn** là từng dòng trong `TIN_NHAN_CHAT`, gắn với `MaPhien`. Với mỗi lần gửi thành công của tài khoản, code hiện lưu hai dòng: tin khách và phản hồi chatbot.
- Việc bắt đầu ghi phiên hiện gắn với tin nhắn đầu tiên được lưu, không phải thao tác mở widget. Phiên khách vãng lai chỉ nằm ở trạng thái phía trình duyệt, không được lưu vào hai bảng chat.

### 13.4 Phiên được tạo, dùng lại và kết thúc ra sao?

```text
Tài khoản gửi tin
       │
       ├─ có phiên SQL đang hoạt động ──> lưu cặp tin nhắn vào phiên đó
       │
       └─ chưa có phiên đang hoạt động ──> tạo PHIEN_CHAT rồi lưu cặp tin nhắn

Không có tin nhắn mới đủ 30 phút
       └─ tác vụ định kỳ đặt trạng thái Đã kết thúc và ghi ThoiGianKetThuc
```

Điểm quan trọng: logic gửi tin hiện chọn phiên theo trạng thái đang hoạt động. Tác vụ nền là phần mới thêm để chuyển phiên cũ sang trạng thái kết thúc sau thời gian không hoạt động; nó không dựa vào nút “đóng chat”. Khi người dùng quay lại sau khi phiên đã kết thúc, lần gửi tiếp theo sẽ không tìm thấy phiên đang hoạt động và luồng hiện có sẽ tạo phiên khác.

### 13.5 Ba câu hỏi thường gặp khi trình bày

**“Chatbot có phải lúc nào cũng dùng AI không?”**  
Không. Năm FAQ backend đã biết có thể trả lời theo hàm riêng; một số FAQ lấy menu/giá từ SQL, còn nội dung khuyến mãi/giao hàng/đặt bánh trong code là văn bản cố định. Chính sách được xử lý riêng ở frontend bằng các chủ đề cố định. Câu hỏi tự do mới thường đi qua dịch vụ Gemini. Khi AI lỗi, hệ thống có thể dùng fallback.

**“Khách có được lưu lịch sử không?”**  
Khách vãng lai vẫn chat được nhưng không lưu lịch sử vào SQL. Tài khoản đăng nhập được lưu lịch sử trong `PHIEN_CHAT` và `TIN_NHAN_CHAT`; endpoint xem lịch sử yêu cầu JWT. Trình duyệt còn giữ bản tạm trong `sessionStorage` của tab.

**“Phiên kết thúc chính xác lúc nào?”**  
Khi tin nhắn cuối đã cũ ít nhất 30 phút, tác vụ sẽ kết thúc phiên ở lần chạy kế tiếp. Tác vụ kiểm tra mỗi phút và chạy khi backend đang hoạt động; lúc backend tắt thì không chạy, nhưng khi khởi động lại sẽ kiểm tra ngay.

**“Tại sao giờ trong lịch sử khác giờ ở SQL?”**  
SQL `DATETIME2` không mang thông tin múi giờ. Trước đây JavaScript chuyển nó thành thời điểm rồi định dạng theo múi giờ trình duyệt, có thể cộng thêm bảy tiếng. `formatStoredTime()` hiện giữ phần giờ/phút từ giá trị SQL API trả về. Cách này phù hợp khi đồng hồ SQL đang lưu giờ địa phương mong muốn; nếu server lưu UTC thì nên chuẩn hóa quy ước UTC và chuyển sang giờ Việt Nam ở giao diện.

### 13.6 Bài nói mẫu khoảng một phút

> “Chatbot Fresh Garden là widget JavaScript ở giao diện, gửi câu hỏi đến API Node.js. Backend kiểm tra câu hỏi, giới hạn tần suất và nhận diện tài khoản nếu khách đăng nhập. Với câu hỏi FAQ, hệ thống có thể trả lời theo kịch bản; với câu hỏi tự do, dịch vụ AI lấy dữ liệu sản phẩm liên quan từ SQL rồi nhờ Gemini diễn đạt. Khách đăng nhập có lịch sử được lưu trong SQL theo từng phiên; khách vãng lai vẫn sử dụng được nhưng lịch sử không lưu ở cơ sở dữ liệu. Gần đây hệ thống được bổ sung tác vụ kiểm tra mỗi phút để kết thúc phiên đăng nhập đã không có tin nhắn trong 30 phút, và sửa phần hiển thị giờ lịch sử để không bị trình duyệt cộng thêm bảy tiếng. Đóng cửa sổ chat không đồng nghĩa kết thúc phiên; phiên được kết thúc bởi tác vụ nền.”

### 13.7 Sơ đồ ghi nhớ

```text
Khách → chatbot.js → POST /api/chat → routes/chat.js → chatController.js
                                                   ├─ FAQ → câu trả lời theo hàm FAQ
                                                   └─ câu tự do → aiService → SQL + Gemini
                                                              ↓
Tài khoản đăng nhập → PHIEN_CHAT + TIN_NHAN_CHAT ← phản hồi bot
Khách vãng lai ────────────────────────────────→ không lưu SQL

Scheduler (backend chạy)
  └─ mỗi phút: phiên đang hoạt động + tin cuối cũ ≥ 30 phút
       → TrangThai = Đã kết thúc, ghi ThoiGianKetThuc
```
