/**
 * Valdevra Icons React Bridge — Zero-dependency Lucide-compatible React icon components
 * backed directly by Valdevra.Icons (src/valdevra/icons.ts).
 * Native replacement for `lucide-react`.
 */
import React from 'react';
import { getIcon, parseSvgElements } from './icons.ts';

export interface LucideProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  color?: string;
  strokeWidth?: number | string;
  absoluteStrokeWidth?: boolean;
}

export type LucideIcon = React.ForwardRefExoticComponent<
  LucideProps & React.RefAttributes<SVGSVGElement>
>;

function toReactSvgProps(attrs: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(attrs)) {
    const camel = k.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
    out[camel] = v;
  }
  return out;
}

/** Factory producing a forwardRef SVG React icon component from Valdevra Icons registry. */
export function createLucideIcon(displayName: string, iconName = displayName): LucideIcon {
  const Component = React.forwardRef<SVGSVGElement, LucideProps>(function ValdevraCompatIcon(
    {
      size = 24,
      color = 'currentColor',
      strokeWidth = 2,
      absoluteStrokeWidth = false,
      className,
      children,
      ...rest
    },
    ref
  ) {
    const icon = getIcon(iconName);
    const nodes = icon ? parseSvgElements(icon.body) : [];
    const numericSize = typeof size === 'number' ? size : Number(size) || 24;
    const numericStroke = typeof strokeWidth === 'number' ? strokeWidth : Number(strokeWidth) || 2;
    const computedStrokeWidth = absoluteStrokeWidth
      ? (numericStroke * 24) / numericSize
      : strokeWidth;

    const ariaLabel = rest['aria-label'];
    const ariaHidden = rest['aria-hidden'] ?? (ariaLabel ? undefined : true);

    return React.createElement(
      'svg',
      {
        ...rest,
        ref,
        xmlns: 'http://www.w3.org/2000/svg',
        width: size,
        height: size,
        viewBox: icon?.viewBox ?? '0 0 24 24',
        fill: rest.fill ?? 'none',
        stroke: color,
        strokeWidth: computedStrokeWidth,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        className,
        'aria-hidden': ariaHidden,
        'data-valdevra-icon': icon?.name ?? iconName,
      },
      nodes.map((node, idx) =>
        React.createElement(node.tag, {
          key: idx,
          ...toReactSvgProps(node.attrs),
        })
      ),
      children
    );
  });

  Component.displayName = displayName;
  return Component;
}

