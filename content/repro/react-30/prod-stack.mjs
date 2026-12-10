// File con của run.mjs (kịch bản L). run.mjs chạy file này với NODE_ENV=production
// để React và react-dom nạp bản production, rồi đọc componentStack mà onCaughtError nhận.
// Component được đặt tên "a" như sau khi minify, và gán displayName = 'Chart'.
// In một dòng JSON: { env, hasA, hasChart, hasLocation, stack }.
import { JSDOM, VirtualConsole } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  virtualConsole: new VirtualConsole(),
});
globalThis.window = dom.window;
globalThis.document = dom.window.document;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { flushSync } = await import('react-dom');
const h = React.createElement;
console.error = () => {};

class Boundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    return this.state.error ? h('i') : this.props.children;
  }
}

const a = function () {
  throw new Error('chart: dữ liệu null');
};
Object.defineProperty(a, 'name', { value: 'a' });
a.displayName = 'Chart';

let stack = '';
const container = document.createElement('div');
document.body.appendChild(container);
const root = createRoot(container, {
  onCaughtError: (_error, info) => {
    stack = info.componentStack;
  },
});
flushSync(() => root.render(h(Boundary, null, h(a))));
await new Promise((r) => setTimeout(r, 20));

const lines = stack.split('\n').filter((l) => l.trim());
console.log(
  JSON.stringify({
    env: process.env.NODE_ENV,
    hasA: /\bat a\b/.test(lines[0] ?? ''),
    hasChart: /\bChart\b/.test(stack),
    hasLocation: lines.length > 0 && lines.every((l) => /:\d+:\d+\)?\s*$/.test(l)),
    stack,
  }),
);
process.exit(0);
