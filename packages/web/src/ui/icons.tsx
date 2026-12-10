import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleDashed,
  CircleHelp,
  CircleStop,
  CircleX,
  Coins,
  Copy,
  Download,
  FileDown,
  FilePlus,
  FileText,
  Flag,
  FolderOpen,
  History,
  Keyboard,
  Layers,
  LayoutGrid,
  List,
  LoaderCircle,
  Pencil,
  Play,
  Plug,
  Presentation,
  QrCode,
  Redo2,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Sun,
  Timer,
  TriangleAlert,
  Undo2,
  Upload,
  type LucideIcon,
} from 'lucide-react';
import type { Icon } from '../model/actions';

export const ACTION_ICON: Record<Icon, LucideIcon> = {
  'file-plus': FilePlus,
  'folder-open': FolderOpen,
  save: Save,
  pencil: Pencil,
  upload: Upload,
  download: Download,
  undo: Undo2,
  redo: Redo2,
  search: Search,
  list: List,
  grid: LayoutGrid,
  sun: Sun,
  right: ChevronRight,
  left: ChevronLeft,
  refresh: RefreshCw,
  sparkles: Sparkles,
  history: History,
  warn: TriangleAlert,
  stop: CircleStop,
  play: Play,
  qr: QrCode,
  'file-down': FileDown,
  slides: Presentation,
  book: BookOpen,
  'file-text': FileText,
  plug: Plug,
  layers: Layers,
  timer: Timer,
  coins: Coins,
  keyboard: Keyboard,
  help: CircleHelp,
  flag: Flag,
};

export { Check, ChevronDown, CircleCheck, CircleDashed, CircleX, Copy, LoaderCircle, TriangleAlert };

/** The app icon (assets/icon/icon.svg). */
export function Logo({ size = 20 }: { size?: number }) {
  return (
    <svg className="i" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M13 5.5H19A5 5 0 0 1 19 15.5H13" fill="none" stroke="#D35230" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 15.5H13M13 5.5V22.5Q13 26.5 17 26.5H19.5" fill="none" stroke="#239DAD" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
