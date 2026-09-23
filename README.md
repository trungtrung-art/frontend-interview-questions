# Bộ Câu Hỏi Phỏng Vấn Frontend
## Từ Junior đến Senior/Lead

---

## 📋 Tổng Quan

Bộ tài liệu này tập hợp **200+ câu hỏi phỏng vấn** Frontend với đầy đủ đáp án và giải thích chi tiết, được thiết kế cho các vị trí từ Junior đến Senior/Lead.

> **Trang ôn luyện:** mở [docs/index.html](./docs/index.html) — đọc 133 câu lý thuyết, làm 221 câu trắc nghiệm có chấm điểm, tự chấm ba mức và ghi chú riêng từng câu. Một file HTML tự chứa, bấm đúp là chạy, không cần mạng.
>
> **Bắt đầu từ đây:** [PLAYBOOK.md](./PLAYBOOK.md) — lộ trình ôn theo quỹ thời gian còn lại, bản đồ chủ đề trỏ thẳng tới 133 câu trong giáo án, khung trả lời cho 6 dạng câu hỏi, 18 bẫy hay trượt, và checklist ngày phỏng vấn.

### Đặc điểm:
- ✅ Câu hỏi trắc nghiệm với 4 lựa chọn
- ✅ Đáp án chi tiết với giải thích
- ✅ Code examples thực tế
- ✅ Đường dẫn tham khảo official documentation
- ✅ Phân chia theo level: Junior → Middle → Senior

---

## 📚 Danh Sách Files

| # | File | Nội Dung | Số Câu Hỏi |
|---|------|----------|------------|
| 01 | [01-javascript-questions.md](./01-javascript-questions.md) | JavaScript từ cơ bản đến nâng cao | 30 |
| 02 | [02-reactjs-questions.md](./02-reactjs-questions.md) | React hooks, patterns, performance | 35 |
| 03 | [03-performance-optimization.md](./03-performance-optimization.md) | Web Vitals, optimization techniques | 30 |
| 04 | [04-problem-solving-system-design.md](./04-problem-solving-system-design.md) | System design, architecture, quy mô tổ chức | 45 |
| 05 | [05-behavioral-experience.md](./05-behavioral-experience.md) | Soft skills, STAR method, leadership, thang chấm | 20 |
| 06 | [06-typescript-questions.md](./06-typescript-questions.md) | Types, generics, React + TS | 35 |
| 07 | [07-html-css-advanced.md](./07-html-css-advanced.md) | Accessibility, Flexbox, Grid, Modern CSS | 35 |
| 08 | [08-testing-best-practices.md](./08-testing-best-practices.md) | Testing strategies, React Testing Library | 35 |
| 09 | [09-algorithms.md](./09-algorithms.md) | Bảng tra cứu 49 thuật toán theo 10 nhóm | — |
| 10 | [che-do-hong/](./che-do-hong/) | Câu hỏi theo chế độ hỏng trong production | 12 |

**Tổng cộng: 277 câu hỏi** — 245 câu trắc nghiệm có chấm điểm, 20 câu behavioral và 12 câu chế độ hỏng

### Giáo án lý thuyết

| # | File | Nội Dung |
|---|------|----------|
| 00 | [ly-thuyet/01-giao-an-4-ngay-phong-van-frontend.md](./ly-thuyet/01-giao-an-4-ngay-phong-van-frontend.md) | Mục lục giáo án lý thuyết theo chủ đề |
| 01 | [ly-thuyet/01-javascript-tong-quan.md](./ly-thuyet/01-javascript-tong-quan.md) | Kiến thức tổng quan JavaScript |
| 02 | [ly-thuyet/02-reactjs-tong-quan.md](./ly-thuyet/02-reactjs-tong-quan.md) | Kiến thức tổng quan ReactJS |
| 03 | [ly-thuyet/03-state-management-context-redux.md](./ly-thuyet/03-state-management-context-redux.md) | Context, Redux và Global State |
| 04 | [ly-thuyet/04-phu-luc-cau-hoi.md](./ly-thuyet/04-phu-luc-cau-hoi.md) | Phụ lục câu hỏi: Security, UI/UX, JS Senior, System Design, Testing, Behavioral |

---

## 🎯 Hướng Dẫn Sử Dụng

### Cho Ứng Viên:

1. **Đánh giá level hiện tại:**
   - Làm thử phần Junior trước
   - Nếu đúng > 80%, tiếp tục Middle
   - Nếu đúng > 70% Middle, tiếp tục Senior

2. **Cách học hiệu quả:**
   ```
   1. Đọc câu hỏi → Tự trả lời
   2. Check đáp án → So sánh
   3. Đọc giải thích → Hiểu why
   4. Follow link tham khảo → Deep dive
   5. Code thử → Practice
   ```

