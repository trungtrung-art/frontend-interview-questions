import { z } from 'zod';

z.config(z.locales.vi());

export const TangSchema = z.enum(['sau', 'vung', 'khai-niem']);

export const FrontmatterSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'id chỉ gồm chữ thường, số và dấu gạch ngang'),
  mang: z.string().min(1),
  tang: TangSchema,
  tags: z.array(z.string()).default([]),
  'lien-quan': z.array(z.string()).default([]),
  'cap-nhat': z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'cap-nhat phải có dạng YYYY-MM-DD'),
}).strict();
export type Frontmatter = z.infer<typeof FrontmatterSchema>;

export const AreaSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  vi: z.string().min(1),
  en: z.string().min(1),
  nhom: z.enum(['loi-frontend', 'ngoai-frontend', 'ai-senior']),
  tang: TangSchema,
  'thu-tu': z.number().int(),
}).strict();
export type Area = z.infer<typeof AreaSchema>;

export const GlossaryEntrySchema = z.object({
  'day-du': z.string().optional(),
  vi: z.string().min(1),
  en: z.string().min(1),
  'phat-am': z.string().min(1),
  'vi-du': z.string().optional(),
}).strict();
export type GlossaryEntry = z.infer<typeof GlossaryEntrySchema>;
export type Glossary = Record<string, GlossaryEntry>;

export const EvidenceSchema = z
  .object({
    id: z.string().regex(/^e\d+$/, 'id bằng chứng phải có dạng e1, e2…'),
    loai: z.enum(['chay', 'nguon', 'chua-kiem']),
    repro: z
      .string()
      .regex(/^repro\/[a-z0-9]+(?:-[a-z0-9]+)*\/?$/, 'repro phải có dạng repro/<id>/')
      .optional(),
    url: z.string().optional(),
    'ghi-chu': z.string().optional(),
  })
  .strict()
  .superRefine((ev, c) => {
    if (ev.loai === 'chay' && !ev.repro) {
      c.addIssue({ code: 'custom', message: 'bằng chứng loại chay phải có repro' });
    }
    if (ev.loai === 'nguon' && !ev.url?.startsWith('https://')) {
      c.addIssue({ code: 'custom', message: 'bằng chứng loại nguon phải có url bắt đầu bằng https://' });
    }
  });
export type Evidence = z.infer<typeof EvidenceSchema>;

/** Gộp các lỗi zod thành một dòng dễ đọc. */
export function formatIssues(err: z.ZodError): string {
  return err.issues.map((i) => `${i.path.length ? `${i.path.join('.')}: ` : ''}${i.message}`).join('; ');
}
