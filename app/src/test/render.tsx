import { render, type RenderResult } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import type { ContentData } from '../data/make-content';
import { ContentProvider } from '../state/content';
import { ProgressProvider } from '../state/progress';
import { createMemoryStore } from '../storage/memory';
import type { ProgressStore } from '../storage/store';
import { fixtureContent } from './fixture';

/** 9 giờ sáng 26/11/2026 giờ địa phương — "hôm nay" của mọi test giao diện. */
export const FIXED_NOW = new Date(2026, 10, 26, 9, 0);

export interface AppRenderOptions {
  store?: ProgressStore;
  content?: ContentData;
  now?: () => Date;
}

export function renderWithApp(
  ui: ReactElement,
  opts: AppRenderOptions = {},
): RenderResult & { store: ProgressStore; user: ReturnType<typeof userEvent.setup> } {
  const store = opts.store ?? createMemoryStore();
  const user = userEvent.setup();
  const result = render(
    <ContentProvider content={opts.content ?? fixtureContent()}>
      <ProgressProvider store={store} now={opts.now ?? (() => FIXED_NOW)}>
        {ui}
      </ProgressProvider>
    </ContentProvider>,
  );
  return { ...result, store, user };
}
