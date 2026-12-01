import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { bundledContent } from './data/bundled';
import { openStore } from './storage/open';
import './styles/fonts.css';
import './styles.css';

const el = document.getElementById('root');
if (!el) throw new Error('Thiếu phần tử #root trong index.html');
const root = createRoot(el);

void openStore().then((store) => {
  root.render(
    <StrictMode>
      <App content={bundledContent} store={store} />
    </StrictMode>,
  );
});
