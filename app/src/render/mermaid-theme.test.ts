import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { docTokens } from '../styles/tuong-phan';
import { MAU_SO_DO, TOKEN_SO_DO } from './mermaid-theme';

const TOKENS = docTokens(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../styles/tokens.css'), 'utf8'));

describe('MAU_SO_DO', () => {
  for (const che of ['sang', 'toi'] as const) {
    it(`mỗi màu khớp token tương ứng trong tokens.css (${che})`, () => {
      for (const [khoa, token] of Object.entries(TOKEN_SO_DO) as [keyof typeof TOKEN_SO_DO, string][]) {
        expect(MAU_SO_DO[che][khoa], `${khoa} ← --color-${token}`).toBe(TOKENS[che][token]);
      }
      expect(MAU_SO_DO[che].darkMode).toBe(che === 'toi');
    });
  }
});
