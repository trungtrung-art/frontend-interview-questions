// Bộ xử lý sự kiện vite:preloadError có chặn vòng reload.
// Trong ứng dụng thật: storage = window.sessionStorage, now = Date.now, reload = () => location.reload().
// sessionStorage còn giữ qua lần tải lại trong cùng tab, nên lần tải sau biết mình vừa reload vì lỗi chunk.

export function taoXuLyLoiChunk({ storage, now, reload, khoa = 'da-reload-vi-loi-chunk', cuaSoMs = 60_000 }) {
  return function xuLy(event) {
    const lanTruoc = Number(storage.getItem(khoa) ?? 0);
    if (now() - lanTruoc < cuaSoMs) {
      // Vừa reload vì lỗi chunk mà vẫn lỗi: không reload nữa.
      // Không gọi preventDefault, để lỗi gốc đi tiếp tới chỗ bắt lỗi (Error Boundary, banner "có bản mới").
      return 'de-loi-di-tiep';
    }
    storage.setItem(khoa, String(now()));
    event.preventDefault();
    reload();
    return 'reload';
  };
}

// Cách sửa "hiển nhiên": cứ lỗi là reload, đúng như ví dụ ngắn trong tài liệu Vite.
export function xuLyNgayTho(reload) {
  return function xuLy() {
    reload();
    return 'reload';
  };
}
