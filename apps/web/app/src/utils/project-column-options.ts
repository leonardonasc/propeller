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
  calendar: CalendarDays,
  'circle-check': CircleCheck,
  circle: Circle,
  clock: Clock3,
  flag: Flag,
  layers: Layers,
  list: List,
  zap: Zap,
};

export function getProjectColumnIcon(value?: string): LucideIcon {
  return value ? iconByValue[value] ?? Circle : Circle;
}
