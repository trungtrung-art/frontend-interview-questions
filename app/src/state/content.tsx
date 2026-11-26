import { createContext, useContext, type ReactNode } from 'react';
import type { ContentData } from '../data/make-content';

const ContentContext = createContext<ContentData | null>(null);

export function ContentProvider({ content, children }: { content: ContentData; children: ReactNode }) {
  return <ContentContext.Provider value={content}>{children}</ContentContext.Provider>;
}

export function useContent(): ContentData {
  const c = useContext(ContentContext);
  if (!c) throw new Error('useContent phải được gọi bên trong <ContentProvider>');
  return c;
}
