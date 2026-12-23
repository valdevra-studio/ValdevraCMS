/**
 * Valdevra Icons — Zero-dependency native SVG icon registry & renderer.
 * Features search, categories, tags, aliases, favorites, recents, custom SVG registration,
 * duplicate detection, validation, and licensing metadata.
 * Native replacement for `lucide-react`.
 */

export type IconCategory =
  | 'Navigation'
  | 'Actions'
  | 'Editor'
  | 'Layout'
  | 'Media'
  | 'Status'
  | 'Data'
  | 'Files'
  | 'Security'
  | 'Users'
  | 'Commerce'
  | 'Development'
  | 'AI'
  | 'Communication'
  | 'Design';

export interface ValdevraIconDefinition {
  name: string;
  category: IconCategory;
  tags: readonly string[];
  aliases?: readonly string[];
  /** SVG inner markup elements (path/circle/rect/line/polyline/polygon) inside a 24x24 viewBox. */
  body: string;
  viewBox?: string;
  license?: string;
  author?: string;
  custom?: boolean;
}

export interface IconRenderOptions {
  size?: number | string;
  color?: string;
  strokeWidth?: number;
  className?: string;
  label?: string;
}

export interface IconValidationResult {
  valid: boolean;
  errors: string[];
}

export interface IconRegistryStats {
  total: number;
  builtIn: number;
  custom: number;
  categories: number;
  aliases: number;
  favorites: number;
  recents: number;
}

const UNSAFE_SVG_PATTERN =
  /<\s*(script|foreignObject|iframe|object|embed|style)\b|\bon[a-z]+\s*=|javascript:/i;

function sanitizeSvgBody(body: string): string {
  return body
    .replace(/<\s*(script|foreignObject|iframe|object|embed|style)[\s\S]*?<\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|foreignObject|iframe|object|embed|style)[^>]*\/?>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|xlink:href)\s*=\s*("javascript:[^"]*"|'javascript:[^']*')/gi, '')
    .trim();
}

export function validateIconDefinition(def: Partial<ValdevraIconDefinition>): IconValidationResult {
  const errors: string[] = [];
  if (!def.name || !/^[a-z0-9][a-z0-9-]*$/.test(def.name)) {
    errors.push('Icon name must be lowercase kebab-case (e.g. "arrow-right").');
  }
  if (!def.category) {
    errors.push('Icon category is required.');
  }
  if (!def.body || typeof def.body !== 'string' || !def.body.trim()) {
    errors.push('Icon SVG body markup is required.');
  } else if (UNSAFE_SVG_PATTERN.test(def.body)) {
    errors.push('Icon SVG body contains disallowed script or event handler markup.');
  }
  return { valid: errors.length === 0, errors };
}

function normalizeName(name: string): string {
  return name
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .replace(/([a-zA-Z])(\d+)/g, '$1-$2')
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-');
}

