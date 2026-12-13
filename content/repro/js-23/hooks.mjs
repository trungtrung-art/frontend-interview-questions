// Hook nạp module của Node, dùng riêng cho repro js-23.
// Cho phép import() một URL http://127.0.0.1 như trình duyệt: tải bằng fetch, gặp lỗi HTTP (404…) thì
// lần import đó bị reject. Mỗi "lần tải trang" mang một tham số ?tai=N, được truyền xuống mọi module con,
// để mỗi lần tải trang có module map riêng như một document mới của trình duyệt.

export async function resolve(specifier, context, nextResolve) {
  const parent = context.parentURL;
  if (specifier.startsWith('http://') || (parent && parent.startsWith('http://'))) {
    const url = new URL(specifier, parent);
    const tai = parent ? new URL(parent).searchParams.get('tai') : null;
    if (tai && !url.searchParams.has('tai')) url.searchParams.set('tai', tai);
    return { url: url.href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.startsWith('http://')) {
    const res = await fetch(url);
    if (!res.ok) {
      // Trình duyệt reject import() bằng TypeError khi gặp lỗi HTTP; ở đây mô phỏng giống vậy.
      throw new TypeError(`Không tải được module ${new URL(url).pathname} (HTTP ${res.status})`);
    }
    return { format: 'module', source: await res.text(), shortCircuit: true };
  }
  return nextLoad(url, context);
}
