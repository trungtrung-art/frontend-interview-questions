import {
  Accessibility,
  Atom,
  BookOpen,
  Bot,
  Braces,
  Container,
  FlaskConical,
  Gauge,
  Globe,
  LayoutDashboard,
  Network,
  Server,
  ShieldCheck,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Nhom } from '../../../shared/content-types';
import type { TrangThai } from '../lib/status';
import type { MauChip } from './Chip';

/** Spec mục 5: mangId → icon. Màu lấy theo `nhom` trong mang.yaml nên bảng này không giữ màu. */
export const MANG_ICON: Record<string, LucideIcon> = {
  'js-runtime': Braces,
  'trinh-duyet': Globe,
  'html-css-a11y': Accessibility,
  react: Atom,
  'hieu-nang': Gauge,
  testing: FlaskConical,
  'fe-system-design': LayoutDashboard,
  'mang-bao-mat': ShieldCheck,
  backend: Server,
  'ha-tang': Container,
  'fullstack-design': Network,
  'ai-workflow': Bot,
  'ai-features': Sparkles,
  behavioral: Users,
};

export const ICON_MAC_DINH: LucideIcon = BookOpen;

export function iconCuaMang(mangId: string): LucideIcon {
  return MANG_ICON[mangId] ?? ICON_MAC_DINH;
}

export interface LopNhom {
  /** Viền trái của thẻ. */
  vienTrai: string;
  /** Nền nhạt + chữ đậm (chip, ô icon). */
  chip: string;
  /** Chấm màu cạnh nhãn nhóm. */
  cham: string;
  /** Màu phần đã đầy của <progress>. */
  thanh: string;
  /** Icon trên nền bề mặt. */
  icon: string;
}

/** Class viết đầy đủ để Tailwind quét được (không ghép chuỗi). */
export const LOP_NHOM: Record<Nhom, LopNhom> = {
  'loi-frontend': {
    vienTrai: 'border-l-nhom-loi',
    chip: 'bg-nhom-loi-nhat text-nhom-loi-dam',
    cham: 'bg-nhom-loi',
    thanh: '[&::-webkit-progress-value]:bg-nhom-loi [&::-moz-progress-bar]:bg-nhom-loi',
    icon: 'text-nhom-loi-dam',
  },
  'ngoai-frontend': {
    vienTrai: 'border-l-nhom-ngoai',
    chip: 'bg-nhom-ngoai-nhat text-nhom-ngoai-dam',
    cham: 'bg-nhom-ngoai',
    thanh: '[&::-webkit-progress-value]:bg-nhom-ngoai [&::-moz-progress-bar]:bg-nhom-ngoai',
    icon: 'text-nhom-ngoai-dam',
  },
  'ai-senior': {
    vienTrai: 'border-l-nhom-ai',
    chip: 'bg-nhom-ai-nhat text-nhom-ai-dam',
    cham: 'bg-nhom-ai',
    thanh: '[&::-webkit-progress-value]:bg-nhom-ai [&::-moz-progress-bar]:bg-nhom-ai',
    icon: 'text-nhom-ai-dam',
  },
};

/** Màu chip trạng thái câu: chưa học xám, đến hạn vàng, đang học xanh dương, chắc xanh lá. */
export const MAU_TRANG_THAI: Record<TrangThai, MauChip> = {
  'chua-hoc': 'xam',
  'den-han': 'tam',
  'dang-hoc': 'xanh',
  chac: 'chac',
};
