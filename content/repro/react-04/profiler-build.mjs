// Phần phụ của repro react-04, được run.mjs gọi trong một tiến trình con.
// Render một <Profiler> bằng module truyền vào (react-dom/client hoặc react-dom/profiling)
// và in ra số lần onRender được gọi. NODE_ENV do tiến trình cha đặt, nên mỗi lần chạy
// nạp đúng một bản build của React (development, production hoặc profiling).
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;

const React = await import('react');
const { flushSync } = await import('react-dom');
const mod = process.argv[2];
const { createRoot } = await import(mod);

let onRenderCalls = 0;
const container = document.body.appendChild(document.createElement('div'));
const root = createRoot(container);

function Row({ n }) {
  return React.createElement('li', null, `Dòng ${n}`);
}

function App({ version }) {
  return React.createElement(
    React.Profiler,
    { id: 'ProductList', onRender: () => onRenderCalls++ },
    React.createElement(
      'ul',
      null,
      [1, 2, 3].map((n) => React.createElement(Row, { key: n, n: n + version })),
    ),
  );
}

flushSync(() => root.render(React.createElement(App, { version: 0 })));
flushSync(() => root.render(React.createElement(App, { version: 1 })));

const rendered = container.querySelectorAll('li').length;
console.log(JSON.stringify({ mod, env: process.env.NODE_ENV ?? 'development', onRenderCalls, rendered }));
