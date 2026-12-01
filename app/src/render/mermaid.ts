import type { MauSoDo } from './mermaid-theme';

export interface MermaidConfig {
  startOnLoad: boolean;
  securityLevel: 'strict';
  theme: 'default' | 'dark' | 'base';
  themeVariables?: MauSoDo;
}

/** Phần API của mermaid mà app dùng (để test truyền bản giả). */
export interface MermaidApi {
  initialize(config: MermaidConfig): void;
  render(id: string, text: string): Promise<{ svg: string }>;
}

export type MermaidLoader = () => Promise<MermaidApi>;

const loadMermaid: MermaidLoader = async () => (await import('mermaid')).default;

export interface MermaidOptions {
  /** Câu mở đầu thông báo lỗi, theo ngôn ngữ giao diện. */
  errorLabel: string;
  load?: MermaidLoader;
  /** Màu theo token (theme 'base'). Không truyền thì dùng theme 'default'/'dark' theo isDark() như đợt 1. */
  mau?: MauSoDo;
}

let seq = 0;
let queue: Promise<void> = Promise.resolve();

export function isDark(): boolean {
  const theme = document.documentElement.dataset.theme;
  if (theme === 'toi') return true;
  if (theme === 'sang') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

function showError(pre: HTMLElement, label: string, e: unknown): void {
  const box = document.createElement('div');
  box.className = 'mermaid-error';
  box.setAttribute('role', 'alert');
  const msg = document.createElement('p');
  msg.textContent = `${label}: ${e instanceof Error ? e.message : String(e)}`;
  const code = document.createElement('pre');
  code.textContent = pre.textContent ?? '';
  box.append(msg, code);
  pre.replaceWith(box);
}

async function drawAll(blocks: HTMLElement[], label: string, load: MermaidLoader, mau: MauSoDo | undefined): Promise<void> {
  const toi = mau ? mau.darkMode : isDark();
  let api: MermaidApi;
  try {
    api = await load();
    api.initialize(
      mau
        ? { startOnLoad: false, securityLevel: 'strict', theme: 'base', themeVariables: mau }
        : { startOnLoad: false, securityLevel: 'strict', theme: toi ? 'dark' : 'default' },
    );
  } catch (e) {
    for (const pre of blocks) showError(pre, label, e);
    return;
  }
  for (const pre of blocks) {
    if (!pre.isConnected) continue;
    const id = `mmd-${++seq}`;
    const nguon = pre.textContent ?? '';
    try {
      const { svg } = await api.render(id, nguon);
      // Khối đã bị khoiPhucMermaid thay hoặc trang đã đổi trong lúc vẽ: bỏ kết quả.
      if (!pre.isConnected) continue;
      const fig = document.createElement('div');
      fig.className = 'mermaid-svg';
      // Giữ mã nguồn và chế độ màu để vẽ lại khi đổi sáng/tối (khoiPhucMermaid).
      fig.dataset.nguon = nguon;
      fig.dataset.toi = String(toi);
      fig.innerHTML = svg;
      pre.replaceWith(fig);
    } catch (e) {
      // mermaid có thể để lại phần tử tạm trong <body> khi lỗi
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
      showError(pre, label, e);
    }
  }
}

/** Vẽ mọi pre.mermaid chưa xử lý trong root. Không bao giờ ném lỗi. Các lần gọi chạy nối tiếp. */
export function renderMermaid(root: HTMLElement, { errorLabel, load = loadMermaid, mau }: MermaidOptions): Promise<void> {
  const blocks = [...root.querySelectorAll<HTMLElement>('pre.mermaid:not([data-mermaid])')];
  if (blocks.length === 0) return Promise.resolve();
  // Ghi chế độ màu của lượt vẽ để khoiPhucMermaid nhận ra khối đang vẽ bằng màu cũ.
  const toi = String(mau ? mau.darkMode : isDark());
  for (const pre of blocks) {
    pre.dataset.mermaid = 'dang-ve';
    pre.dataset.toi = toi;
  }
  const run = queue.then(() => drawAll(blocks, errorLabel, load, mau));
  queue = run.catch(() => undefined);
  return queue;
}

/**
 * Đưa các sơ đồ đã vẽ (hoặc đang vẽ) bằng chế độ màu khác `toi` về lại <pre class="mermaid"> mới
 * để renderMermaid vẽ lại. Lượt vẽ cũ giữ tham chiếu tới pre đã tách khỏi DOM nên tự bỏ qua.
 * Trả về số khối đã đưa về.
 */
export function khoiPhucMermaid(root: HTMLElement, toi: boolean): number {
  let n = 0;
  const che = String(toi);
  for (const cu of root.querySelectorAll<HTMLElement>('.mermaid-svg[data-nguon], pre.mermaid[data-mermaid="dang-ve"]')) {
    if (cu.dataset.toi === che) continue;
    const pre = document.createElement('pre');
    pre.className = 'mermaid';
    pre.textContent = cu.matches('pre') ? (cu.textContent ?? '') : (cu.dataset.nguon ?? '');
    cu.replaceWith(pre);
    n++;
  }
  return n;
}