const BUILTIN_ICONS: readonly ValdevraIconDefinition[] = [
  // Navigation
  { name: 'home', category: 'Navigation', tags: ['house', 'dashboard', 'start'], aliases: ['house'], body: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>' },
  { name: 'arrow-left', category: 'Navigation', tags: ['back', 'previous'], body: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>' },
  { name: 'arrow-right', category: 'Navigation', tags: ['next', 'forward'], body: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>' },
  { name: 'arrow-up', category: 'Navigation', tags: ['top', 'asc'], body: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>' },
  { name: 'arrow-down', category: 'Navigation', tags: ['bottom', 'desc'], body: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>' },
  { name: 'chevron-left', category: 'Navigation', tags: ['back', 'collapse'], body: '<path d="m15 18-6-6 6-6"/>' },
  { name: 'chevron-right', category: 'Navigation', tags: ['next', 'expand'], body: '<path d="m9 18 6-6-6-6"/>' },
  { name: 'chevron-up', category: 'Navigation', tags: ['collapse'], body: '<path d="m18 15-6-6-6 6"/>' },
  { name: 'chevron-down', category: 'Navigation', tags: ['expand', 'dropdown'], body: '<path d="m6 9 6 6 6-6"/>' },
  { name: 'menu', category: 'Navigation', tags: ['hamburger', 'sidebar', 'bars'], body: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>' },
  { name: 'compass', category: 'Navigation', tags: ['explore', 'discover'], body: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>' },
  { name: 'external-link', category: 'Navigation', tags: ['open', 'window'], body: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>' },
  { name: 'globe', category: 'Navigation', tags: ['web', 'world', 'language'], body: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>' },
  { name: 'map-pin', category: 'Navigation', tags: ['location', 'marker'], body: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>' },

  // Actions
  { name: 'plus', category: 'Actions', tags: ['add', 'create', 'new'], body: '<path d="M5 12h14"/><path d="M12 5v14"/>' },
  { name: 'minus', category: 'Actions', tags: ['remove', 'subtract'], body: '<path d="M5 12h14"/>' },
  { name: 'x', category: 'Actions', tags: ['close', 'cancel', 'dismiss'], aliases: ['close'], body: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>' },
  { name: 'check', category: 'Actions', tags: ['done', 'ok', 'confirm'], body: '<path d="M20 6 9 17l-5-5"/>' },
  { name: 'search', category: 'Actions', tags: ['find', 'lookup', 'magnifier'], body: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>' },
  { name: 'filter', category: 'Actions', tags: ['sort', 'refine', 'funnel'], body: '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>' },
  { name: 'refresh-cw', category: 'Actions', tags: ['reload', 'sync', 'retry'], aliases: ['refresh'], body: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>' },
  { name: 'trash', category: 'Actions', tags: ['delete', 'remove', 'bin'], body: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>' },
  { name: 'edit', category: 'Actions', tags: ['pencil', 'write', 'modify'], aliases: ['pencil'], body: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>' },
  { name: 'copy', category: 'Actions', tags: ['duplicate', 'clipboard'], body: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>' },
  { name: 'download', category: 'Actions', tags: ['export', 'save'], body: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>' },
  { name: 'upload', category: 'Actions', tags: ['import', 'send'], body: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>' },
  { name: 'save', category: 'Actions', tags: ['disk', 'persist', 'store'], body: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>' },
  { name: 'share', category: 'Actions', tags: ['social', 'link'], body: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/>' },
  { name: 'undo', category: 'Actions', tags: ['revert', 'back'], body: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>' },
  { name: 'redo', category: 'Actions', tags: ['repeat', 'forward'], body: '<path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7"/>' },
  { name: 'settings', category: 'Actions', tags: ['gear', 'cog', 'config'], aliases: ['gear'], body: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>' },
  { name: 'sliders', category: 'Actions', tags: ['controls', 'preferences', 'tune'], body: '<line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/><line x1="2" x2="6" y1="14" y2="14"/><line x1="10" x2="14" y1="8" y2="8"/><line x1="18" x2="22" y1="16" y2="16"/>' },
  { name: 'play', category: 'Actions', tags: ['start', 'run', 'video'], body: '<polygon points="6 3 20 12 6 21 6 3"/>' },
  { name: 'pause', category: 'Actions', tags: ['hold', 'wait'], body: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>' },
  { name: 'square', category: 'Actions', tags: ['stop', 'box'], body: '<rect width="16" height="16" x="4" y="4" rx="2"/>' },
  { name: 'heart', category: 'Actions', tags: ['favorite', 'like', 'love'], body: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>' },
  { name: 'star', category: 'Actions', tags: ['bookmark', 'rating', 'favorite'], body: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>' },
  { name: 'bookmark', category: 'Actions', tags: ['save', 'flag'], body: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>' },
  { name: 'pin', category: 'Actions', tags: ['attach', 'sticky'], body: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>' },

  // Layout & Design
  { name: 'layout-grid', category: 'Layout', tags: ['tiles', 'cards', 'dashboard'], aliases: ['grid'], body: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>' },
  { name: 'layout-list', category: 'Layout', tags: ['rows', 'table'], body: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/><path d="M14 4h7"/><path d="M14 9h7"/><path d="M14 15h7"/><path d="M14 20h7"/>' },
  { name: 'sidebar', category: 'Layout', tags: ['panel', 'drawer'], body: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>' },
  { name: 'columns', category: 'Layout', tags: ['split', 'layout'], body: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M12 3v18"/>' },
  { name: 'layers', category: 'Design', tags: ['stack', 'depth', 'z-index'], body: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>' },
  { name: 'palette', category: 'Design', tags: ['color', 'theme', 'paint'], body: '<circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>' },
  { name: 'sun', category: 'Design', tags: ['light', 'theme', 'mode'], body: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>' },
  { name: 'moon', category: 'Design', tags: ['dark', 'night', 'mode'], body: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>' },
  { name: 'type', category: 'Design', tags: ['font', 'typography', 'text'], body: '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" x2="15" y1="20" y2="20"/><line x1="12" x2="12" y1="4" y2="20"/>' },
  { name: 'component', category: 'Design', tags: ['ui', 'widget', 'module'], body: '<path d="M5.5 8.5 9 12l-3.5 3.5L2 12l3.5-3.5Z"/><path d="m12 2 3.5 3.5L12 9 8.5 5.5 12 2Z"/><path d="M18.5 8.5 22 12l-3.5 3.5L15 12l3.5-3.5Z"/><path d="m12 15 3.5 3.5L12 22l-3.5-3.5L12 15Z"/>' },
  { name: 'box', category: 'Design', tags: ['package', 'cube', 'container'], body: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>' },
  { name: 'maximize', category: 'Layout', tags: ['fullscreen', 'expand'], body: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>' },
  { name: 'minimize', category: 'Layout', tags: ['shrink', 'exit-fullscreen'], body: '<path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/>' },
  { name: 'monitor', category: 'Layout', tags: ['desktop', 'screen', 'viewport'], body: '<rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/>' },
  { name: 'tablet', category: 'Layout', tags: ['ipad', 'responsive'], body: '<rect width="16" height="20" x="4" y="2" rx="2" ry="2"/><line x1="12" x2="12.01" y1="18" y2="18"/>' },
  { name: 'smartphone', category: 'Layout', tags: ['mobile', 'phone', 'responsive'], body: '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>' },

  // Editor & Forms
  { name: 'align-left', category: 'Editor', tags: ['text', 'paragraph'], body: '<line x1="21" x2="3" y1="6" y2="6"/><line x1="15" x2="3" y1="12" y2="12"/><line x1="17" x2="3" y1="18" y2="18"/>' },
  { name: 'align-center', category: 'Editor', tags: ['text', 'paragraph'], body: '<line x1="21" x2="3" y1="6" y2="6"/><line x1="17" x2="7" y1="12" y2="12"/><line x1="19" x2="5" y1="18" y2="18"/>' },
  { name: 'align-right', category: 'Editor', tags: ['text', 'paragraph'], body: '<line x1="21" x2="3" y1="6" y2="6"/><line x1="21" x2="9" y1="12" y2="12"/><line x1="21" x2="7" y1="18" y2="18"/>' },
  { name: 'bold', category: 'Editor', tags: ['format', 'strong'], body: '<path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8"/>' },
  { name: 'italic', category: 'Editor', tags: ['format', 'em'], body: '<line x1="19" x2="10" y1="4" y2="4"/><line x1="14" x2="5" y1="20" y2="20"/><line x1="15" x2="9" y1="4" y2="20"/>' },
  { name: 'list', category: 'Editor', tags: ['bullets', 'items'], body: '<line x1="8" x2="21" y1="6" y2="6"/><line x1="8" x2="21" y1="12" y2="12"/><line x1="8" x2="21" y1="18" y2="18"/><line x1="3" x2="3.01" y1="6" y2="6"/><line x1="3" x2="3.01" y1="12" y2="12"/><line x1="3" x2="3.01" y1="18" y2="18"/>' },
  { name: 'link', category: 'Editor', tags: ['url', 'anchor', 'chain'], body: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>' },
  { name: 'quote', category: 'Editor', tags: ['blockquote', 'cite'], body: '<path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z"/><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z"/>' },
  { name: 'clipboard-check', category: 'Editor', tags: ['form', 'validation', 'task'], body: '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>' },
  { name: 'check-square', category: 'Editor', tags: ['checkbox', 'form'], body: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="m9 12 2 2 4-4"/>' },
  { name: 'calendar', category: 'Editor', tags: ['date', 'schedule', 'time'], body: '<rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/>' },

  // Status
  { name: 'info', category: 'Status', tags: ['information', 'help'], body: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>' },
  { name: 'alert-circle', category: 'Status', tags: ['warning', 'error'], body: '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>' },
  { name: 'alert-triangle', category: 'Status', tags: ['caution', 'warning'], body: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>' },
  { name: 'check-circle', category: 'Status', tags: ['success', 'verified'], body: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>' },
  { name: 'x-circle', category: 'Status', tags: ['failed', 'error', 'close'], body: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>' },
  { name: 'clock', category: 'Status', tags: ['time', 'duration', 'history'], body: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>' },
  { name: 'bell', category: 'Status', tags: ['notification', 'alert'], body: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>' },
  { name: 'zap', category: 'Status', tags: ['fast', 'energy', 'motion', 'flash'], body: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>' },
  { name: 'activity', category: 'Status', tags: ['pulse', 'health', 'metrics'], body: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>' },
  { name: 'eye', category: 'Status', tags: ['view', 'preview', 'visible'], body: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>' },
  { name: 'eye-off', category: 'Status', tags: ['hide', 'private', 'secret'], body: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/>' },

  // Data & Storage
  { name: 'database', category: 'Data', tags: ['storage', 'store', 'sql'], body: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>' },
  { name: 'bar-chart', category: 'Data', tags: ['analytics', 'stats', 'graph'], body: '<line x1="12" x2="12" y1="20" y2="10"/><line x1="18" x2="18" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="16"/>' },
  { name: 'line-chart', category: 'Data', tags: ['trend', 'analytics'], body: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>' },
  { name: 'pie-chart', category: 'Data', tags: ['distribution', 'analytics'], body: '<path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>' },
  { name: 'server', category: 'Data', tags: ['host', 'backend', 'api'], body: '<rect width="20" height="8" x="2" y="2" rx="2" ry="2"/><rect width="20" height="8" x="2" y="14" rx="2" ry="2"/><line x1="6" x2="6.01" y1="6" y2="6"/><line x1="6" x2="6.01" y1="18" y2="18"/>' },
  { name: 'hard-drive', category: 'Data', tags: ['disk', 'persistence'], body: '<line x1="22" x2="2" y1="12" y2="12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><line x1="6" x2="6.01" y1="16" y2="16"/><line x1="10" x2="10.01" y1="16" y2="16"/>' },
  { name: 'table', category: 'Data', tags: ['rows', 'grid', 'spreadsheet'], body: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M12 3v18"/>' },

  // Files & Media
  { name: 'file', category: 'Files', tags: ['document', 'page'], body: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/>' },
  { name: 'file-text', category: 'Files', tags: ['article', 'content', 'doc'], body: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/>' },
  { name: 'file-code', category: 'Files', tags: ['source', 'script', 'json'], body: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><path d="m10 13-2 2 2 2"/><path d="m14 17 2-2-2-2"/>' },
  { name: 'folder', category: 'Files', tags: ['directory', 'group'], body: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>' },
  { name: 'image', category: 'Media', tags: ['photo', 'picture', 'gallery'], body: '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>' },
  { name: 'video', category: 'Media', tags: ['movie', 'camera', 'clip'], body: '<path d="m22 8-6 4 6 4V8Z"/><rect width="14" height="12" x="2" y="6" rx="2" ry="2"/>' },
  { name: 'music', category: 'Media', tags: ['audio', 'sound'], body: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>' },
  { name: 'camera', category: 'Media', tags: ['snapshot', 'photo'], body: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>' },

  // Security & Users
  { name: 'shield', category: 'Security', tags: ['guard', 'protect', 'safe'], body: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>' },
  { name: 'shield-check', category: 'Security', tags: ['verified', 'compliance', 'audit'], body: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>' },
  { name: 'lock', category: 'Security', tags: ['private', 'auth', 'secure'], body: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>' },
  { name: 'unlock', category: 'Security', tags: ['open', 'access'], body: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>' },
  { name: 'key', category: 'Security', tags: ['token', 'secret', 'api-key'], body: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>' },
  { name: 'user', category: 'Users', tags: ['account', 'profile', 'person'], body: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>' },
  { name: 'users', category: 'Users', tags: ['team', 'roles', 'group'], body: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },

  // Development & AI
  { name: 'code', category: 'Development', tags: ['dev', 'syntax', 'brackets'], body: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>' },
  { name: 'terminal', category: 'Development', tags: ['cli', 'console', 'shell'], body: '<polyline points="4 17 10 11 4 5"/><line x1="12" x2="20" y1="19" y2="19"/>' },
  { name: 'bug', category: 'Development', tags: ['debug', 'issue', 'devtools'], body: '<rect width="8" height="14" x="8" y="6" rx="4"/><path d="m19 7-3 2"/><path d="m5 7 3 2"/><path d="m19 19-3-2"/><path d="m5 19 3-2"/><path d="M20 13h-4"/><path d="M4 13h4"/><path d="m10 4 1 2"/><path d="m14 4-1 2"/>' },
  { name: 'git-branch', category: 'Development', tags: ['version', 'branch', 'repo'], body: '<line x1="6" x2="6" y1="3" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>' },
  { name: 'cpu', category: 'Development', tags: ['runtime', 'processor', 'engine'], body: '<rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2"/><path d="M15 20v2"/><path d="M2 15h2"/><path d="M2 9h2"/><path d="M20 15h2"/><path d="M20 9h2"/><path d="M9 2v2"/><path d="M9 20v2"/>' },
  { name: 'package', category: 'Development', tags: ['npm', 'sdk', 'plugin', 'bundle'], body: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>' },
  { name: 'plug', category: 'Development', tags: ['plugin', 'extension', 'hook'], body: '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>' },
  { name: 'wrench', category: 'Development', tags: ['tools', 'builder', 'fix'], body: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>' },
  { name: 'sparkles', category: 'AI', tags: ['ai', 'magic', 'generate'], body: '<path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/><path d="M5 3v4"/><path d="M19 17v4"/><path d="M3 5h4"/><path d="M17 19h4"/>' },
  { name: 'bot', category: 'AI', tags: ['agent', 'robot', 'assistant'], body: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>' },
  { name: 'workflow', category: 'AI', tags: ['graph', 'nodes', 'pipeline'], body: '<rect width="8" height="8" x="3" y="3" rx="2"/><path d="M7 11v4a2 2 0 0 0 2 2h4"/><rect width="8" height="8" x="13" y="13" rx="2"/>' },
  { name: 'network', category: 'AI', tags: ['multi-agent', 'mesh', 'a2a'], body: '<rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"/><path d="M12 12V8"/>' },

  // Commerce & Communication
  { name: 'shopping-cart', category: 'Commerce', tags: ['store', 'buy', 'checkout'], body: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>' },
  { name: 'credit-card', category: 'Commerce', tags: ['billing', 'payment'], body: '<rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/>' },
  { name: 'tag', category: 'Commerce', tags: ['label', 'price', 'category'], body: '<path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z"/><path d="M7 7h.01"/>' },
  { name: 'mail', category: 'Communication', tags: ['email', 'inbox', 'message'], body: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>' },
  { name: 'message-square', category: 'Communication', tags: ['chat', 'comment', 'support'], body: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>' },
  { name: 'send', category: 'Communication', tags: ['submit', 'dispatch'], body: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>' },
  { name: 'gauge', category: 'Data', tags: ['speed', 'performance', 'benchmark'], body: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>' },
  { name: 'sparkles-grid', category: 'Design', tags: ['tokens', 'system', 'swatch'], body: '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="15" y="3" width="6" height="6" rx="1"/><rect x="3" y="15" width="6" height="6" rx="1"/><path d="m18 14 1.1 2.9L22 18l-2.9 1.1L18 22l-1.1-2.9L14 18l2.9-1.1L18 14z"/>' },
  { name: 'history', category: 'Status', tags: ['audit', 'revisions', 'snapshots'], body: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>' },
  { name: 'layers-alt', category: 'Design', tags: ['variants', 'states'], body: '<rect x="3" y="3" width="12" height="12" rx="2"/><path d="M9 15v4a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-4"/>' },
  { name: 'code-xml', category: 'Development', tags: ['html', 'svg', 'markup'], body: '<path d="m17 15 4-3-4-3"/><path d="m7 9-4 3 4 3"/><path d="m14 5-4 14"/>' },
  { name: 'sliders-horizontal', category: 'Actions', tags: ['settings', 'tuning'], body: '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>' },
  { name: 'rocket', category: 'Development', tags: ['deploy', 'launch', 'release'], body: '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>' },
  { name: 'puzzle', category: 'Development', tags: ['plugin', 'addon', 'module'], body: '<path d="M19.439 7.85c-.049.322.059.648.289.878l1.568 1.568c.47.47.706 1.087.706 1.704s-.235 1.233-.706 1.704l-1.611 1.611a.98.98 0 0 1-.837.276c-.47-.07-.802-.48-.968-.925a2.501 2.501 0 1 0-3.214 3.214c.446.166.855.497.925.968a.979.979 0 0 1-.276.837l-1.61 1.61a2.404 2.404 0 0 1-1.705.707 2.402 2.402 0 0 1-1.704-.706l-1.568-1.568a1.026 1.026 0 0 0-.877-.29c-.493.074-.84.504-1.02.968a2.5 2.5 0 1 1-3.237-3.237c.464-.18.894-.527.967-1.02a1.026 1.026 0 0 0-.289-.877l-1.568-1.568A2.402 2.402 0 0 1 1.998 12c0-.617.236-1.234.706-1.704L4.23 8.77c.24-.24.581-.353.917-.303.515.077.877.528 1.073 1.01a2.5 2.5 0 1 0 3.259-3.259c-.482-.196-.933-.558-1.01-1.073-.05-.336.062-.676.303-.917l1.525-1.525A2.402 2.402 0 0 1 12 1.998c.617 0 1.234.236 1.704.706l1.568 1.568c.23.23.556.338.877.29.493-.074.84-.504 1.02-.968a2.5 2.5 0 1 1 3.237 3.237c-.464.18-.894.527-.967 1.02Z"/>' },
  { name: 'flag', category: 'Status', tags: ['feature', 'report', 'mark'], body: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" x2="4" y1="22" y2="15"/>' },
  { name: 'award', category: 'Status', tags: ['badge', 'certification'], body: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>' },
  { name: 'power', category: 'Actions', tags: ['toggle', 'shutdown', 'enable'], body: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/>' },
  { name: 'fingerprint', category: 'Security', tags: ['biometric', 'identity', 'auth'], body: '<path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M17.29 21.02c.12-.6.43-2.3.5-3.02"/><path d="M2 12a10 10 0 0 1 18-6"/><path d="M2 16h.01"/><path d="M21.8 16c.2-2 .131-5.354 0-6"/><path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2"/><path d="M8.65 22c.21-.66.45-1.32.57-2"/><path d="M9 6.8a6 6 0 0 1 9 5.2v2"/>' },
  { name: 'accessibility', category: 'Design', tags: ['a11y', 'wcag', 'inclusive'], body: '<circle cx="16" cy="4" r="1"/><path d="m18 19 1-7-6 1"/><path d="m5 8 3-3 5.5 3-2.36 3.5"/><path d="M4.24 14.5a5 5 0 0 0 6.88 6"/><path d="M13.76 17.5a5 5 0 0 0-6.88-6"/>' },

  // Extended CMS & UI Icons (Lucide-compatible aliases included)
  { name: 'loader', category: 'Status', tags: ['spinner', 'loading', 'wait'], aliases: ['loader-2', 'spinner'], body: '<path d="M21 12a9 9 0 1 1-6.219-8.56"/>' },
  { name: 'plus-circle', category: 'Actions', tags: ['add', 'create', 'new'], body: '<circle cx="12" cy="12" r="10"/><path d="M8 12h8"/><path d="M12 8v8"/>' },
  { name: 'minus-circle', category: 'Actions', tags: ['remove', 'subtract'], body: '<circle cx="12" cy="12" r="10"/><path d="M8 12h8"/>' },
  { name: 'help-circle', category: 'Status', tags: ['question', 'faq', 'support'], body: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>' },
  { name: 'more-horizontal', category: 'Actions', tags: ['ellipsis', 'menu', 'overflow'], aliases: ['ellipsis'], body: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>' },
  { name: 'more-vertical', category: 'Actions', tags: ['ellipsis', 'kebab', 'overflow'], body: '<circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/>' },
  { name: 'grip-vertical', category: 'Layout', tags: ['drag', 'reorder', 'handle'], body: '<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>' },
  { name: 'move', category: 'Actions', tags: ['drag', 'position', 'pan'], body: '<polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="22"/>' },
  { name: 'chevrons-left', category: 'Navigation', tags: ['first', 'collapse-all'], body: '<path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/>' },
  { name: 'chevrons-right', category: 'Navigation', tags: ['last', 'expand-all'], body: '<path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/>' },
  { name: 'arrow-up-right', category: 'Navigation', tags: ['open', 'trend-up', 'link'], body: '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>' },
  { name: 'arrow-down-right', category: 'Navigation', tags: ['trend-down', 'corner'], body: '<path d="m7 7 10 10"/><path d="M17 7v10H7"/>' },
  { name: 'panel-left', category: 'Layout', tags: ['sidebar', 'drawer', 'dock'], body: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/><path d="m14 9-3 3 3 3"/>' },
  { name: 'panel-right', category: 'Layout', tags: ['inspector', 'drawer', 'dock'], body: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/>' },
  { name: 'folder-open', category: 'Files', tags: ['directory', 'browse'], body: '<path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/>' },
  { name: 'folder-plus', category: 'Files', tags: ['new-folder', 'directory'], body: '<path d="M12 10v6"/><path d="M9 13h6"/><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>' },
  { name: 'file-plus', category: 'Files', tags: ['new-file', 'create'], body: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M9 15h6"/><path d="M12 18v-6"/>' },
  { name: 'file-check', category: 'Files', tags: ['approved', 'verified-doc'], body: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="m9 15 2 2 4-4"/>' },
  { name: 'link-2', category: 'Editor', tags: ['url', 'permalink', 'connect'], body: '<path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 1 1 0 10h-2"/><line x1="8" x2="16" y1="12" y2="12"/>' },
  { name: 'unlink', category: 'Editor', tags: ['disconnect', 'detach'], body: '<path d="m18.84 12.25 1.72-1.71h-.02a5.004 5.004 0 0 0-.12-7.07 5.006 5.006 0 0 0-6.95 0l-1.72 1.71"/><path d="m5.17 11.75-1.71 1.71a5.004 5.004 0 0 0 .12 7.07 5.006 5.006 0 0 0 6.95 0l1.71-1.71"/><line x1="8" x2="8" y1="2" y2="5"/><line x1="2" x2="5" y1="8" y2="8"/><line x1="16" x2="16" y1="19" y2="22"/><line x1="19" x2="22" y1="16" y2="16"/>' },
  { name: 'cloud', category: 'Data', tags: ['sync', 'remote', 'hosting'], body: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>' },
  { name: 'upload-cloud', category: 'Actions', tags: ['publish', 'deploy'], body: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M12 12v9"/><path d="m16 16-4-4-4 4"/>' },
  { name: 'download-cloud', category: 'Actions', tags: ['backup', 'pull'], body: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M12 12v9"/><path d="m8 17 4 4 4-4"/>' },
  { name: 'zoom-in', category: 'Media', tags: ['magnify', 'scale'], body: '<circle cx="11" cy="11" r="8"/><line x1="21" x2="16.65" y1="21" y2="16.65"/><line x1="11" x2="11" y1="8" y2="14"/><line x1="8" x2="14" y1="11" y2="11"/>' },
  { name: 'zoom-out', category: 'Media', tags: ['shrink', 'scale'], body: '<circle cx="11" cy="11" r="8"/><line x1="21" x2="16.65" y1="21" y2="16.65"/><line x1="8" x2="14" y1="11" y2="11"/>' },
  { name: 'volume-2', category: 'Media', tags: ['audio', 'sound', 'unmute'], body: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>' },
  { name: 'volume-x', category: 'Media', tags: ['mute', 'silent'], body: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/>' },
  { name: 'wifi', category: 'Status', tags: ['online', 'network', 'signal'], body: '<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.859a10 10 0 0 1 14 0"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/>' },
  { name: 'wifi-off', category: 'Status', tags: ['offline', 'disconnected'], body: '<path d="M12 20h.01"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/><path d="M5 12.859a10 10 0 0 1 5.17-2.69"/><path d="M19 12.859a10 10 0 0 0-2.007-1.523"/><path d="M2 8.82a15 15 0 0 1 4.177-2.643"/><path d="M22 8.82a15 15 0 0 0-11.288-3.764"/><path d="m2 2 20 20"/>' },
  { name: 'log-in', category: 'Users', tags: ['signin', 'auth', 'enter'], body: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" x2="3" y1="12" y2="12"/>' },
  { name: 'log-out', category: 'Users', tags: ['signout', 'exit', 'auth'], body: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>' },
  { name: 'user-plus', category: 'Users', tags: ['invite', 'signup', 'member'], body: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/>' },
  { name: 'user-check', category: 'Users', tags: ['verified-user', 'approved'], body: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/>' },
  { name: 'dollar-sign', category: 'Commerce', tags: ['currency', 'price', 'revenue'], body: '<line x1="12" x2="12" y1="2" y2="22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>' },
  { name: 'percent', category: 'Commerce', tags: ['discount', 'ratio', 'offer'], body: '<line x1="19" x2="5" y1="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>' },
  { name: 'briefcase', category: 'Commerce', tags: ['business', 'work', 'enterprise'], body: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>' },
  { name: 'building', category: 'Commerce', tags: ['org', 'company', 'tenant'], body: '<rect width="16" height="20" x="4" y="2" rx="2" ry="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/>' },
  { name: 'hash', category: 'Editor', tags: ['tag', 'id', 'slug'], body: '<line x1="4" x2="20" y1="9" y2="9"/><line x1="4" x2="20" y1="15" y2="15"/><line x1="10" x2="8" y1="3" y2="21"/><line x1="16" x2="14" y1="3" y2="21"/>' },
  { name: 'at-sign', category: 'Communication', tags: ['mention', 'email', 'handle'], body: '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>' },
  { name: 'flame', category: 'Status', tags: ['trending', 'hot', 'popular'], body: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>' },
  { name: 'bookmark-check', category: 'Actions', tags: ['saved', 'pinned'], body: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2Z"/><path d="m9 10 2 2 4-4"/>' },
  { name: 'code-2', category: 'Development', tags: ['source', 'script', 'dev'], aliases: ['code2'], body: '<path d="m18 16 4-4-4-4"/><path d="m6 8-4 4 4 4"/><path d="m14.5 4-5 16"/>' },
  { name: 'archive', category: 'Files', tags: ['box', 'store', 'backup'], body: '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>' },
  { name: 'arrow-right-left', category: 'Navigation', tags: ['swap', 'exchange', 'sync'], body: '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>' },
  { name: 'badge-check', category: 'Status', tags: ['verified', 'certified', 'approved'], body: '<path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/>' },
  { name: 'book-open', category: 'Files', tags: ['docs', 'guide', 'read'], body: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>' },
  { name: 'boxes', category: 'Development', tags: ['modules', 'packages', 'bundle'], body: '<path d="M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3-4.03 2.42Z"/><path d="m7 16.5-4.74-2.85"/><path d="m7 16.5 5-3"/><path d="M7 16.5v5.17"/><path d="M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5l-5 3Z"/><path d="m17 16.5-5-3"/><path d="m17 16.5 4.74-2.85"/><path d="M17 16.5v5.17"/><path d="M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0l-3 1.8Z"/><path d="M12 8 7.26 5.15"/><path d="m12 8 4.74-2.85"/><path d="M12 13.5V8"/>' },
  { name: 'calculator', category: 'Commerce', tags: ['math', 'pricing', 'compute'], body: '<rect width="16" height="20" x="4" y="2" rx="2"/><line x1="8" x2="16" y1="6" y2="6"/><line x1="16" x2="16" y1="14" y2="18"/><path d="M16 10h.01"/><path d="M12 10h.01"/><path d="M8 10h.01"/><path d="M12 14h.01"/><path d="M8 14h.01"/><path d="M12 18h.01"/><path d="M8 18h.01"/>' },
  { name: 'calendar-clock', category: 'Editor', tags: ['schedule', 'cron', 'event'], body: '<path d="M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h5"/><path d="M17.5 17.5 16 16.3V14"/><circle cx="16" cy="16" r="6"/>' },
  { name: 'command', category: 'Development', tags: ['shortcut', 'palette', 'key'], body: '<path d="M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3"/>' },
  { name: 'file-edit', category: 'Files', tags: ['draft', 'write', 'modify'], body: '<path d="M4 13.5V4a2 2 0 0 1 2-2h8.5L20 7.5V20a2 2 0 0 1-2 2h-5.5"/><polyline points="14 2 14 8 20 8"/><path d="M10.42 12.61a2.1 2.1 0 1 1 2.97 2.97L7.95 21 4 22l.99-3.95 5.43-5.44Z"/>' },
  { name: 'file-json', category: 'Files', tags: ['config', 'schema', 'manifest'], body: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 12a1 1 0 0 0-1 1v1a1 1 0 0 1-1 1 1 1 0 0 1 1 1v1a1 1 0 0 0 1 1"/><path d="M14 18a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1 1 1 0 0 1-1-1v-1a1 1 0 0 0-1-1"/>' },
  { name: 'files', category: 'Files', tags: ['documents', 'collection', 'batch'], body: '<path d="M20 7h-3a2 2 0 0 1-2-2V2"/><path d="M9 18a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h7l4 4v10a2 2 0 0 1-2 2Z"/><path d="M3 7.6v12.8A1.6 1.6 0 0 0 4.6 22h9.8"/>' },
  { name: 'film', category: 'Media', tags: ['cinema', 'movie', 'review'], body: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18"/><path d="M3 7.5h4"/><path d="M3 12h18"/><path d="M3 16.5h4"/><path d="M17 3v18"/><path d="M17 7.5h4"/><path d="M17 16.5h4"/>' },
  { name: 'flask-conical', category: 'Development', tags: ['test', 'experiment', 'sandbox'], body: '<path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2"/><path d="M8.5 2h7"/><path d="M7 16h10"/>' },
  { name: 'folder-check', category: 'Files', tags: ['validated', 'approved', 'directory'], body: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/><path d="m9 13 2 2 4-4"/>' },
  { name: 'folder-tree', category: 'Files', tags: ['hierarchy', 'structure', 'repo'], body: '<path d="M20 10a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2.5a1 1 0 0 1-.8-.4l-.9-1.2A1 1 0 0 0 15 3h-2a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1Z"/><path d="M20 21a1 1 0 0 0 1-1v-3a1 1 0 0 0-1-1h-2.9a1 1 0 0 1-.88-.55l-.42-.85a1 1 0 0 0-.92-.6H13a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1Z"/><path d="M3 5a2 2 0 0 0 2 2h3"/><path d="M3 3v13a2 2 0 0 0 2 2h3"/>' },
  { name: 'folder-up', category: 'Files', tags: ['upload', 'import', 'directory'], body: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/><path d="M12 10v6"/><path d="m9 13 3-3 3 3"/>' },
  { name: 'gift', category: 'Commerce', tags: ['reward', 'bonus', 'promo'], body: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>' },
  { name: 'git-compare-arrows', category: 'Development', tags: ['diff', 'compare', 'merge'], body: '<circle cx="5" cy="6" r="3"/><path d="M12 6h5a2 2 0 0 1 2 2v7"/><path d="m15 9-3-3 3-3"/><circle cx="19" cy="18" r="3"/><path d="M12 18H7a2 2 0 0 1-2-2V9"/><path d="m9 15 3 3-3 3"/>' },
  { name: 'headphones', category: 'Media', tags: ['audio', 'support', 'podcast'], body: '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>' },
  { name: 'image-off', category: 'Media', tags: ['missing', 'broken', 'placeholder'], body: '<line x1="2" x2="22" y1="2" y2="22"/><path d="M10.41 10.41a2 2 0 1 1-2.83-2.83"/><line x1="13.5" x2="6" y1="13.5" y2="21"/><line x1="18" x2="21" y1="12" y2="15"/><path d="M3.59 3.59A1.99 1.99 0 0 0 3 5v14a2 2 0 0 0 2 2h14c.55 0 1.052-.22 1.41-.59"/><path d="M21 15V5a2 2 0 0 0-2-2H9"/>' },
  { name: 'inbox', category: 'Communication', tags: ['queue', 'messages', 'empty'], body: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>' },
  { name: 'key-round', category: 'Security', tags: ['auth', 'secret', 'token'], body: '<path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"/><circle cx="16.5" cy="7.5" r=".5"/>' },
  { name: 'lightbulb', category: 'AI', tags: ['idea', 'hint', 'tip'], body: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>' },
  { name: 'list-checks', category: 'Editor', tags: ['checklist', 'todo', 'audit'], body: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>' },
  { name: 'navigation', category: 'Navigation', tags: ['route', 'cursor', 'compass'], body: '<polygon points="3 11 22 2 13 21 11 13 3 11"/>' },
  { name: 'newspaper', category: 'Files', tags: ['article', 'blog', 'press'], body: '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8"/><path d="M15 18h-5"/><path d="M10 6h8v4h-8V6Z"/>' },
  { name: 'package-plus', category: 'Development', tags: ['install', 'plugin', 'add'], body: '<path d="M16 16h6"/><path d="M19 13v6"/><path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14"/><path d="m7.5 4.27 9 5.15"/><polyline points="3.29 7 12 12 20.71 7"/><line x1="12" x2="12" y1="22" y2="12"/>' },
  { name: 'phone', category: 'Communication', tags: ['call', 'contact', 'support'], body: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>' },
  { name: 'power-off', category: 'Actions', tags: ['disable', 'shutdown', 'stop'], body: '<path d="M18.36 6.64A9 9 0 0 1 20.77 15"/><path d="M6.16 6.16a9 9 0 1 0 12.68 12.68"/><path d="M12 2v4"/><path d="m2 2 20 20"/>' },
  { name: 'radio', category: 'Communication', tags: ['live', 'broadcast', 'stream'], body: '<path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/>' },
  { name: 'receipt', category: 'Commerce', tags: ['invoice', 'billing', 'order'], body: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>' },
  { name: 'rows-3', category: 'Layout', tags: ['list', 'table', 'stack'], aliases: ['rows3'], body: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M21 9H3"/><path d="M21 15H3"/>' },
  { name: 'search-check', category: 'Actions', tags: ['audit', 'verify', 'seo'], body: '<path d="m8 11 2 2 4-4"/><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>' },
  { name: 'shopping-bag', category: 'Commerce', tags: ['store', 'order', 'retail'], body: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>' },
  { name: 'square-kanban', category: 'Layout', tags: ['board', 'tasks', 'workflow'], body: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M8 7v7"/><path d="M12 7v4"/><path d="M16 7v9"/>' },
  { name: 'store', category: 'Commerce', tags: ['shop', 'marketplace', 'vendor'], body: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/>' },
  { name: 'timer', category: 'Status', tags: ['stopwatch', 'latency', 'duration'], body: '<line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/>' },
  { name: 'trending-up', category: 'Data', tags: ['growth', 'analytics', 'metrics'], body: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>' },
  { name: 'truck', category: 'Commerce', tags: ['shipping', 'delivery', 'logistics'], body: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>' },
  { name: 'webhook', category: 'Development', tags: ['api', 'event', 'callback'], body: '<path d="M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2"/><path d="m6 17 3.13-5.78c.53-.97.1-2.18-.5-3.1a4 4 0 1 1 6.89-4.06"/><path d="m12 6 3.13 5.73C15.66 12.7 16.9 13 18 13a4 4 0 0 1 0 8"/>' },
  { name: 'wrap-text', category: 'Editor', tags: ['paragraph', 'format', 'line'], body: '<line x1="3" x2="21" y1="6" y2="6"/><path d="M3 12h15a3 3 0 1 1 0 6h-4"/><polyline points="16 16 14 18 16 20"/><line x1="3" x2="10" y1="18" y2="18"/>' },
  // Expanded Core Studio & CMS Icon Pack (+50 distinct icons)
  { name: 'anchor', category: 'Navigation', tags: ['link', 'hash', 'pin'], body: '<path d="M12 22V8"/><path d="M5 12H2a10 10 0 0 0 20 0h-3"/><circle cx="12" cy="5" r="3"/>' },
  { name: 'aperture', category: 'Design', tags: ['camera', 'focus', 'lens'], body: '<circle cx="12" cy="12" r="10"/><path d="m14.31 8 5.74 9.94"/><path d="M9.69 8h11.48"/><path d="m7.38 12 5.74-9.94"/><path d="M9.69 16 3.95 6.06"/><path d="M14.31 16H2.83"/><path d="m16.62 12-5.74 9.94"/>' },
  { name: 'app-window', category: 'Layout', tags: ['browser', 'screen', 'ui'], body: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M10 4v4"/><path d="M2 8h20"/><path d="M6 4v4"/>' },
  { name: 'atom', category: 'AI', tags: ['science', 'react', 'core'], body: '<circle cx="12" cy="12" r="1"/><path d="M20.2 20.2c2.04-2.03.02-7.36-4.5-11.9-4.54-4.52-9.87-6.54-11.9-4.5-2.04 2.03-.02 7.36 4.5 11.9 4.54 4.52 9.87 6.54 11.9 4.5Z"/><path d="M15.7 15.7c4.52-4.54 6.54-9.87 4.5-11.9-2.03-2.04-7.36-.02-11.9 4.5-4.52 4.54-6.54 9.87-4.5 11.9 2.03 2.04 7.36.02 11.9-4.5Z"/>' },
  { name: 'ban', category: 'Status', tags: ['block', 'deny', 'forbidden'], body: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>' },
  { name: 'binary', category: 'Development', tags: ['bits', 'data', 'code'], body: '<rect x="14" y="14" width="4" height="6" rx="2"/><rect x="6" y="4" width="4" height="6" rx="2"/><path d="M6 20h4"/><path d="M14 10h4"/><path d="M6 14h2v6"/><path d="M14 4h2v6"/>' },
  { name: 'blocks', category: 'Layout', tags: ['builder', 'components', 'modules'], body: '<rect width="7" height="7" x="14" y="3" rx="1"/><path d="M10 21V8a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5a1 1 0 0 0-1-1H3"/>' },
  { name: 'braces', category: 'Development', tags: ['json', 'object', 'schema'], body: '<path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1"/><path d="M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1"/>' },
  { name: 'brackets', category: 'Development', tags: ['array', 'code', 'syntax'], body: '<path d="M16 3h3v18h-3"/><path d="M8 21H5V3h3"/>' },
  { name: 'brain', category: 'AI', tags: ['neural', 'model', 'intelligence'], body: '<path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z"/><path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z"/><path d="M12 5v13"/>' },
  { name: 'brush', category: 'Design', tags: ['paint', 'theme', 'style'], body: '<path d="m9.06 11.9 8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08"/><path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z"/>' },
  { name: 'calendar-check', category: 'Status', tags: ['schedule', 'done', 'event'], body: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/>' },
  { name: 'calendar-days', category: 'Status', tags: ['dates', 'planner', 'month'], body: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/><path d="M16 18h.01"/>' },
  { name: 'chart-area', category: 'Data', tags: ['analytics', 'metrics', 'trend'], body: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M7 11.207a.5.5 0 0 1 .146-.353l2-2a.5.5 0 0 1 .708 0l3.292 3.292a.5.5 0 0 0 .708 0l4.292-4.292a.5.5 0 0 1 .854.353V16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1z"/>' },
  { name: 'chart-scatter', category: 'Data', tags: ['correlation', 'points', 'stats'], body: '<circle cx="7.5" cy="7.5" r=".5"/><circle cx="18.5" cy="5.5" r=".5"/><circle cx="11.5" cy="11.5" r=".5"/><circle cx="7.5" cy="16.5" r=".5"/><circle cx="17.5" cy="14.5" r=".5"/><path d="M3 3v16a2 2 0 0 0 2 2h16"/>' },
  { name: 'clipboard', category: 'Actions', tags: ['paste', 'copy', 'buffer'], body: '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>' },
  { name: 'coins', category: 'Commerce', tags: ['currency', 'tokens', 'billing'], body: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/><path d="m16.71 13.88.7.71-2.82 2.82"/>' },
  { name: 'contrast', category: 'Design', tags: ['accessibility', 'wcag', 'theme'], body: '<circle cx="12" cy="12" r="10"/><path d="M12 18a6 6 0 0 0 0-12v12z"/>' },
  { name: 'cookie', category: 'Security', tags: ['privacy', 'gdpr', 'consent'], body: '<path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5"/><path d="M8.5 8.5v.01"/><path d="M16 15.5v.01"/><path d="M12 12v.01"/><path d="M11 17v.01"/><path d="M7 14v.01"/>' },
  { name: 'corner-down-right', category: 'Navigation', tags: ['reply', 'indent', 'enter'], body: '<polyline points="15 10 20 15 15 20"/><path d="M4 4v7a4 4 0 0 0 4 4h12"/>' },
  { name: 'cpu-alt', category: 'Development', tags: ['processor', 'compute', 'worker'], body: '<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M12 2v3"/><path d="M12 19v3"/><path d="M2 12h3"/><path d="M19 12h3"/>' },
  { name: 'eraser', category: 'Editor', tags: ['clear', 'reset', 'clean'], body: '<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>' },
  { name: 'file-archive', category: 'Files', tags: ['zip', 'bundle', 'tarball'], body: '<path d="M10 12v-1"/><path d="M10 18v-2"/><path d="M10 7V6"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M15.5 22H18a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v16a2 2 0 0 0 .274 1.01"/><circle cx="10" cy="20" r="2"/>' },
  { name: 'file-spreadsheet', category: 'Data', tags: ['csv', 'excel', 'table'], body: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M8 13h2"/><path d="M14 13h2"/><path d="M8 17h2"/><path d="M14 17h2"/>' },
  { name: 'folder-sync', category: 'Files', tags: ['backup', 'mirror', 'sync'], body: '<path d="M9 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v.5"/><path d="M12 10v4h4"/><path d="m12 14 1.535-1.605a5 5 0 0 1 8 1.5"/><path d="M22 22v-4h-4"/><path d="m22 18-1.535 1.605a5 5 0 0 1-8-1.5"/>' },
  { name: 'git-commit', category: 'Development', tags: ['revision', 'version', 'snapshot'], body: '<circle cx="12" cy="12" r="3"/><line x1="3" x2="9" y1="12" y2="12"/><line x1="15" x2="21" y1="12" y2="12"/>' },
  { name: 'git-merge', category: 'Development', tags: ['combine', 'pr', 'branch'], body: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 21V9a9 9 0 0 0 9 9"/>' },
  { name: 'git-pull-request', category: 'Development', tags: ['review', 'pr', 'change'], body: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><line x1="6" x2="6" y1="9" y2="21"/>' },
  { name: 'globe-lock', category: 'Security', tags: ['https', 'ssl', 'domain'], body: '<path d="M15.686 15A14.5 14.5 0 0 1 12 22a14.5 14.5 0 0 1 0-20 10 10 0 1 0 9.542 13"/><path d="M2 12h8.5"/><path d="M20 6V4a2 2 0 1 0-4 0v2"/><rect width="8" height="5" x="14" y="6" rx="1"/>' },
  { name: 'hammer', category: 'Development', tags: ['build', 'compile', 'tool'], body: '<path d="m15 12-8.373 8.373a1 1 0 1 1-3-3L12 9"/><path d="m18 15 4-4"/><path d="m21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172V7l-2.26-2.26a6 6 0 0 0-4.202-1.756L9 2.96l.92.82A6.18 6.18 0 0 1 12 8.4V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5"/>' },
  { name: 'heading', category: 'Editor', tags: ['title', 'h1', 'typography'], body: '<path d="M6 12h12"/><path d="M6 20V4"/><path d="M18 20V4"/>' },
  { name: 'highlighter', category: 'Editor', tags: ['mark', 'annotate', 'note'], body: '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>' },
  { name: 'kanban', category: 'Layout', tags: ['pipeline', 'stages', 'agile'], body: '<path d="M6 5v11"/><path d="M12 5v6"/><path d="M18 5v14"/>' },
  { name: 'languages', category: 'Communication', tags: ['i18n', 'translate', 'locale'], body: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>' },
  { name: 'layout-template', category: 'Layout', tags: ['wireframe', 'blueprint', 'slot'], body: '<rect width="18" height="7" x="3" y="3" rx="1"/><rect width="9" height="7" x="3" y="14" rx="1"/><rect width="5" height="7" x="16" y="14" rx="1"/>' },
  { name: 'lock-keyhole', category: 'Security', tags: ['private', 'vault', 'encrypt'], body: '<circle cx="12" cy="16" r="1"/><rect x="3" y="10" width="18" height="12" rx="2"/><path d="M7 10V7a5 5 0 0 1 10 0v3"/>' },
  { name: 'map', category: 'Navigation', tags: ['sitemap', 'geo', 'region'], body: '<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/>' },
  { name: 'megaphone', category: 'Communication', tags: ['announcement', 'banner', 'campaign'], body: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>' },
  { name: 'message-circle', category: 'Communication', tags: ['chat', 'comment', 'support'], body: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>' },
  { name: 'mic', category: 'Media', tags: ['voice', 'audio', 'speech'], body: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/>' },
  { name: 'orbit', category: 'AI', tags: ['agents', 'ecosystem', 'cycle'], body: '<circle cx="12" cy="12" r="3"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><path d="M10.4 21.9a10 10 0 0 0 9.941-15.416"/><path d="M13.5 2.1a10 10 0 0 0-9.841 15.416"/>' },
  { name: 'radar', category: 'Data', tags: ['monitor', 'scan', 'telemetry'], body: '<path d="M19.07 4.93A10 10 0 0 0 6.99 3.34"/><path d="M4 6h.01"/><path d="M2.29 9.62A10 10 0 1 0 21.31 8.35"/><path d="M16.24 7.76A6 6 0 1 0 8.23 16.67"/><path d="M12 18h.01"/><path d="M17.99 11.66A6 6 0 0 1 15.77 16.67"/><circle cx="12" cy="12" r="2"/><path d="m13.41 10.59 5.66-5.66"/>' },
  { name: 'scale', category: 'Security', tags: ['policy', 'compliance', 'balance'], body: '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>' },
  { name: 'scan', category: 'Actions', tags: ['inspect', 'audit', 'verify'], body: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/>' },
  { name: 'shield-off', category: 'Security', tags: ['unprotected', 'disabled', 'warning'], body: '<path d="m2 2 20 20"/><path d="M5 5a1 1 0 0 0-1 1v7c0 5 3.5 7.5 7.67 8.94a1 1 0 0 0 .67.01c2.35-.82 4.48-1.97 5.9-3.71"/><path d="M9.309 3.652A12.252 12.252 0 0 0 11.24 2.28a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1v7a9.784 9.784 0 0 1-.08 1.264"/>' },
  { name: 'sparkle', category: 'AI', tags: ['magic', 'generate', 'prompt'], body: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>' },
  { name: 'split', category: 'Layout', tags: ['columns', 'diff', 'divide'], body: '<path d="M16 3h5v5"/><path d="M8 3H3v5"/><path d="M12 22v-8.3a4 4 0 0 0-1.172-2.872L3 3"/><path d="m15 9 6-6"/>' },
  { name: 'strikethrough', category: 'Editor', tags: ['text', 'format', 'delete'], body: '<path d="M16 4H9a3 3 0 0 0-2.83 4"/><path d="M14 12a4 4 0 0 1 0 8H6"/><line x1="4" x2="20" y1="12" y2="12"/>' },
  { name: 'target', category: 'Data', tags: ['goal', 'focus', 'conversion'], body: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>' },
  { name: 'underline', category: 'Editor', tags: ['text', 'format', 'style'], body: '<path d="M6 4v6a6 6 0 0 0 12 0V4"/><line x1="4" x2="20" y1="20" y2="20"/>' },
  { name: 'user-cog', category: 'Users', tags: ['admin', 'role', 'permissions'], body: '<circle cx="10" cy="7" r="4"/><path d="M10.3 15H7a4 4 0 0 0-4 4v2"/><circle cx="18" cy="16" r="3"/><path d="M18 12v1"/><path d="M18 19v1"/><path d="m21.5 14-.9.5"/><path d="m15.4 17.5-.9.5"/><path d="m21.5 18-.9-.5"/><path d="m15.4 14.5-.9-.5"/>' },
  { name: 'wallet', category: 'Commerce', tags: ['payment', 'balance', 'billing'], body: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>' },
  { name: 'wand-sparkles', category: 'Design', tags: ['magic', 'theme', 'polish'], body: '<path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72Z"/><path d="m14 7 3 3"/><path d="M5 6v4"/><path d="M19 14v4"/><path d="M10 2v2"/><path d="M7 8H3"/><path d="M21 16h-4"/><path d="M11 3H9"/>' },
  { name: 'align-justify', category: 'Editor', tags: ['text', 'paragraph', 'format'], body: '<line x1="3" x2="21" y1="6" y2="6"/><line x1="3" x2="21" y1="12" y2="12"/><line x1="3" x2="21" y1="18" y2="18"/>' },
  { name: 'arrow-down-left', category: 'Navigation', tags: ['diagonal', 'direction', 'inbound'], body: '<path d="M17 7 7 17"/><path d="M17 17H7V7"/>' },
  { name: 'arrow-up-left', category: 'Navigation', tags: ['diagonal', 'direction', 'back'], body: '<path d="M7 17V7h10"/><path d="M17 17 7 7"/>' },
  { name: 'banknote', category: 'Commerce', tags: ['cash', 'money', 'payout'], body: '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>' },
  { name: 'barcode', category: 'Commerce', tags: ['sku', 'product', 'inventory'], body: '<path d="M3 5v14"/><path d="M8 5v14"/><path d="M12 5v14"/><path d="M17 5v14"/><path d="M21 5v14"/>' },
  { name: 'bell-off', category: 'Status', tags: ['mute', 'silent', 'notification'], body: '<path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5"/><path d="M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="m2 2 20 20"/>' },
  { name: 'bell-ring', category: 'Status', tags: ['alert', 'active', 'notification'], body: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="M4 2C2.8 3.7 2 5.7 2 8"/><path d="M22 8c0-2.3-.8-4.3-2-6"/>' },
  { name: 'blend', category: 'Design', tags: ['mix', 'layers', 'composite'], body: '<circle cx="9" cy="9" r="7"/><circle cx="15" cy="15" r="7"/>' },
  { name: 'calendar-x', category: 'Status', tags: ['cancel', 'schedule', 'event'], body: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m14 14-4 4"/><path d="m10 14 4 4"/>' },
  { name: 'chart-candlestick', category: 'Data', tags: ['finance', 'range', 'ohlc'], body: '<path d="M9 5v4"/><rect width="4" height="6" x="7" y="9" rx="1"/><path d="M9 15v2"/><path d="M17 3v2"/><rect width="4" height="8" x="15" y="5" rx="1"/><path d="M17 13v3"/><path d="M3 3v16a2 2 0 0 0 2 2h16"/>' },
  { name: 'chart-column-stacked', category: 'Data', tags: ['bars', 'stacked', 'analytics'], body: '<path d="M11 13H7"/><path d="M19 9h-4"/><path d="M3 3v16a2 2 0 0 0 2 2h16"/><rect x="15" y="5" width="4" height="12" rx="1"/><rect x="7" y="8" width="4" height="9" rx="1"/>' },
  { name: 'chart-gantt', category: 'Data', tags: ['timeline', 'roadmap', 'schedule'], body: '<path d="M10 6h8"/><path d="M12 16h6"/><path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M8 11h7"/>' },
  { name: 'check-check', category: 'Actions', tags: ['double', 'read', 'confirmed'], body: '<path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/>' },
  { name: 'circle-dot', category: 'Status', tags: ['radio', 'active', 'point'], body: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="1"/>' },
  { name: 'circle-slash', category: 'Status', tags: ['blocked', 'disabled', 'void'], body: '<circle cx="12" cy="12" r="10"/><line x1="9" x2="15" y1="15" y2="9"/>' },
  { name: 'clock-alert', category: 'Status', tags: ['overdue', 'timeout', 'sla'], body: '<path d="M12 6v6l4 2"/><path d="M16 21.16a10 10 0 1 1 5-13.516"/><path d="M20 11.5v6"/><path d="M20 21.5h.01"/>' },
  { name: 'code-square', category: 'Development', tags: ['snippet', 'embed', 'widget'], body: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="m10 10-2 2 2 2"/><path d="m14 14 2-2-2-2"/>' },
  { name: 'corner-down-left', category: 'Navigation', tags: ['return', 'enter', 'back'], body: '<polyline points="9 10 4 15 9 20"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/>' },
  { name: 'corner-up-left', category: 'Navigation', tags: ['undo', 'parent', 'reply'], body: '<polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>' },
  { name: 'corner-up-right', category: 'Navigation', tags: ['forward', 'branch', 'skip'], body: '<polyline points="15 14 20 9 15 4"/><path d="M4 20v-7a4 4 0 0 1 4-4h12"/>' },
  { name: 'crosshair', category: 'Actions', tags: ['aim', 'precision', 'center'], body: '<circle cx="12" cy="12" r="10"/><line x1="22" x2="18" y1="12" y2="12"/><line x1="6" x2="2" y1="12" y2="12"/><line x1="12" x2="12" y1="6" y2="2"/><line x1="12" x2="12" y1="22" y2="18"/>' },
  { name: 'file-audio', category: 'Files', tags: ['sound', 'mp3', 'podcast'], body: '<path d="M17.5 22h.5a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v3"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M2 19a2 2 0 1 1 4 0v1a2 2 0 1 1-4 0v-4a6 6 0 0 1 12 0v4a2 2 0 1 1-4 0v-1a2 2 0 1 1 4 0"/>' },
  { name: 'file-diff', category: 'Development', tags: ['patch', 'changes', 'compare'], body: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M12 3v6h6"/><path d="M9 13h6"/><path d="M12 10v6"/><path d="M9 17h6"/>' },
  { name: 'file-image', category: 'Files', tags: ['photo', 'asset', 'png'], body: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><circle cx="10" cy="12" r="2"/><path d="m20 17-1.296-1.296a2.41 2.41 0 0 0-3.408 0L9 22"/>' },
  { name: 'file-lock', category: 'Files', tags: ['encrypted', 'private', 'vault'], body: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><rect width="8" height="5" x="8" y="13" rx="1"/><path d="M10 13v-2a2 2 0 1 1 4 0v2"/>' },
  { name: 'file-video', category: 'Files', tags: ['mp4', 'clip', 'media'], body: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="m10 11 5 3-5 3v-6Z"/>' },
  { name: 'focus', category: 'Actions', tags: ['zoom', 'spotlight', 'target'], body: '<circle cx="12" cy="12" r="3"/><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/>' },
  { name: 'folder-lock', category: 'Files', tags: ['protected', 'restricted', 'acl'], body: '<rect width="8" height="5" x="14" y="17" rx="1"/><path d="M10 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v2.5"/><path d="M20 17v-2a2 2 0 1 0-4 0v2"/>' },
  { name: 'folder-minus', category: 'Files', tags: ['remove', 'unlink', 'directory'], body: '<path d="M9 13h6"/><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>' },
  { name: 'frame', category: 'Design', tags: ['artboard', 'canvas', 'bounds'], body: '<line x1="22" x2="2" y1="6" y2="6"/><line x1="22" x2="2" y1="18" y2="18"/><line x1="6" x2="6" y1="2" y2="22"/><line x1="18" x2="18" y1="2" y2="22"/>' },
  { name: 'git-compare', category: 'Development', tags: ['diff', 'sync', 'reconcile'], body: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><path d="M11 18H8a2 2 0 0 1-2-2V9"/>' },
  { name: 'git-fork', category: 'Development', tags: ['clone', 'split', 'repo'], body: '<circle cx="12" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><path d="M18 9v2c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1V9"/><path d="M12 12v3"/>' },
  { name: 'grid-2x2', category: 'Layout', tags: ['quad', 'tiles', 'matrix'], body: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 12h18"/><path d="M12 3v18"/>' },
  { name: 'hourglass', category: 'Status', tags: ['wait', 'pending', 'latency'], body: '<path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/>' },
  { name: 'infinity', category: 'AI', tags: ['loop', 'continuous', 'forever'], body: '<path d="M12 12c-2-2.67-4-4-6-4a4 4 0 1 0 0 8c2 0 4-1.33 6-4Zm0 0c2 2.67 4 4 6 4a4 4 0 0 0 0-8c-2 0-4 1.33-6 4Z"/>' },
  { name: 'laptop', category: 'Development', tags: ['desktop', 'device', 'preview'], body: '<path d="M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16"/>' },
  { name: 'list-filter', category: 'Actions', tags: ['narrow', 'refine', 'query'], body: '<path d="M3 6h18"/><path d="M7 12h10"/><path d="M10 18h4"/>' },
  { name: 'list-ordered', category: 'Editor', tags: ['numbered', 'sequence', 'steps'], body: '<line x1="10" x2="21" y1="6" y2="6"/><line x1="10" x2="21" y1="12" y2="12"/><line x1="10" x2="21" y1="18" y2="18"/><path d="M4 6h1v4"/><path d="M4 10h2"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>' },
  { name: 'list-tree', category: 'Layout', tags: ['hierarchy', 'nested', 'outline'], body: '<path d="M21 12h-8"/><path d="M21 6H8"/><path d="M21 18h-8"/><path d="M3 6v4c0 1.1.9 2 2 2h3"/><path d="M3 10v6c0 1.1.9 2 2 2h3"/>' },
  { name: 'message-square-plus', category: 'Communication', tags: ['new-chat', 'feedback', 'note'], body: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M12 7v6"/><path d="M9 10h6"/>' },
  { name: 'milestone', category: 'Navigation', tags: ['checkpoint', 'phase', 'release'], body: '<path d="M12 13v8"/><path d="M12 3v3"/><path d="M4 6a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1h13a2 2 0 0 0 1.152-.365l3.424-2.317a1 1 0 0 0 0-1.635l-3.424-2.318A2 2 0 0 0 17 6z"/>' },
  { name: 'monitor-check', category: 'Status', tags: ['healthy', 'online', 'verified'], body: '<path d="m9 10 2 2 4-4"/><rect width="20" height="14" x="2" y="3" rx="2"/><path d="M12 17v4"/><path d="M8 21h8"/>' },
  { name: 'panel-bottom', category: 'Layout', tags: ['drawer', 'tray', 'console'], body: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 15h18"/>' },
  { name: 'panel-top', category: 'Layout', tags: ['header', 'toolbar', 'bar'], body: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/>' },
  { name: 'pipette', category: 'Design', tags: ['eyedropper', 'color', 'sample'], body: '<path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/>' },
  { name: 'qr-code', category: 'Commerce', tags: ['scan', 'mobile', 'auth'], body: '<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/>' },
  { name: 'route', category: 'Navigation', tags: ['path', 'redirect', 'endpoint'], body: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>' },
  { name: 'router', category: 'Development', tags: ['gateway', 'proxy', 'network'], body: '<rect width="20" height="8" x="2" y="14" rx="2"/><path d="M6.01 18H6"/><path d="M10.01 18H10"/><path d="M15 10v4"/><path d="M17.84 7.17a4 4 0 0 0-5.66 0"/><path d="M20.66 4.34a8 8 0 0 0-11.31 0"/>' },
  { name: 'ruler', category: 'Design', tags: ['measure', 'spacing', 'tokens'], body: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/>' },
  { name: 'satellite', category: 'Communication', tags: ['broadcast', 'remote', 'edge'], body: '<path d="M13 7 9 3 5 7l4 4"/><path d="m17 11 4 4-4 4-4-4"/><path d="m8 12 4 4 6-6-4-4Z"/><path d="m16 8 3-3"/><path d="M9 21a6 6 0 0 0-6-6"/>' },
  { name: 'scan-search', category: 'AI', tags: ['analyze', 'inspect', 'ocr'], body: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/><path d="m16 16-1.9-1.9"/>' },
  { name: 'scissors', category: 'Editor', tags: ['cut', 'trim', 'split'], body: '<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>' },
  { name: 'shapes', category: 'Design', tags: ['geometry', 'vector', 'assets'], body: '<path d="M8.3 10a.7.7 0 0 1-.626-1.079L11.4 3a.7.7 0 0 1 1.198-.043L16.3 8.9a.7.7 0 0 1-.572 1.1Z"/><rect x="3" y="14" width="7" height="7" rx="1"/><circle cx="17.5" cy="17.5" r="3.5"/>' },
  { name: 'sigma', category: 'Data', tags: ['sum', 'formula', 'aggregate'], body: '<path d="M18 7V5a1 1 0 0 0-1-1H6.5a.5.5 0 0 0-.4.8l4.5 6a2 2 0 0 1 0 2.4l-4.5 6a.5.5 0 0 0 .4.8H17a1 1 0 0 0 1-1v-2"/>' },
  { name: 'table-2', category: 'Data', tags: ['grid', 'spreadsheet', 'rows'], body: '<path d="M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18"/>' },
  { name: 'thumbs-down', category: 'Actions', tags: ['dislike', 'reject', 'feedback'], body: '<path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"/>' },
  { name: 'thumbs-up', category: 'Actions', tags: ['like', 'approve', 'feedback'], body: '<path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/>' },
  { name: 'ticket', category: 'Commerce', tags: ['coupon', 'promo', 'support'], body: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>' },
  { name: 'trending-down', category: 'Data', tags: ['decline', 'drop', 'loss'], body: '<polyline points="22 17 13.5 8.5 8.5 13.5 2 7"/><polyline points="16 17 22 17 22 11"/>' },
  { name: 'waypoints', category: 'AI', tags: ['nodes', 'graph', 'orchestration'], body: '<circle cx="12" cy="4.5" r="2.5"/><path d="m10.2 6.3-3.9 3.9"/><circle cx="4.5" cy="12" r="2.5"/><path d="M7 12h10"/><circle cx="19.5" cy="12" r="2.5"/><path d="m13.8 17.7 3.9-3.9"/><circle cx="12" cy="19.5" r="2.5"/>' },
];

const iconMap = new Map<string, ValdevraIconDefinition>();
const aliasMap = new Map<string, string>();
const favoritesSet = new Set<string>();
const recentList: string[] = [];
const registryListeners = new Set<() => void>();

function notifyRegistry() {
  registryListeners.forEach((fn) => fn());
}

function seedBuiltInIcons() {
  for (const icon of BUILTIN_ICONS) {
    const key = normalizeName(icon.name);
    iconMap.set(key, {
      ...icon,
      name: key,
      viewBox: icon.viewBox ?? '0 0 24 24',
      license: icon.license ?? 'MIT',
      author: icon.author ?? 'Valdevra Icons',
      custom: false,
    });
    if (icon.aliases) {
      for (const alias of icon.aliases) {
        aliasMap.set(normalizeName(alias), key);
      }
    }
  }

  // Common Lucide icon-name aliases resolving to existing built-in glyphs
  const EXTRA_ALIASES: Readonly<Record<string, string>> = {
    'check-circle-2': 'check-circle',
    'bar-chart-3': 'bar-chart',
    'trash-2': 'trash',
    'edit-2': 'edit',
    'edit-3': 'edit',
    'share-2': 'share',
    'rotate-ccw': 'undo',
    'rotate-cw': 'redo',
    'wand-2': 'sparkles',
    'layout-dashboard': 'layout-grid',
    'alert-octagon': 'x-circle',
    'settings-2': 'sliders',
    'shield-alert': 'shield',
    'panel-left-open': 'panel-left',
    'panel-left-close': 'panel-left',
    'columns-2': 'columns',
    'file-code-2': 'file-code',
    'file-plus-2': 'file-plus',
    'maximize-2': 'maximize',
    'minimize-2': 'minimize',
  };
  for (const [alias, target] of Object.entries(EXTRA_ALIASES)) {
    const normTarget = normalizeName(target);
    if (iconMap.has(normTarget)) {
      aliasMap.set(normalizeName(alias), normTarget);
    }
  }
}

seedBuiltInIcons();

export function registerIcon(def: ValdevraIconDefinition, options: { overwrite?: boolean } = {}): IconValidationResult {
  const normalized: ValdevraIconDefinition = {
    ...def,
    name: normalizeName(def.name),
    body: sanitizeSvgBody(def.body),
    viewBox: def.viewBox ?? '0 0 24 24',
    license: def.license ?? 'Custom',
    author: def.author ?? 'User',
    custom: def.custom !== false,
  };
  const check = validateIconDefinition(normalized);
  if (!check.valid) return check;
  if (!options.overwrite && iconMap.has(normalized.name)) {
    return { valid: false, errors: [`Icon "${normalized.name}" already exists.`] };
  }
  iconMap.set(normalized.name, normalized);
  if (normalized.aliases) {
    for (const alias of normalized.aliases) {
      aliasMap.set(normalizeName(alias), normalized.name);
    }
  }
  notifyRegistry();
  return { valid: true, errors: [] };
}

export function registerIcons(defs: readonly ValdevraIconDefinition[]): { registered: number; failed: Array<{ name: string; errors: string[] }> } {
  let registered = 0;
  const failed: Array<{ name: string; errors: string[] }> = [];
  for (const def of defs) {
    const res = registerIcon(def);
    if (res.valid) registered += 1;
    else failed.push({ name: def.name, errors: res.errors });
  }
  return { registered, failed };
}

export function hasIcon(name: string): boolean {
  const key = normalizeName(name);
  return iconMap.has(key) || aliasMap.has(key);
}

export function getIcon(name: string): ValdevraIconDefinition | undefined {
  const key = normalizeName(name);
  return iconMap.get(key) ?? (aliasMap.has(key) ? iconMap.get(aliasMap.get(key)!) : undefined);
}

export function removeIcon(name: string): boolean {
  const key = normalizeName(name);
  const existing = iconMap.get(key);
  if (!existing || !existing.custom) return false;
  iconMap.delete(key);
  favoritesSet.delete(key);
  notifyRegistry();
  return true;
}

export function listIcons(): ValdevraIconDefinition[] {
  return Array.from(iconMap.values());
}

export function getIconCategories(): IconCategory[] {
  return Array.from(new Set(listIcons().map((i) => i.category))).sort() as IconCategory[];
}

export function searchIcons(query: string, category?: IconCategory | 'All'): ValdevraIconDefinition[] {
  const q = query.trim().toLowerCase();
  return listIcons().filter((icon) => {
    if (category && category !== 'All' && icon.category !== category) return false;
    if (!q) return true;
    return (
      icon.name.includes(q) ||
      icon.category.toLowerCase().includes(q) ||
      icon.tags.some((t) => t.toLowerCase().includes(q)) ||
      (icon.aliases?.some((a) => a.toLowerCase().includes(q)) ?? false)
    );
  });
}

export function detectDuplicateIconBodies(): Array<{ body: string; names: string[] }> {
  const byBody = new Map<string, string[]>();
  for (const icon of iconMap.values()) {
    const key = icon.body.replace(/\s+/g, '');
    const list = byBody.get(key) ?? [];
    list.push(icon.name);
    byBody.set(key, list);
  }
  return Array.from(byBody.entries())
    .filter(([, names]) => names.length > 1)
    .map(([body, names]) => ({ body, names }));
}

export function toggleFavoriteIcon(name: string): boolean {
  const key = normalizeName(name);
  if (favoritesSet.has(key)) {
    favoritesSet.delete(key);
    notifyRegistry();
    return false;
  }
  favoritesSet.add(key);
  notifyRegistry();
  return true;
}

export function getFavoriteIcons(): string[] {
  return Array.from(favoritesSet);
}

export function recordRecentIcon(name: string): void {
  const key = normalizeName(name);
  const existingIdx = recentList.indexOf(key);
  if (existingIdx !== -1) recentList.splice(existingIdx, 1);
  recentList.unshift(key);
  if (recentList.length > 24) recentList.pop();
  notifyRegistry();
}

export function getRecentIcons(): string[] {
  return [...recentList];
}

export function getIconRegistryStats(): IconRegistryStats {
  const all = listIcons();
  return {
    total: all.length,
    builtIn: all.filter((i) => !i.custom).length,
    custom: all.filter((i) => i.custom).length,
    categories: getIconCategories().length,
    aliases: aliasMap.size,
    favorites: favoritesSet.size,
    recents: recentList.length,
  };
}

export function subscribeIconRegistry(listener: () => void): () => void {
  registryListeners.add(listener);
  return () => {
    registryListeners.delete(listener);
  };
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export interface SvgPrimitiveNode {
  tag: 'path' | 'circle' | 'rect' | 'line' | 'polyline' | 'polygon' | 'ellipse';
  attrs: Record<string, string>;
}

const ALLOWED_SVG_TAGS = new Set([
  'path',
  'circle',
  'rect',
  'line',
  'polyline',
  'polygon',
  'ellipse',
]);

/** Safely parse SVG body markup into structured primitive nodes without raw HTML injection. */
export function parseSvgElements(body: string): SvgPrimitiveNode[] {
  const clean = sanitizeSvgBody(body);
  const nodes: SvgPrimitiveNode[] = [];
  const tagRegex = /<([a-zA-Z]+)([^>]*?)\s*\/?>/g;
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(clean)) !== null) {
    const tag = match[1]!.toLowerCase();
    if (!ALLOWED_SVG_TAGS.has(tag)) continue;
    const rawAttrs = match[2] ?? '';
    const attrs: Record<string, string> = {};
    const attrRegex = /([a-zA-Z][a-zA-Z0-9-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let attrMatch: RegExpExecArray | null;
    while ((attrMatch = attrRegex.exec(rawAttrs)) !== null) {
      const k = attrMatch[1]!;
      if (k.toLowerCase().startsWith('on')) continue;
      attrs[k] = attrMatch[2] ?? attrMatch[3] ?? '';
    }
    nodes.push({
      tag: tag as SvgPrimitiveNode['tag'],
      attrs,
    });
  }
  return nodes;
}

/** Render an icon definition as a clean standalone SVG markup string. */
export function renderIconSvg(name: string, options: IconRenderOptions = {}): string {
  const icon = getIcon(name);
  if (!icon) return '';
  const size = options.size ?? 20;
  const color = options.color ?? 'currentColor';
  const strokeWidth = options.strokeWidth ?? 1.75;
  const cls = options.className ? ` class="${escapeAttr(options.className)}"` : '';
  const aria = options.label
    ? ` role="img" aria-label="${escapeAttr(options.label)}"`
    : ' aria-hidden="true"';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${escapeAttr(String(size))}" height="${escapeAttr(String(size))}" viewBox="${escapeAttr(icon.viewBox ?? '0 0 24 24')}" fill="none" stroke="${escapeAttr(color)}" stroke-width="${escapeAttr(String(strokeWidth))}" stroke-linecap="round" stroke-linejoin="round"${cls}${aria}>${icon.body}</svg>`;
}