3. **Tập trung theo vị trí:**
   - **Junior:** JS basics, React basics, HTML/CSS
   - **Middle:** TypeScript, Testing, Performance basics
   - **Senior:** System Design, Architecture, Leadership

### Cho Interviewer:

1. Chọn câu hỏi theo level position
2. Mix giữa các categories
3. Follow up với "tại sao" và "làm sao"
4. Đánh giá cách giải thích, không chỉ đáp án đúng

---

## 📊 Phân Bố Theo Level

```
┌─────────────────────────────────────────────────┐
│                    SENIOR                        │
│  System Design, Architecture, Leadership         │
│  Advanced Performance, Security                  │
├─────────────────────────────────────────────────┤
│                    MIDDLE                        │
│  TypeScript, Testing, React Advanced             │
│  Performance Basics, State Management            │
├─────────────────────────────────────────────────┤
│                    JUNIOR                        │
│  JavaScript Basics, React Hooks                  │
│  HTML/CSS, DOM Manipulation                      │
└─────────────────────────────────────────────────┘
```

---

## 🔑 Key Topics Covered

### JavaScript (File 01)
- Closures, Hoisting, Scope
- Promises, Async/Await, Event Loop
- Prototypes, Classes
- ES6+ Features
- Memory Management

### ReactJS (File 02)
- Hooks (useState, useEffect, useMemo, useCallback)
- Component Patterns
- State Management
- Performance Optimization
- Server Components, Suspense

### Performance (File 03)
- Core Web Vitals (LCP, FID, CLS)
- Bundle Optimization
- Rendering Performance
- Caching Strategies
- Monitoring

### System Design (File 04)
- Frontend Architecture
- Micro-frontends
- Design Patterns
- Problem Solving
- Real-time Systems

### Behavioral (File 05)
- STAR Method
- Conflict Resolution
- Leadership Scenarios
- Technical Decisions
- Team Management

### TypeScript (File 06)
- Basic to Advanced Types
- Generics
- Type Manipulation
- Utility Types
- React + TypeScript

### HTML/CSS (File 07)
- Semantic HTML
- Accessibility (WCAG)
- Flexbox & Grid
- CSS Architecture
- Modern CSS Features

### Testing (File 08)
- Testing Pyramid
- React Testing Library
- E2E Testing
- Test Patterns
- Best Practices

---

## 💡 Tips Phỏng Vấn Senior

### Technical:
1. **Không chỉ biết "what" mà cả "why" và "when"**
2. **Trade-offs:** Mọi decision đều có pros/cons
3. **Experience-based:** Dùng ví dụ thực tế từ projects
4. **System thinking:** Nhìn vấn đề tổng thể

### Behavioral:
1. **STAR method:** Situation, Task, Action, Result
2. **Ownership:** Show leadership even without title
3. **Growth mindset:** Học từ failures
4. **Communication:** Giải thích complex concepts đơn giản

### Questions to Ask:
- "What does success look like for this role?"
- "What are the biggest technical challenges?"
- "How does the team handle technical debt?"
- "What's the code review process?"

---

## 📖 Tài Liệu Tham Khảo Chính