export const Accessibility = createLucideIcon('Accessibility', 'accessibility');
export const Activity = createLucideIcon('Activity', 'activity');
export const AlertCircle = createLucideIcon('AlertCircle', 'alert-circle');
export const AlertTriangle = createLucideIcon('AlertTriangle', 'alert-triangle');
export const Archive = createLucideIcon('Archive', 'archive');
export const ArrowDown = createLucideIcon('ArrowDown', 'arrow-down');
export const ArrowLeft = createLucideIcon('ArrowLeft', 'arrow-left');
export const ArrowRight = createLucideIcon('ArrowRight', 'arrow-right');
export const ArrowRightLeft = createLucideIcon('ArrowRightLeft', 'arrow-right-left');
export const ArrowUp = createLucideIcon('ArrowUp', 'arrow-up');
export const ArrowUpRight = createLucideIcon('ArrowUpRight', 'arrow-up-right');
export const Award = createLucideIcon('Award', 'award');
export const BadgeCheck = createLucideIcon('BadgeCheck', 'badge-check');
export const BarChart3 = createLucideIcon('BarChart3', 'bar-chart-3');
export const Bell = createLucideIcon('Bell', 'bell');
export const BookOpen = createLucideIcon('BookOpen', 'book-open');
export const Bot = createLucideIcon('Bot', 'bot');
export const Box = createLucideIcon('Box', 'box');
export const Boxes = createLucideIcon('Boxes', 'boxes');
export const Calculator = createLucideIcon('Calculator', 'calculator');
export const Calendar = createLucideIcon('Calendar', 'calendar');
export const CalendarClock = createLucideIcon('CalendarClock', 'calendar-clock');
export const Camera = createLucideIcon('Camera', 'camera');
export const Check = createLucideIcon('Check', 'check');
export const CheckCircle2 = createLucideIcon('CheckCircle2', 'check-circle-2');
export const CheckSquare = createLucideIcon('CheckSquare', 'check-square');
export const ChevronDown = createLucideIcon('ChevronDown', 'chevron-down');
export const ChevronLeft = createLucideIcon('ChevronLeft', 'chevron-left');
export const ChevronRight = createLucideIcon('ChevronRight', 'chevron-right');
export const ChevronUp = createLucideIcon('ChevronUp', 'chevron-up');
export const Clock = createLucideIcon('Clock', 'clock');
export const Code2 = createLucideIcon('Code2', 'code-2');
export const Columns2 = createLucideIcon('Columns2', 'columns-2');
export const Command = createLucideIcon('Command', 'command');
export const Compass = createLucideIcon('Compass', 'compass');
export const Copy = createLucideIcon('Copy', 'copy');
export const Cpu = createLucideIcon('Cpu', 'cpu');
export const Database = createLucideIcon('Database', 'database');
export const Download = createLucideIcon('Download', 'download');
export const Edit3 = createLucideIcon('Edit3', 'edit-3');
export const ExternalLink = createLucideIcon('ExternalLink', 'external-link');
export const Eye = createLucideIcon('Eye', 'eye');
export const EyeOff = createLucideIcon('EyeOff', 'eye-off');
export const FileCode2 = createLucideIcon('FileCode2', 'file-code-2');
export const FileEdit = createLucideIcon('FileEdit', 'file-edit');
export const FileJson = createLucideIcon('FileJson', 'file-json');
export const FilePlus2 = createLucideIcon('FilePlus2', 'file-plus-2');
export const FileText = createLucideIcon('FileText', 'file-text');
export const Files = createLucideIcon('Files', 'files');
export const Film = createLucideIcon('Film', 'film');
export const Filter = createLucideIcon('Filter', 'filter');
export const FlaskConical = createLucideIcon('FlaskConical', 'flask-conical');
export const FolderCheck = createLucideIcon('FolderCheck', 'folder-check');
export const FolderOpen = createLucideIcon('FolderOpen', 'folder-open');
export const FolderPlus = createLucideIcon('FolderPlus', 'folder-plus');
export const FolderTree = createLucideIcon('FolderTree', 'folder-tree');
export const FolderUp = createLucideIcon('FolderUp', 'folder-up');
export const Gauge = createLucideIcon('Gauge', 'gauge');
export const Gift = createLucideIcon('Gift', 'gift');
export const GitBranch = createLucideIcon('GitBranch', 'git-branch');
export const GitCompareArrows = createLucideIcon('GitCompareArrows', 'git-compare-arrows');
export const Globe = createLucideIcon('Globe', 'globe');
export const Headphones = createLucideIcon('Headphones', 'headphones');
export const Heart = createLucideIcon('Heart', 'heart');
export const HelpCircle = createLucideIcon('HelpCircle', 'help-circle');
export const History = createLucideIcon('History', 'history');
export const Image = createLucideIcon('Image', 'image');
export const ImageOff = createLucideIcon('ImageOff', 'image-off');
export const Inbox = createLucideIcon('Inbox', 'inbox');
export const Info = createLucideIcon('Info', 'info');
export const KeyRound = createLucideIcon('KeyRound', 'key-round');
export const Layers = createLucideIcon('Layers', 'layers');
export const LayoutDashboard = createLucideIcon('LayoutDashboard', 'layout-dashboard');
export const LayoutGrid = createLucideIcon('LayoutGrid', 'layout-grid');
export const Lightbulb = createLucideIcon('Lightbulb', 'lightbulb');
export const Link2 = createLucideIcon('Link2', 'link-2');
export const List = createLucideIcon('List', 'list');
export const ListChecks = createLucideIcon('ListChecks', 'list-checks');
export const Loader2 = createLucideIcon('Loader2', 'loader-2');
export const Lock = createLucideIcon('Lock', 'lock');
export const Mail = createLucideIcon('Mail', 'mail');
export const MapPin = createLucideIcon('MapPin', 'map-pin');
export const Maximize2 = createLucideIcon('Maximize2', 'maximize-2');
export const Menu = createLucideIcon('Menu', 'menu');
export const MessageSquare = createLucideIcon('MessageSquare', 'message-square');
export const Minimize2 = createLucideIcon('Minimize2', 'minimize-2');
export const Minus = createLucideIcon('Minus', 'minus');
export const MinusCircle = createLucideIcon('MinusCircle', 'minus-circle');
export const Monitor = createLucideIcon('Monitor', 'monitor');
export const Moon = createLucideIcon('Moon', 'moon');
export const Navigation = createLucideIcon('Navigation', 'navigation');
export const Network = createLucideIcon('Network', 'network');
export const Newspaper = createLucideIcon('Newspaper', 'newspaper');
export const Package = createLucideIcon('Package', 'package');
export const PackagePlus = createLucideIcon('PackagePlus', 'package-plus');
export const Palette = createLucideIcon('Palette', 'palette');
export const PanelLeftClose = createLucideIcon('PanelLeftClose', 'panel-left-close');
export const PanelLeftOpen = createLucideIcon('PanelLeftOpen', 'panel-left-open');
export const Pencil = createLucideIcon('Pencil', 'pencil');
export const Phone = createLucideIcon('Phone', 'phone');
export const Play = createLucideIcon('Play', 'play');
export const Plug = createLucideIcon('Plug', 'plug');
export const Plus = createLucideIcon('Plus', 'plus');
export const Power = createLucideIcon('Power', 'power');
export const PowerOff = createLucideIcon('PowerOff', 'power-off');
export const Puzzle = createLucideIcon('Puzzle', 'puzzle');
export const Quote = createLucideIcon('Quote', 'quote');
export const Radio = createLucideIcon('Radio', 'radio');
export const Receipt = createLucideIcon('Receipt', 'receipt');
export const RefreshCw = createLucideIcon('RefreshCw', 'refresh-cw');
export const RotateCcw = createLucideIcon('RotateCcw', 'rotate-ccw');
export const Rows3 = createLucideIcon('Rows3', 'rows-3');
export const Save = createLucideIcon('Save', 'save');
export const Search = createLucideIcon('Search', 'search');
export const SearchCheck = createLucideIcon('SearchCheck', 'search-check');
export const Send = createLucideIcon('Send', 'send');
export const Server = createLucideIcon('Server', 'server');
export const Settings = createLucideIcon('Settings', 'settings');
export const Share2 = createLucideIcon('Share2', 'share-2');
export const Shield = createLucideIcon('Shield', 'shield');
export const ShieldAlert = createLucideIcon('ShieldAlert', 'shield-alert');
export const ShieldCheck = createLucideIcon('ShieldCheck', 'shield-check');
export const ShoppingBag = createLucideIcon('ShoppingBag', 'shopping-bag');
export const Sliders = createLucideIcon('Sliders', 'sliders');
export const SlidersHorizontal = createLucideIcon('SlidersHorizontal', 'sliders-horizontal');
export const Sparkles = createLucideIcon('Sparkles', 'sparkles');
export const Square = createLucideIcon('Square', 'square');
export const SquareKanban = createLucideIcon('SquareKanban', 'square-kanban');
export const Star = createLucideIcon('Star', 'star');
export const Store = createLucideIcon('Store', 'store');
export const Sun = createLucideIcon('Sun', 'sun');
export const Tag = createLucideIcon('Tag', 'tag');
export const Terminal = createLucideIcon('Terminal', 'terminal');
export const Timer = createLucideIcon('Timer', 'timer');
export const Trash2 = createLucideIcon('Trash2', 'trash-2');
export const TrendingUp = createLucideIcon('TrendingUp', 'trending-up');
export const Truck = createLucideIcon('Truck', 'truck');
export const Type = createLucideIcon('Type', 'type');
export const Unlink = createLucideIcon('Unlink', 'unlink');
export const Upload = createLucideIcon('Upload', 'upload');
export const Users = createLucideIcon('Users', 'users');
export const Wand2 = createLucideIcon('Wand2', 'wand-2');
export const Webhook = createLucideIcon('Webhook', 'webhook');
export const WrapText = createLucideIcon('WrapText', 'wrap-text');
export const Wrench = createLucideIcon('Wrench', 'wrench');
export const X = createLucideIcon('X', 'x');
export const XCircle = createLucideIcon('XCircle', 'x-circle');
export const Zap = createLucideIcon('Zap', 'zap');

