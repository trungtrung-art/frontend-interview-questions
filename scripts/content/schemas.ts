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

const IdSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'id chỉ gồm chữ thường, số và dấu gạch ngang');

/** Một dấu vết chứng minh chủ đề có thật ở tầm senior (spec D2 mục 4). */
export const DauVetSchema = z
  .object({
    loai: z.enum(['nguon', 'chua-kiem']),
    url: z.string().optional(),
    'ghi-chu': z.string().min(1, 'dau-vet cần ghi-chu: nguồn nói gì, hoặc vì sao chưa kiểm được'),
  })
  .strict()
  .superRefine((d, c) => {
    if (d.loai === 'nguon' && d.url === undefined) {
      c.addIssue({ code: 'custom', message: 'dau-vet loại nguon phải có url' });
    }
    if (d.url !== undefined && !d.url.startsWith('https://')) {
      c.addIssue({ code: 'custom', message: 'url của dau-vet phải bắt đầu bằng https://' });
    }
  });

export const TrangThaiBanDoSchema = z.enum(['cho-viet', 'dang-viet', 'xong', 'bo']);

/** Một mục trong content/ban-do/<mang>.yaml (spec D2 mục 4). */
export const BanDoEntrySchema = z
  .object({
    id: IdSchema,
    tang: TangSchema,
    nhom: IdSchema,
    'tinh-huong': z.string().min(1),
    'vi-sao-senior': z.string().min(1),
    'dau-vet': z.array(DauVetSchema).min(1, 'cần ít nhất một dau-vet'),
    'lien-quan': z.array(z.string()).default([]),
    'trang-thai': TrangThaiBanDoSchema,
  })
  .strict();
export type BanDoEntry = z.infer<typeof BanDoEntrySchema>;