### Official Documentation:
- [MDN Web Docs](https://developer.mozilla.org/)
- [React Documentation](https://react.dev/)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)
- [web.dev](https://web.dev/)

### Books:
- "You Don't Know JS" by Kyle Simpson
- "The Staff Engineer's Path" by Tanya Reilly
- "Designing Data-Intensive Applications" by Martin Kleppmann

### Courses:
- [Frontend Masters](https://frontendmasters.com/)
- [Testing JavaScript](https://testingjavascript.com/)
- [Total TypeScript](https://www.totaltypescript.com/)

---

## 🛠 Trang Ôn Luyện

[docs/index.html](./docs/index.html) là trang web tự chứa được sinh ra từ chính các file markdown trong repo.

### Dùng

- **Trên máy:** bấm đúp `docs/index.html`. Không cần server, không cần mạng.
  Đừng mở `tools/app.template.html` — đó là file mẫu, chỗ chứa dữ liệu còn để trống nên
  trang sẽ hiện khung mà không có câu hỏi nào.
- **Trên điện thoại:** bật GitHub Pages cho repo (Settings → Pages → Source: `main`, Folder: `/docs`), rồi mở link Pages.

### Sinh lại sau khi sửa nội dung

```bash
node build.mjs
```

Script đọc `ly-thuyet/`, `PLAYBOOK.md`, `09-algorithms.md` và các file trắc nghiệm rồi ghi đè `docs/index.html`.
**Đừng sửa trực tiếp `docs/index.html`** — chạy build là mất hết. Sửa file markdown, rồi build lại.

### Dữ liệu cá nhân

Ghi chú, tiến độ và kết quả trắc nghiệm nằm trong `localStorage` của trình duyệt — không đẩy lên đâu cả.
Để giữ lại lâu dài, nối trang với một file trong repo:

1. Mở `docs/index.html`, bấm nút hình mắt xích ở góc phải trên
2. Chọn `notes/ghi-chu.json`
3. Từ đó mỗi lần gõ ghi chú là file tự được cập nhật

```bash
node tools/notes-to-md.mjs            # sinh notes/GHI-CHU.md đọc được trên GitHub
git add notes/ && git commit -m "cập nhật ghi chú"
```

Cần Brave, Chrome hoặc Edge. Firefox và Safari chưa hỗ trợ ghi thẳng vào file — ở đó trang tự
chuyển sang nút xuất/nhập JSON thủ công. Xem thêm [notes/README.md](./notes/README.md).

### Kiểm thử

```bash
npm install                    # chỉ cần một lần, cài jsdom

npm run check                  # cấu trúc & chất lượng tối thiểu của che-do-hong/, không cần cài gì
npm run check:script-safety    # không cần cài gì
npm run e2e                    # cần đã `npm install`
```

`check:script-safety` soi các chuỗi `<script`, `</script` và `<!--` còn sót trong khối
`<script>`. Nội dung nhúng có đủ cả ba (code ví dụ dạy về `defer`, `async`, XSS), mà chỉ cần
một chuỗi lọt là trình duyệt đóng thẻ sai chỗ và đổ nửa file ra màn hình thành chữ.
`build.mjs` cũng tự chạy phép kiểm này và từ chối ghi file nếu có chuỗi lọt.

`check` soi `che-do-hong/`: đủ 9 mục đúng thứ tự, định danh không trùng, độ dài tối thiểu,
và mọi link trong "Nối với" trỏ tới định danh có thật.

Mở trang bằng DOM thật, bấm qua từng chế độ, làm thử một câu trắc nghiệm và viết một ghi chú,
rồi đối chiếu kết quả trên DOM lẫn trong `localStorage`. Nên chạy sau mỗi lần `node build.mjs`.

### Cấu trúc

| Đường dẫn | Vai trò |
|---|---|
| `build.mjs` | Script sinh trang |
| `tools/app.template.html` | Khung trang: HTML, CSS, JS |
| `tools/vendor/` | marked và highlight.js nhúng sẵn |
| `tools/e2e.mjs` | Kiểm thử trang đã build bằng DOM thật |
| `tools/check-script-safety.mjs` | Soi chuỗi làm đóng thẻ `<script>` sớm |
| `tools/check-che-do-hong.mjs` | Kiểm cấu trúc & chất lượng tối thiểu của `che-do-hong/` |
| `tools/notes-to-md.mjs` | Sinh `notes/GHI-CHU.md` từ ghi chú |
| `che-do-hong/` | Nguồn câu hỏi chế độ hỏng, gộp vào trang qua `build.mjs` |
| `notes/` | Ghi chú và tiến độ cá nhân |
| `docs/index.html` | Kết quả, được commit để GitHub Pages phục vụ |

Mã nguồn viết bằng cú pháp ES6+ (arrow function, template literal, destructuring, spread,
optional chaining). Trang **không** dùng `<script type="module">` vì module ES bị chặn CORS
khi mở bằng `file://` — dùng module thì bấm đúp file sẽ ra trang trắng.

---

## 🚀 Cách Đóng Góp

Nếu bạn muốn thêm câu hỏi hoặc sửa lỗi:

1. Fork repository
2. Thêm câu hỏi theo format có sẵn
3. Đảm bảo có đáp án và giải thích
4. Submit pull request

---

## 📝 Format Câu Hỏi

```markdown
## Câu X: [Tiêu đề ngắn gọn]
**[Mô tả câu hỏi]**

[Code example nếu có]

- A) [Option A]
- B) [Option B]
- C) [Option C]
- D) [Option D]

---

### Câu X: Đáp án [Letter]

**Giải thích:**
[Giải thích chi tiết tại sao đáp án này đúng]

[Code example minh họa]

**Tham khảo:** [Link documentation]
```

---

## ✨ Chúc Bạn Phỏng Vấn Thành Công!

> "The only way to do great work is to love what you do." - Steve Jobs

Nếu tài liệu này hữu ích, hãy star ⭐ và chia sẻ cho bạn bè!

---

*Cập nhật lần cuối: January 2025*
