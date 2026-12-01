import { CircleHelp, Layers, Route, Scale, Timer, TriangleAlert, Workflow, Wrench, type LucideIcon } from 'lucide-react';
import type { SectionKey } from '../../../shared/content-types';

/** Spec mục 6.2: icon đứng trước tiêu đề mỗi mục ##, theo key của mục. */
export const ICON_MUC: Record<SectionKey, LucideIcon> = {
  'tinh-huong': Route,
  'cau-hoi': CircleHelp,
  'so-do': Workflow,
  'cach-xu-ly': Wrench,
  bay: TriangleAlert,
  'danh-doi': Scale,
  'dao-sau': Layers,
  'tra-loi-mau': Timer,
};
