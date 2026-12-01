# Phân tích ChatBot AI hiện có của Fresh Garden

> Tài liệu này được lập bằng cách đọc mã nguồn trong workspace. Không có mã nguồn hay cấu hình hệ thống nào được chỉnh sửa. Nội dung mô tả những gì mã hiện tại thể hiện; các giá trị chính sách viết sẵn trong code không được xác nhận là chính sách đang áp dụng ngoài đời.

## 1. Tóm tắt nhanh

ChatBot hiện tại là widget JavaScript chạy trên trình duyệt, gọi API Node.js/Express tại `/api/chat`. Backend dùng SQL Server để lấy danh sách sản phẩm, danh mục, giá và tồn kho; sau đó tạo ngữ cảnh cho Google Gemini để trả lời câu hỏi tự do. Một số câu hỏi FAQ được backend trả lời bằng kịch bản cố định, không gọi Gemini. Nếu xử lý AI gặp lỗi thì backend dùng bộ trả lời dự phòng theo từ khóa. Với tài khoản đăng nhập, backend lưu cặp tin nhắn khách hàng và chatbot vào SQL; khách vãng lai không được lưu vào các bảng chat. Lịch sử tạm trong tab được lưu ở `sessionStorage`.

Luồng tổng quát:

```text
index.html + chatbot.js
  ├─ câu hỏi tự do ──POST /api/chat──> routes/chat.js
  │                                      └─ chatController.js
  │                                           ├─ FAQ cố định hoặc aiService.js
  │                                           │    ├─ SQL Server: sản phẩm/giá/tồn kho
  │                                           │    └─ Gemini: sinh câu trả lời
  │                                           └─ lưu lịch sử nếu đã đăng nhập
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

Vì `isLiveApi` là `true`, câu hỏi tự do đi qua backend. `getLocalMockResponse()` và `mockTypingDelay` vẫn nằm trong file nhưng không phải đường trả lời thông thường khi cấu hình này giữ nguyên. `FAQ_KNOWLEDGE_BASE` cung cấp nội dung/câu hỏi hiển thị ban đầu; khi người dùng bấm FAQ, trình duyệt gửi `faqId` để backend xử lý. Trường `answer` trong FAQ phía trình duyệt không phải câu trả lời được dùng trong luồng click hiện tại.

### 3.2 Khởi tạo widget và sự kiện

`FreshGardenChatbot` lấy các phần tử theo ID từ HTML, gắn sự kiện cho nút mở/đóng, gửi tin, phím Enter và Escape. Khi mở, chat focus ô nhập và cuộn xuống cuối; khi bot đang phản hồi thì nút gửi bị khóa. Gửi câu hỏi dài hơn 500 ký tự sẽ bị chặn cả ở giao diện lẫn backend.

Phương thức `renderWelcomeScreen()` tạo lời chào và năm nút FAQ. `handleFaqClick()` điền câu hỏi vào ô nhập rồi gọi `handleUserSubmit(faqId)`. Câu hỏi gõ tự do đi cùng đường gửi nhưng không có `faqId`.

### 3.3 Gửi request

Phần cốt lõi trong `queryBackendApi()` có dạng:

```js
const payload = {
  message,
  history: this.history.slice(0, -1).slice(-6).map(({ sender, text }) => ({ sender, text })),
};
if (faqId) payload.faqId = faqId;

const token = localStorage.getItem('fg_token');
if (token) headers.Authorization = `Bearer ${token}`;

const res = await fetch('/api/chat', {
  method: 'POST', headers, body: JSON.stringify(payload),
});
```

`slice(0, -1)` loại tin nhắn người dùng vừa thêm khỏi lịch sử gửi lên; `slice(-6)` chỉ giữ tối đa sáu mục gần nhất. Payload thực tế gửi `sender`/`text`, không gửi `time`. Mã frontend cũng tạo `fg_chat_session_id`, nhưng request chat hiện tại không đưa `sessionId` này lên backend; định danh phiên SQL do backend tự quản lý.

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

Trước khi tạo prompt, `removeCustomerDetails()` thay email, số điện thoại, một số mẫu địa chỉ, tên và mã đơn bằng nhãn ẩn; sau đó giới hạn chuỗi ở 500 ký tự. `sanitizeConversationHistory()` chỉ nhận `sender` là `user`/`bot`, lấy tối đa sáu mục, lọc nội dung tương tự và giới hạn từng mục 400 ký tự. Prompt gửi Gemini gồm lịch sử đã lọc, câu hỏi đã lọc và phần dữ liệu sản phẩm liên quan.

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

Do đó, giá và menu FAQ có liên hệ dữ liệu hiện có; khuyến mãi/giao hàng/dịch vụ đặt riêng không được truy vấn từ bảng chương trình hay bảng chính sách trong luồng này. FAQ `answer` ở frontend và `getLocalMockResponse()` cũng chứa các câu kịch bản dự phòng khác nhau, nhưng với `isLiveApi: true` chúng không phải tuyến trả lời trực tiếp thông thường.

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

1. Trình duyệt ghi bubble câu hỏi, chọn tối đa sáu mục lịch sử trước đó và `POST /api/chat`.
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

ChatBot hiện có kiến trúc frontend/backend tương đối rõ: widget xử lý tương tác, Express bảo vệ endpoint và điều phối, dịch vụ AI làm truy xuất SQL + gọi Gemini, controller quản lý câu trả lời và lịch sử. Chức năng dữ liệu động rõ nhất là tư vấn sản phẩm/giá/tồn kho dựa trên SQL. FAQ chính sách và dự phòng vẫn dựa vào văn bản cố định. Khi đánh giá độ đúng của một câu trả lời, cần biết nó thuộc nhánh Gemini có ngữ cảnh SQL, FAQ cố định hay local fallback.
