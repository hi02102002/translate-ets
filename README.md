# Translate ETS — Chrome Extension (Google Translate + Dunno + AI Context & PDF Book Library)

Chrome Extension (Manifest V3) được xây dựng bằng **TypeScript + React + Vite + Tailwind CSS + shadcn/ui + Virtua**, kết hợp dịch nhanh khi bôi từ trên web và trình đọc & quản lý thư viện sách PDF chuyên sâu.

---

## Hình ảnh Demo Giao diện

### 1. Bảng dịch nổi trên trang (Google Translate + 4 Chế độ AI Ngữ cảnh + Từ điển Dunno)
![Bảng dịch nổi trên trang](docs/screenshots/demo-inpage-popover.png)

### 2. Thư viện Sách PDF & Trình đọc Tương tác (`IndexedDB` + `Virtua`)
![Thư viện Sách PDF](docs/screenshots/demo-pdf-library.png)

### 3. Trang Cấu hình AI (OpenAI-Compatible) & Từ điển Dunno
![Cấu hình AI & Từ điển](docs/screenshots/demo-options-ai.png)

---

## Tính năng nổi bật

1. **Bôi từ & Dịch nhanh trên mọi trang web (Shadow DOM Popover)**:
   - **Google Translate API**: Port từ [`matheuss/google-translate-api`](https://github.com/matheuss/google-translate-api) (`translate_a/single` + token generator `sM/TKK` + fallback `batchexecute` RPC & Google TTS).
   - **Từ điển Dunno (`api.dunno.ai`)**: Tự động tra từ đơn & cụm từ ngắn với phiên âm IPA Anh-Anh / Anh-Mỹ, từ loại, câu ví dụ song ngữ, từ đồng nghĩa, trái nghĩa và họ từ (`word_family`).
   - **AI Dịch & Phân tích theo Ngữ cảnh (OpenAI-Compatible)**:
     - Tự động trích xuất đoạn văn chứa từ đang bôi đen và tiêu đề trang/sách gửi cho AI (hỗ trợ SSE Streaming).
     - **4 Chế độ AI 1-click**: *Ngữ cảnh*, *Thuật ngữ / IT*, *Ngữ pháp*, *Tóm tắt*.
     - Hỗ trợ cấu hình `Base URL`, `Model`, `API Key` tùy ý (OpenAI, OpenRouter, Google Gemini, Groq, DeepSeek, Ollama Local...).
   - **Dịch song ngữ chèn trực tiếp dưới đoạn văn (`Alt + W`)** và **Bộ nhớ đệm thông minh (Smart LRU Cache)**.

2. **Thư viện Sách & Trình đọc PDF Tương tác (`pdfjs-dist` + `virtua`)**:
   - **Lưu trữ sách vĩnh viễn (`IndexedDB`)**: Tự động tạo ảnh bìa từ trang 1, nhớ trang đang đọc dở (`Trang X / Y`), phần trăm tiến độ và mức Zoom.
   - **Hiệu năng 60fps với `virtua` (`<VList>`)**: Virtualize cả danh sách trang PDF (600–1000+ trang) lẫn cây Mục lục (399+ mục).
   - **Mục lục đa cấp (Table of Contents), Đánh dấu trang & Lưu Highlight 4 màu kèm bản dịch**.
   - **Tìm kiếm toàn văn trong sách (`Ctrl + F`)** và **3 chế độ màu giấy đọc sách (`Sáng`, `Vàng ấm Sepia`, `Ban đêm Dark` — phím tắt `T`)**.

---

## Cài đặt nhanh từ GitHub Releases

1. Tải file **`translate-ets.zip`** ở mục [**Releases**](../../releases).
2. Giải nén file `translate-ets.zip` ra một thư mục trên máy.
3. Mở Chrome / Brave / Edge và truy cập: `chrome://extensions/`
4. Bật **Developer mode** (góc trên bên phải) $\rightarrow$ bấm **Load unpacked** $\rightarrow$ chọn thư mục vừa giải nén.

---

## Phát triển & Build từ Source Code

```bash
# Cài đặt dependencies
npm install

# Kiểm tra TypeScript & Build ra thư mục dist/
npm run build
```

Sau khi chạy `npm run build`, chọn **Load unpacked** vào thư mục `dist/` (hoặc thư mục gốc của dự án).
