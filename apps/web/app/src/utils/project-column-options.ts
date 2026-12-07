import {
  CalendarDays,
  Circle,
  CircleCheck,
  Clock3,
  Flag,
  Layers,
  List,
  Zap,
  type LucideIcon,
} from 'lucide-react';

const iconByValue: Record<string, LucideIcon> = {
  'icon-calendar': CalendarDays,
  'icon-circle-check': CircleCheck,
  'icon-circle': Circle,
  'icon-clock': Clock3,
  'icon-flag': Flag,
  'icon-layers': Layers,
  'icon-list': List,
  'icon-zap': Zap,
};

export function getProjectColumnIcon(id?: string): LucideIcon {
  return id ? iconByValue[id] ?? Circle : Circle;
}

export function isLegacyProjectColumnIcon(id?: string): boolean {
  return id !== undefined && Object.hasOwn(iconByValue, id);
}
