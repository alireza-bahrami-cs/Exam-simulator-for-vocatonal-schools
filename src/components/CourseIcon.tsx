import {
  Atom,
  BookOpen,
  BrainCircuit,
  Briefcase,
  CircuitBoard,
  Code2,
  Cpu,
  Database,
  FileText,
  FlaskConical,
  Globe,
  Landmark,
  Languages,
  Leaf,
  MonitorCog,
  Network,
  Palette,
  Radio,
  Rocket,
  Scale,
  ShieldCheck,
  Sigma,
  Sparkles,
  Terminal,
  Wrench,
} from 'lucide-react';
import type { SubjectIconName } from '../types/arena';

const ICON_MAP: Record<SubjectIconName, typeof BookOpen> = {
  BookOpen,
  Code2,
  Cpu,
  CircuitBoard,
  ShieldCheck,
  Sigma,
  Terminal,
  Database,
  Globe,
  Network,
  BrainCircuit,
  MonitorCog,
  Rocket,
  Atom,
  FlaskConical,
  Briefcase,
  Sparkles,
  FileText,
  Wrench,
  Palette,
  Leaf,
  Landmark,
  Languages,
  Radio,
  Scale,
};

interface CourseIconProps {
  name: SubjectIconName;
  className?: string;
}

export function CourseIcon({ name, className = 'w-5 h-5' }: CourseIconProps) {
  const Icon = ICON_MAP[name] ?? BookOpen;
  return <Icon className={className} strokeWidth={1.75} aria-hidden="true" />;
}
