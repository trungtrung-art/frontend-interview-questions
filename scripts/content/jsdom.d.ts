// jsdom 31 không kèm type và repo không cài @types/jsdom. Chỉ khai báo phần kiem-mermaid.ts dùng.
declare module 'jsdom' {
  export class JSDOM {
    constructor(html?: string);
    readonly window: Window & typeof globalThis;
  }
}