export const icons: Record<string, LucideIcon> = {
  Accessibility,
  Activity,
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUp,
  ArrowUpRight,
  Award,
  BadgeCheck,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Box,
  Boxes,
  Calculator,
  Calendar,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Code2,
  Columns2,
  Command,
  Compass,
  Copy,
  Cpu,
  Database,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  FileEdit,
  FileJson,
  FilePlus2,
  FileText,
  Files,
  Film,
  Filter,
  FlaskConical,
  FolderCheck,
  FolderOpen,
  FolderPlus,
  FolderTree,
  FolderUp,
  Gauge,
  Gift,
  GitBranch,
  GitCompareArrows,
  Globe,
  Headphones,
  Heart,
  HelpCircle,
  History,
  Image,
  ImageOff,
  Inbox,
  Info,
  KeyRound,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  Lightbulb,
  Link2,
  List,
  ListChecks,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Maximize2,
  Menu,
  MessageSquare,
  Minimize2,
  Minus,
  MinusCircle,
  Monitor,
  Moon,
  Navigation,
  Network,
  Newspaper,
  Package,
  PackagePlus,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Phone,
  Play,
  Plug,
  Plus,
  Power,
  PowerOff,
  Puzzle,
  Quote,
  Radio,
  Receipt,
  RefreshCw,
  RotateCcw,
  Rows3,
  Save,
  Search,
  SearchCheck,
  Send,
  Server,
  Settings,
  Share2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Square,
  SquareKanban,
  Star,
  Store,
  Sun,
  Tag,
  Terminal,
  Timer,
  Trash2,
  TrendingUp,
  Truck,
  Type,
  Unlink,
  Upload,
  Users,
  Wand2,
  Webhook,
  WrapText,
  Wrench,
  X,
  XCircle,
  Zap,
};
