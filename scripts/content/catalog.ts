import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { AreaSchema, formatIssues, GlossaryEntrySchema, type Area, type Glossary } from './schemas';
import type { ValidationError } from './types';

const RULE = 'danh-muc';

function readYaml(contentDir: string, file: string, errors: ValidationError[]): { ok: boolean; data: unknown } {
  const path = join(contentDir, file);
  if (!existsSync(path)) {
    errors.push({ file, rule: RULE, message: 'Không tìm thấy file' });
    return { ok: false, data: undefined };
  }
  try {
    return { ok: true, data: parseYaml(readFileSync(path, 'utf8')) };
  } catch (e) {
    errors.push({ file, rule: RULE, message: `YAML không hợp lệ: ${(e as Error).message}` });
    return { ok: false, data: undefined };
  }
}

export function loadCatalog(contentDir: string): { areas: Area[]; glossary: Glossary; errors: ValidationError[] } {
  const errors: ValidationError[] = [];

  const areas: Area[] = [];
  const mang = readYaml(contentDir, 'mang.yaml', errors);
  if (mang.ok) {
    if (!Array.isArray(mang.data)) {
      errors.push({ file: 'mang.yaml', rule: RULE, message: 'mang.yaml phải là một danh sách' });
    } else {
      mang.data.forEach((item, i) => {
        const r = AreaSchema.safeParse(item);
        if (!r.success) {
          errors.push({ file: 'mang.yaml', rule: RULE, message: `Mảng thứ ${i + 1}: ${formatIssues(r.error)}` });
        } else if (areas.some((a) => a.id === r.data.id)) {
          errors.push({ file: 'mang.yaml', rule: RULE, message: `id mảng "${r.data.id}" bị trùng` });
        } else {
          areas.push(r.data);
        }
      });
    }
  }
  areas.sort((a, b) => a['thu-tu'] - b['thu-tu']);

  const glossary: Glossary = {};
  const tuVung = readYaml(contentDir, 'tu-vung.yaml', errors);
  if (tuVung.ok && tuVung.data !== null && tuVung.data !== undefined) {
    if (typeof tuVung.data !== 'object' || Array.isArray(tuVung.data)) {
      errors.push({ file: 'tu-vung.yaml', rule: RULE, message: 'tu-vung.yaml phải là bảng: thuật ngữ → định nghĩa' });
    } else {
      for (const [term, entry] of Object.entries(tuVung.data)) {
        const r = GlossaryEntrySchema.safeParse(entry);
        if (!r.success) {
          errors.push({ file: 'tu-vung.yaml', rule: RULE, message: `Thuật ngữ "${term}": ${formatIssues(r.error)}` });
        } else {
          glossary[term] = r.data;
        }
      }
    }
  }

  return { areas, glossary, errors };
}
