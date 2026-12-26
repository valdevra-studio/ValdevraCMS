import { useSyncExternalStore } from 'react';
import type { ValdevraDashboardNavStyle, ValdevraSettingsSchema } from '@cmsvaldevra/sdk';
import type { KernelSnapshot, ValdevraKernel } from './kernel';
import { inspectZodObject } from '@/src/components/admin/SchemaForm';
import { getScopedStorageId } from '@/src/valdevra/navigationScope';

export const SNAPSHOT_STUDIO_PLUGIN_ID = 'valdevra-dash-snapshot-studio';

export type SnapshotStudioSettings = {
  autoGenerateAllOnActivate: boolean;
  autoCaptureOnSave: boolean;
  autoSyncToMedia: boolean;
  hideManualButtonsWhenAutoActive: boolean;
  showFeaturedImages: boolean;
  showSourceBadge: boolean;
  showCardCaptureButtons: boolean;
  showRemoveButtons: boolean;
  showBatchToolbar: boolean;
  showSettingsCaptureButtons: boolean;
  showInspectButton: boolean;
  showLivePreviewToggle: boolean;
  showDownloadButton: boolean;
  showSaveToMediaButton: boolean;
  imageFormat: 'webp' | 'png';
  imageQuality: number;
};

export const DEFAULT_SNAPSHOT_STUDIO_SETTINGS: SnapshotStudioSettings = {
  autoGenerateAllOnActivate: true,
  autoCaptureOnSave: true,
  autoSyncToMedia: false,
  hideManualButtonsWhenAutoActive: true,
  showFeaturedImages: true,
  showSourceBadge: true,
  showCardCaptureButtons: true,
  showRemoveButtons: true,
  showBatchToolbar: true,
  showSettingsCaptureButtons: true,
  showInspectButton: true,
  showLivePreviewToggle: true,
  showDownloadButton: true,
  showSaveToMediaButton: true,
  imageFormat: 'webp',
  imageQuality: 84,
};

export interface SnapshotActionVisibility {
  active: boolean;
  autoHidingManualControls: boolean;
  showFeaturedImages: boolean;
  showSourceBadge: boolean;
  showCaptureButtons: boolean;
  showRemoveButtons: boolean;
  showBatchToolbar: boolean;
  showSettingsCaptureButtons: boolean;
  showInspectButton: boolean;
  showLivePreviewToggle: boolean;
  showDownloadButton: boolean;
  showSaveToMediaButton: boolean;
}

export function isSnapshotStudioActive(
  source: Pick<KernelSnapshot, 'enabledPlugins'> | ValdevraKernel | null | undefined
): boolean {
  if (!source) return false;
  if ('getSnapshot' in source && typeof source.getSnapshot === 'function') {
    return source.getSnapshot().enabledPlugins.includes(SNAPSHOT_STUDIO_PLUGIN_ID);
  }
  return (source as Pick<KernelSnapshot, 'enabledPlugins'>).enabledPlugins.includes(
    SNAPSHOT_STUDIO_PLUGIN_ID
  );
}

export function getSnapshotStudioSettings(
  kernel: ValdevraKernel | null | undefined,
  snapshot?: Pick<KernelSnapshot, 'pluginSettings'> | null
): SnapshotStudioSettings {
  const raw =
    (snapshot?.pluginSettings?.[SNAPSHOT_STUDIO_PLUGIN_ID] as Partial<SnapshotStudioSettings> | undefined) ??
    (kernel?.getPluginSettingsValues(SNAPSHOT_STUDIO_PLUGIN_ID) as Partial<SnapshotStudioSettings> | undefined);
  return {
    ...DEFAULT_SNAPSHOT_STUDIO_SETTINGS,
    ...(raw ?? {}),
  };
}

/**
 * Resolves effective visibility for featured images and every manual action button.
 * - When the plugin is deactivated, every flag is false.
 * - When automatic generation is enabled and hideManualButtonsWhenAutoActive is true,
 *   manual Capture/Update, Remove/Clear, Batch Toolbar, and Settings Capture buttons are hidden.
 */
export function getSnapshotActionVisibility(
  kernel: ValdevraKernel | null | undefined,
  snapshot?: Pick<KernelSnapshot, 'enabledPlugins' | 'pluginSettings'> | null
): SnapshotActionVisibility {
  const source = snapshot ?? kernel?.getSnapshot() ?? null;
  const active = isSnapshotStudioActive(source);
  if (!active) {
    return {
      active: false,
      autoHidingManualControls: false,
      showFeaturedImages: false,
      showSourceBadge: false,
      showCaptureButtons: false,
      showRemoveButtons: false,
      showBatchToolbar: false,
      showSettingsCaptureButtons: false,
      showInspectButton: false,
      showLivePreviewToggle: false,
      showDownloadButton: false,
      showSaveToMediaButton: false,
    };
  }

  const settings = getSnapshotStudioSettings(kernel, source);
  const autoHidingManualControls =
    settings.autoGenerateAllOnActivate && settings.hideManualButtonsWhenAutoActive;

  return {
    active: true,
    autoHidingManualControls,
    showFeaturedImages: settings.showFeaturedImages,
    showSourceBadge: settings.showSourceBadge,
    showCaptureButtons: settings.showCardCaptureButtons && !autoHidingManualControls,
    showRemoveButtons: settings.showRemoveButtons && !autoHidingManualControls,
    showBatchToolbar: settings.showBatchToolbar && !autoHidingManualControls,
    showSettingsCaptureButtons:
      settings.showSettingsCaptureButtons && !autoHidingManualControls,
    showInspectButton: settings.showInspectButton,
    showLivePreviewToggle: settings.showLivePreviewToggle,
    showDownloadButton: settings.showDownloadButton,
    showSaveToMediaButton: settings.showSaveToMediaButton,
  };
}

export type ComponentSnapshotKind =
  | 'website-theme'
  | 'dashboard-theme'
  | 'website-widget'
  | 'dashboard-widget'
  | 'plugin'
  | 'dashboard-plugin'
  | 'core-plugin';

export type ComponentSnapshotSource = 'auto-ui' | 'settings-bg' | 'live-dom';

export interface ComponentSnapshotPalette {
  background: string;
  surface: string;
  surfaceMuted?: string;
  text: string;
  textMuted?: string;
  border: string;
  accent: string;
  accentText?: string;
  cardRadius?: string;
}

export interface ComponentSettingsFieldPreview {
  key: string;
  label: string;
  kind: 'boolean' | 'number' | 'enum' | 'color' | 'string';
  value?: unknown;
  options?: readonly string[];
}

export interface ComponentSnapshotInput {
  kind: ComponentSnapshotKind;
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  version?: string;
  category?: string;
  badge?: string;
  tags?: readonly string[];
  permissions?: readonly string[];
  navStyle?: ValdevraDashboardNavStyle;
  appearance?: 'light' | 'dark' | 'system';
  previewKind?: string;
  palette?: ComponentSnapshotPalette;
  settingsFields?: ComponentSettingsFieldPreview[];
  themeName?: string;
}

export const REAL_DOM_SNAPSHOT_VERSION = 2;

export interface ComponentSnapshotRecord {
  key: string;
  kind: ComponentSnapshotKind;
  id: string;
  title: string;
  dataUrl: string;
  mimeType: 'image/webp' | 'image/png';
  width: number;
  height: number;
  sizeBytes: number;
  source: ComponentSnapshotSource;
  themeLabel?: string;
  mediaId?: string;
  capturedAt: string;
  /** Version marker distinguishing real DOM captures (v2+) from legacy Canvas wireframes (v1). */
  renderVersion?: number;
}

export type LiveSnapshotProvider = (
  input: ComponentSnapshotInput,
  options?: { format?: 'webp' | 'png'; quality?: number }
) => Promise<ComponentSnapshotRecord | null>;

let liveSnapshotProvider: LiveSnapshotProvider | null = null;

export function registerLiveSnapshotProvider(provider: LiveSnapshotProvider | null): () => void {
  liveSnapshotProvider = provider;
  return () => {
    if (liveSnapshotProvider === provider) {
      liveSnapshotProvider = null;
    }
  };
}

export function hasLiveSnapshotProvider(): boolean {
  return liveSnapshotProvider !== null;
}

export function isSnapshotOutdated(record: ComponentSnapshotRecord | undefined): boolean {
  if (!record) return true;
  return (record.renderVersion ?? 1) < REAL_DOM_SNAPSHOT_VERSION;
}

const STORAGE_KEY = 'valdevra.componentSnapshots.v1';
const AUTO_MEDIA_PREF_KEY = 'valdevra.componentSnapshots.autoMedia.v1';
const MAX_STORED_SNAPSHOTS = 240;
const SNAPSHOT_WIDTH = 960;
const SNAPSHOT_HEIGHT = 540;
const MAX_DATA_URL_BYTES = 1_800_000;

export function getComponentSnapshotsStorageKey(projectId?: string | null): string {
  return `${STORAGE_KEY}:${getScopedStorageId(projectId)}`;
}

export function getAutoMediaPrefStorageKey(projectId?: string | null): string {
  return `${AUTO_MEDIA_PREF_KEY}:${getScopedStorageId(projectId)}`;
}

type Listener = () => void;

const memoryCacheByScope = new Map<string, Record<string, ComponentSnapshotRecord>>();
const listeners = new Set<Listener>();

export function buildSnapshotKey(kind: ComponentSnapshotKind, id: string): string {
  return `${kind}:${id}`;
}

export function isValidSnapshotDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  return /^data:image\/(?:webp|png);base64,[A-Za-z0-9+/=]+$/.test(value);
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return 0;
  const b64 = dataUrl.slice(commaIdx + 1);
  return Math.floor((b64.length * 3) / 4);
}

function safeParseColor(input: string | undefined, fallback: string): string {
  if (!input || typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) return trimmed;
  if (/^(?:rgb|hsl)a?\([^)]+\)$/i.test(trimmed)) return trimmed;
  return fallback;
}

function parseRadiusPx(radius: string | undefined, fallback = 8): number {
  if (!radius) return fallback;
  const rem = /([0-9.]+)rem/.exec(radius);
  if (rem?.[1]) return Math.min(20, Math.max(0, Number(rem[1]) * 16));
  const px = /([0-9.]+)px/.exec(radius);
  if (px?.[1]) return Math.min(20, Math.max(0, Number(px[1])));
  return fallback;
}

function readStorage(projectId?: string | null): Record<string, ComponentSnapshotRecord> {
  const scopeId = getScopedStorageId(projectId);
  const cached = memoryCacheByScope.get(scopeId);
  if (cached) return cached;
  if (typeof window === 'undefined' || !window.localStorage) {
    const empty: Record<string, ComponentSnapshotRecord> = {};
    memoryCacheByScope.set(scopeId, empty);
    return empty;
  }
  try {
    const raw = window.localStorage.getItem(getComponentSnapshotsStorageKey(scopeId));
    if (!raw) {
      const empty: Record<string, ComponentSnapshotRecord> = {};
      memoryCacheByScope.set(scopeId, empty);
      return empty;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      const empty: Record<string, ComponentSnapshotRecord> = {};
      memoryCacheByScope.set(scopeId, empty);
      return empty;
    }
    const clean: Record<string, ComponentSnapshotRecord> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const rec = v as ComponentSnapshotRecord;
      if (typeof rec.key === 'string' && typeof rec.id === 'string' && isValidSnapshotDataUrl(rec.dataUrl)) {
        clean[k] = rec;
      }
    }
    memoryCacheByScope.set(scopeId, clean);
    return clean;
  } catch {
    const empty: Record<string, ComponentSnapshotRecord> = {};
    memoryCacheByScope.set(scopeId, empty);
    return empty;
  }
}

function enforceBudget(store: Record<string, ComponentSnapshotRecord>): Record<string, ComponentSnapshotRecord> {
  const entries = Object.values(store);
  if (entries.length <= MAX_STORED_SNAPSHOTS) return store;
  const sorted = [...entries].sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
  const next: Record<string, ComponentSnapshotRecord> = {};
  for (const item of sorted.slice(entries.length - MAX_STORED_SNAPSHOTS)) {
    next[item.key] = item;
  }
  return next;
}

function writeStorage(
  next: Record<string, ComponentSnapshotRecord>,
  projectId?: string | null
): void {
  const scopeId = getScopedStorageId(projectId);
  const pruned = enforceBudget(next);
  memoryCacheByScope.set(scopeId, pruned);
  if (typeof window !== 'undefined' && window.localStorage) {
    const storageKey = getComponentSnapshotsStorageKey(scopeId);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(pruned));
    } catch {
      // If quota is exceeded, trim only the persisted localStorage copy so the active session retains all generated images.
      const entries = Object.values(pruned).sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
      const trimmed: Record<string, ComponentSnapshotRecord> = {};
      for (const item of entries.slice(Math.ceil(entries.length / 3))) {
        trimmed[item.key] = item;
      }
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(trimmed));
      } catch {
        // Keep in memory only if browser storage is full.
      }
    }
  }
  for (const listener of listeners) {
    listener();
  }
}

export function getComponentSnapshot(
  kind: ComponentSnapshotKind,
  id: string,
  projectId?: string | null
): ComponentSnapshotRecord | undefined {
  return readStorage(projectId)[buildSnapshotKey(kind, id)];
}

export function getAllComponentSnapshots(
  projectId?: string | null
): Record<string, ComponentSnapshotRecord> {
  return readStorage(projectId);
}

export function saveComponentSnapshot(
  record: ComponentSnapshotRecord,
  projectId?: string | null
): ComponentSnapshotRecord {
  if (!isValidSnapshotDataUrl(record.dataUrl)) {
    throw new Error('Snapshot must be a valid base64 PNG or WebP image.');
  }
  if (record.sizeBytes > MAX_DATA_URL_BYTES) {
    throw new Error('Snapshot exceeds maximum allowed size (1.8 MB).');
  }
  const current = readStorage(projectId);
  writeStorage(
    {
      ...current,
      [record.key]: record,
    },
    projectId
  );
  return record;
}

export function removeComponentSnapshot(
  kind: ComponentSnapshotKind,
  id: string,
  projectId?: string | null
): void {
  const key = buildSnapshotKey(kind, id);
  const current = readStorage(projectId);
  if (!(key in current)) return;
  const next = { ...current };
  delete next[key];
  writeStorage(next, projectId);
}

export function clearComponentSnapshots(
  kind?: ComponentSnapshotKind,
  projectId?: string | null
): void {
  if (!kind) {
    writeStorage({}, projectId);
    return;
  }
  const current = readStorage(projectId);
  const next: Record<string, ComponentSnapshotRecord> = {};
  for (const [k, v] of Object.entries(current)) {
    if (v.kind !== kind) {
      next[k] = v;
    }
  }
  writeStorage(next, projectId);
}

export function evictComponentSnapshotsScope(projectId: string): void {
  const scopeId = getScopedStorageId(projectId);
  if (scopeId === 'studio-global') return;
  memoryCacheByScope.delete(scopeId);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(getComponentSnapshotsStorageKey(scopeId));
      window.localStorage.removeItem(getAutoMediaPrefStorageKey(scopeId));
    } catch {
      // Ignore storage access errors
    }
  }
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeComponentSnapshots(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useComponentSnapshots(
  projectId?: string | null
): Record<string, ComponentSnapshotRecord> {
  return useSyncExternalStore(
    subscribeComponentSnapshots,
    () => getAllComponentSnapshots(projectId),
    () => getAllComponentSnapshots(projectId)
  );
}

export function getAutoSaveSnapshotsToMediaPref(projectId?: string | null): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(getAutoMediaPrefStorageKey(projectId)) === 'true';
  } catch {
    return false;
  }
}

export function setAutoSaveSnapshotsToMediaPref(enabled: boolean, projectId?: string | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(getAutoMediaPrefStorageKey(projectId), enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors for preferences.
  }
}

export function extractSettingsPreviewFields(
  schema: ValdevraSettingsSchema | undefined,
  currentValues?: Record<string, unknown>,
  maxFields = 6
): ComponentSettingsFieldPreview[] {
  if (!schema) return [];
  try {
    const fields = inspectZodObject(schema);
    return fields.slice(0, maxFields).map((f) => ({
      key: f.key,
      label: f.label,
      kind: f.kind,
      value: currentValues ? currentValues[f.key] : undefined,
      options: f.options,
    }));
  } catch {
    return [];
  }
}

/* ========================================================================== */
/* CANVAS DRAWING HELPERS                                                     */
/* ========================================================================== */

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawTruncatedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number
) {
  if (ctx.measureText(text).width <= maxWidth) {
    ctx.fillText(text, x, y);
    return;
  }
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  ctx.fillText(`${out}…`, x, y);
}

function drawWindowFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bg: string,
  chromeBg: string,
  border: string,
  title: string,
  muted: string,
  accent: string
) {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle decorative ambient glow
  const glow = ctx.createRadialGradient(w * 0.85, h * 0.12, 20, w * 0.85, h * 0.12, 340);
  glow.addColorStop(0, `${accent.startsWith('#') && accent.length === 7 ? accent : '#3b82f6'}1f`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Top browser/studio chrome bar
  ctx.fillStyle = chromeBg;
  ctx.fillRect(0, 0, w, 40);
  ctx.fillStyle = border;
  ctx.fillRect(0, 40, w, 1);

  const dots = ['#ef4444', '#f59e0b', '#10b981'];
  dots.forEach((col, i) => {
    ctx.beginPath();
    ctx.arc(24 + i * 18, 20, 5, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  });

  // Title / URL pill
  roundedRect(ctx, 100, 10, w - 240, 20, 6);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = muted;
  ctx.font = '500 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textBaseline = 'middle';
  drawTruncatedText(ctx, title, 114, 20, w - 268);
}

function drawPaletteSwatches(
  ctx: CanvasRenderingContext2D,
  palette: ComponentSnapshotPalette,
  x: number,
  y: number
) {
  const colors = [
    palette.background,
    palette.surface,
    palette.accent,
    palette.text,
    palette.border,
  ];
  colors.forEach((c, i) => {
    roundedRect(ctx, x + i * 24, y, 18, 12, 3);
    ctx.fillStyle = safeParseColor(c, '#64748b');
    ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();
  });
}

function resolveDefaultPalette(input: ComponentSnapshotInput): ComponentSnapshotPalette {
  if (input.palette) {
    return {
      background: safeParseColor(input.palette.background, '#ffffff'),
      surface: safeParseColor(input.palette.surface, '#f8fafc'),
      surfaceMuted: safeParseColor(input.palette.surfaceMuted, '#f1f5f9'),
      text: safeParseColor(input.palette.text, '#0f172a'),
      textMuted: safeParseColor(input.palette.textMuted, '#64748b'),
      border: safeParseColor(input.palette.border, '#e2e8f0'),
      accent: safeParseColor(input.palette.accent, '#2563eb'),
      accentText: safeParseColor(input.palette.accentText, '#ffffff'),
      cardRadius: input.palette.cardRadius ?? '0.5rem',
    };
  }
  if (input.kind === 'core-plugin') {
    return {
      background: '#0f172a',
      surface: '#1e293b',
      surfaceMuted: '#162032',
      text: '#f8fafc',
      textMuted: '#94a3b8',
      border: '#334155',
      accent: '#38bdf8',
      accentText: '#0f172a',
      cardRadius: '0.6rem',
    };
  }
  return {
    background: '#f8fafc',
    surface: '#ffffff',
    surfaceMuted: '#f1f5f9',
    text: '#0f172a',
    textMuted: '#64748b',
    border: '#e2e8f0',
    accent: '#2563eb',
    accentText: '#ffffff',
    cardRadius: '0.6rem',
  };
}

function drawWebsiteThemeCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  input: ComponentSnapshotInput,
  p: ComponentSnapshotPalette
) {
  const rad = parseRadiusPx(p.cardRadius, 10);
  drawWindowFrame(ctx, w, h, p.background, p.surface, p.border, `preview://${input.id}.valdevra.site`, p.textMuted ?? '#64748b', p.accent);

  // Header nav inside site
  ctx.fillStyle = p.surface;
  ctx.fillRect(0, 41, w, 52);
  ctx.fillStyle = p.border;
  ctx.fillRect(0, 93, w, 1);

  roundedRect(ctx, 48, 56, 22, 22, 6);
  ctx.fillStyle = p.accent;
  ctx.fill();

  ctx.fillStyle = p.text;
  ctx.font = '700 15px system-ui, -apple-system, sans-serif';
  drawTruncatedText(ctx, input.title, 80, 67, 260);

  const navLabels = ['Home', 'Articles', 'Catalog', 'About'];
  ctx.font = '500 12px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = p.textMuted ?? '#64748b';
  navLabels.forEach((lbl, idx) => {
    ctx.fillText(lbl, 560 + idx * 72, 67);
  });
  roundedRect(ctx, 842, 54, 72, 26, rad);
  ctx.fillStyle = p.accent;
  ctx.fill();
  ctx.fillStyle = p.accentText ?? '#ffffff';
  ctx.font = '600 11px system-ui, -apple-system, sans-serif';
  ctx.fillText('Explore', 859, 67);

  // Hero block
  ctx.fillStyle = p.accent;
  ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText((input.category ?? 'WEBSITE THEME').toUpperCase(), 48, 134);

  ctx.fillStyle = p.text;
  ctx.font = '800 34px system-ui, -apple-system, sans-serif';
  drawTruncatedText(ctx, input.title, 48, 174, 520);

  ctx.fillStyle = p.textMuted ?? '#64748b';
  ctx.font = '400 14px system-ui, -apple-system, sans-serif';
  drawTruncatedText(
    ctx,
    input.description ?? 'Hot-swappable editorial theme powered by live design tokens.',
    48,
    210,
    520
  );

  roundedRect(ctx, 48, 236, 132, 36, rad);
  ctx.fillStyle = p.accent;
  ctx.fill();
  ctx.fillStyle = p.accentText ?? '#ffffff';
  ctx.font = '600 12px system-ui, -apple-system, sans-serif';
  ctx.fillText('Read Featured', 72, 254);

  roundedRect(ctx, 192, 236, 118, 36, rad);
  ctx.fillStyle = p.surface;
  ctx.fill();
  ctx.strokeStyle = p.border;
  ctx.stroke();
  ctx.fillStyle = p.text;
  ctx.fillText('Browse Archive', 208, 254);

  // Hero visual card on right
  roundedRect(ctx, 608, 120, 304, 170, rad);
  ctx.fillStyle = p.surface;
  ctx.fill();
  ctx.strokeStyle = p.border;
  ctx.stroke();

  const heroGrad = ctx.createLinearGradient(608, 120, 912, 290);
  heroGrad.addColorStop(0, p.accent);
  heroGrad.addColorStop(1, p.surfaceMuted ?? p.border);
  roundedRect(ctx, 620, 132, 280, 110, Math.max(4, rad - 2));
  ctx.fillStyle = heroGrad;
  ctx.fill();

  ctx.fillStyle = p.text;
  ctx.font = '600 12px system-ui, -apple-system, sans-serif';
  ctx.fillText(`v${input.version ?? '1.0.0'} · Token-Synced Layout`, 624, 266);

  // 3-column card grid
  for (let i = 0; i < 3; i++) {
    const cx = 48 + i * 296;
    roundedRect(ctx, cx, 322, 272, 152, rad);
    ctx.fillStyle = p.surface;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.stroke();

    roundedRect(ctx, cx + 14, 336, 244, 62, Math.max(4, rad - 2));
    ctx.fillStyle = i === 0 ? p.accent : p.surfaceMuted ?? p.border;
    ctx.globalAlpha = i === 0 ? 0.22 : 1;
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = p.text;
    ctx.font = '700 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(['Editorial Story', 'Featured Collection', 'Community Notes'][i] ?? 'Card', cx + 14, 420);

    ctx.fillStyle = p.border;
    roundedRect(ctx, cx + 14, 438, 180, 8, 4);
    ctx.fill();
    roundedRect(ctx, cx + 14, 452, 124, 8, 4);
    ctx.fill();
  }

  // Footer token bar
  ctx.fillStyle = p.surface;
  ctx.fillRect(0, h - 42, w, 42);
  ctx.fillStyle = p.border;
  ctx.fillRect(0, h - 42, w, 1);
  drawPaletteSwatches(ctx, p, 48, h - 27);
  ctx.fillStyle = p.textMuted ?? '#64748b';
  ctx.font = '500 11px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(`WEBSITE THEME · ${input.id}`, 620, h - 21);
}

function drawDashboardThemeCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  input: ComponentSnapshotInput,
  p: ComponentSnapshotPalette
) {
  const rad = parseRadiusPx(p.cardRadius, 8);
  const navStyle = input.navStyle ?? 'sidebar-classic';
  drawWindowFrame(ctx, w, h, p.background, p.surface, p.border, `admin://valdevra/themes/${input.id}`, p.textMuted ?? '#64748b', p.accent);

  const isTopNav = navStyle === 'top-nav';
  const sidebarW = isTopNav ? 0 : navStyle === 'sidebar-compact' ? 68 : navStyle === 'dual-rail' ? 210 : 186;

  if (!isTopNav) {
    ctx.fillStyle = p.surface;
    ctx.fillRect(0, 41, sidebarW, h - 41);
    ctx.fillStyle = p.border;
    ctx.fillRect(sidebarW, 41, 1, h - 41);

    // Logo block
    roundedRect(ctx, 18, 60, 26, 26, 6);
    ctx.fillStyle = p.accent;
    ctx.fill();
    if (sidebarW > 80) {
      ctx.fillStyle = p.text;
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      drawTruncatedText(ctx, input.title, 52, 73, sidebarW - 64);
    }

    // Sidebar menu rows
    for (let i = 0; i < 6; i++) {
      const ry = 112 + i * 36;
      if (i === 0) {
        roundedRect(ctx, 12, ry - 12, sidebarW - 24, 28, Math.max(4, rad - 2));
        ctx.fillStyle = p.accent;
        ctx.fill();
        ctx.fillStyle = p.accentText ?? '#ffffff';
      } else {
        ctx.fillStyle = p.textMuted ?? '#64748b';
      }
      roundedRect(ctx, 22, ry - 4, 10, 10, 3);
      ctx.fill();
      if (sidebarW > 80) {
        ctx.font = '500 11px system-ui, -apple-system, sans-serif';
        ctx.fillText(['Dashboard', 'Content', 'Media', 'Catalog', 'Themes', 'Settings'][i] ?? 'Menu', 42, ry + 1);
      }
    }
  } else {
    ctx.fillStyle = p.surface;
    ctx.fillRect(0, 41, w, 44);
    ctx.fillStyle = p.border;
    ctx.fillRect(0, 85, w, 1);
    ['Overview', 'Content', 'Media', 'Catalog', 'Settings'].forEach((lbl, i) => {
      if (i === 0) {
        roundedRect(ctx, 28 + i * 92, 52, 78, 22, 5);
        ctx.fillStyle = p.accent;
        ctx.fill();
        ctx.fillStyle = p.accentText ?? '#ffffff';
      } else {
        ctx.fillStyle = p.textMuted ?? '#64748b';
      }
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.fillText(lbl, 42 + i * 92, 63);
    });
  }

  const mx = sidebarW + 28;
  const my = isTopNav ? 108 : 66;
  const mw = w - mx - 28;

  ctx.fillStyle = p.text;
  ctx.font = '800 22px system-ui, -apple-system, sans-serif';
  drawTruncatedText(ctx, input.title, mx, my + 12, mw - 180);
  ctx.fillStyle = p.textMuted ?? '#64748b';
  ctx.font = '500 11px ui-monospace, SFMono-Regular, monospace';
  drawTruncatedText(ctx, `${navStyle} · ${input.appearance ?? 'light'} · v${input.version ?? '1.0.0'}`, mx, my + 34, mw - 180);
  drawPaletteSwatches(ctx, p, mx + mw - 120, my + 8);

  // 4 KPI Cards
  const kpiGap = 14;
  const kpiW = (mw - kpiGap * 3) / 4;
  const kpiVals = ['142', '28', '16', '99.9%'];
  const kpiLabels = ['Entries', 'Published', 'Plugins', 'Health'];
  for (let i = 0; i < 4; i++) {
    const kx = mx + i * (kpiW + kpiGap);
    const ky = my + 56;
    roundedRect(ctx, kx, ky, kpiW, 82, rad);
    ctx.fillStyle = p.surface;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.stroke();

    ctx.fillStyle = p.textMuted ?? '#64748b';
    ctx.font = '600 10px system-ui, -apple-system, sans-serif';
    ctx.fillText(kpiLabels[i]!.toUpperCase(), kx + 14, ky + 24);
    ctx.fillStyle = i === 0 ? p.accent : p.text;
    ctx.font = '800 24px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(kpiVals[i]!, kx + 14, ky + 56);
  }

  // Main chart widget
  const chartY = my + 154;
  const chartW = Math.floor(mw * 0.62);
  const chartH = h - chartY - 28;
  roundedRect(ctx, mx, chartY, chartW, chartH, rad);
  ctx.fillStyle = p.surface;
  ctx.fill();
  ctx.strokeStyle = p.border;
  ctx.stroke();

  ctx.fillStyle = p.text;
  ctx.font = '700 12px system-ui, -apple-system, sans-serif';
  ctx.fillText('Publishing Activity', mx + 18, chartY + 24);

  const bars = [0.35, 0.58, 0.42, 0.78, 0.62, 0.92, 0.71, 0.85, 0.64, 0.96];
  const barAreaW = chartW - 36;
  const bw = Math.floor((barAreaW - 9 * 10) / 10);
  bars.forEach((ratio, idx) => {
    const bh = Math.round((chartH - 72) * ratio);
    const bx = mx + 18 + idx * (bw + 10);
    const by = chartY + chartH - 22 - bh;
    roundedRect(ctx, bx, by, bw, bh, 4);
    ctx.fillStyle = idx >= 7 ? p.accent : p.border;
    ctx.fill();
  });

  // Side activity widget
  const sideX = mx + chartW + 14;
  const sideW = mw - chartW - 14;
  roundedRect(ctx, sideX, chartY, sideW, chartH, rad);
  ctx.fillStyle = p.surface;
  ctx.fill();
  ctx.strokeStyle = p.border;
  ctx.stroke();

  ctx.fillStyle = p.text;
  ctx.font = '700 12px system-ui, -apple-system, sans-serif';
  ctx.fillText('Workspace Widgets', sideX + 16, chartY + 24);
  for (let i = 0; i < 4; i++) {
    const ry = chartY + 52 + i * 44;
    roundedRect(ctx, sideX + 16, ry, sideW - 32, 32, 6);
    ctx.fillStyle = p.surfaceMuted ?? p.background;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sideX + 32, ry + 16, 4, 0, Math.PI * 2);
    ctx.fillStyle = i === 0 ? '#10b981' : p.accent;
    ctx.fill();
    roundedRect(ctx, sideX + 44, ry + 12, Math.max(40, sideW - 96), 8, 4);
    ctx.fillStyle = p.border;
    ctx.fill();
  }
}

function drawWidgetCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  input: ComponentSnapshotInput,
  p: ComponentSnapshotPalette
) {
  const rad = parseRadiusPx(p.cardRadius, 10);
  const label = input.kind === 'dashboard-widget' ? 'DASHBOARD WIDGET' : 'WEBSITE WIDGET';
  drawWindowFrame(ctx, w, h, p.background, p.surface, p.border, `widget://${input.id} · ${input.themeName ?? 'Active Theme'}`, p.textMuted ?? '#64748b', p.accent);

  // Outer elevated card framing the widget
  roundedRect(ctx, 56, 72, w - 112, h - 122, rad + 2);
  ctx.fillStyle = p.surface;
  ctx.fill();
  ctx.strokeStyle = p.border;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Header strip inside widget
  ctx.fillStyle = p.accent;
  ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(`${label} · ${(input.category ?? 'UI').toUpperCase()}`, 88, 108);

  ctx.fillStyle = p.text;
  ctx.font = '800 26px system-ui, -apple-system, sans-serif';
  drawTruncatedText(ctx, input.title, 88, 144, w - 260);

  if (input.badge) {
    roundedRect(ctx, w - 190, 102, 102, 26, 6);
    ctx.fillStyle = p.accent;
    ctx.globalAlpha = 0.14;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = p.accent;
    ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
    drawTruncatedText(ctx, input.badge, w - 178, 115, 78);
  }

  ctx.fillStyle = p.textMuted ?? '#64748b';
  ctx.font = '400 13px system-ui, -apple-system, sans-serif';
  drawTruncatedText(ctx, input.description ?? 'Theme-adaptive widget preview.', 88, 174, w - 176);

  // Visual widget skeleton based on previewKind
  const bx = 88;
  const by = 204;
  const bw = w - 176;
  const bh = 228;
  roundedRect(ctx, bx, by, bw, bh, rad);
  ctx.fillStyle = p.surfaceMuted ?? p.background;
  ctx.fill();
  ctx.strokeStyle = p.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  const pk = (input.previewKind ?? '').toLowerCase();
  if (pk.includes('pulse') || pk.includes('chart') || pk.includes('stats') || pk.includes('kpi')) {
    const vals = [0.3, 0.55, 0.48, 0.72, 0.65, 0.88, 0.94, 0.76];
    const barW = Math.floor((bw - 80 - (vals.length - 1) * 14) / vals.length);
    vals.forEach((v, i) => {
      const ch = Math.round((bh - 76) * v);
      roundedRect(ctx, bx + 40 + i * (barW + 14), by + bh - 28 - ch, barW, ch, 5);
      ctx.fillStyle = i >= 5 ? p.accent : p.border;
      ctx.fill();
    });
    ctx.fillStyle = p.text;
    ctx.font = '700 13px system-ui, -apple-system, sans-serif';
    ctx.fillText('Live Metric Output', bx + 28, by + 28);
  } else if (pk.includes('hero') || pk.includes('cta') || pk.includes('newsletter')) {
    roundedRect(ctx, bx + 32, by + 34, Math.floor(bw * 0.52), 18, 5);
    ctx.fillStyle = p.text;
    ctx.fill();
    roundedRect(ctx, bx + 32, by + 66, Math.floor(bw * 0.42), 10, 4);
    ctx.fillStyle = p.border;
    ctx.fill();
    roundedRect(ctx, bx + 32, by + 88, Math.floor(bw * 0.34), 10, 4);
    ctx.fill();
    roundedRect(ctx, bx + 32, by + 126, 152, 40, rad);
    ctx.fillStyle = p.accent;
    ctx.fill();
    ctx.fillStyle = p.accentText ?? '#ffffff';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.fillText('Primary Action', bx + 64, by + 146);

    roundedRect(ctx, bx + bw - 260, by + 26, 228, bh - 52, rad);
    ctx.fillStyle = p.accent;
    ctx.globalAlpha = 0.18;
    ctx.fill();
    ctx.globalAlpha = 1;
  } else {
    // 3-card / rows adaptive layout
    const colW = (bw - 76) / 3;
    for (let i = 0; i < 3; i++) {
      const cx = bx + 24 + i * (colW + 14);
      roundedRect(ctx, cx, by + 24, colW, bh - 48, rad);
      ctx.fillStyle = p.surface;
      ctx.fill();
      ctx.strokeStyle = p.border;
      ctx.stroke();

      roundedRect(ctx, cx + 16, by + 40, colW - 32, 68, Math.max(4, rad - 2));
      ctx.fillStyle = i === 0 ? p.accent : p.border;
      ctx.globalAlpha = i === 0 ? 0.25 : 0.7;
      ctx.fill();
      ctx.globalAlpha = 1;

      roundedRect(ctx, cx + 16, by + 126, colW - 48, 10, 4);
      ctx.fillStyle = p.text;
      ctx.globalAlpha = 0.75;
      ctx.fill();
      ctx.globalAlpha = 1;
      roundedRect(ctx, cx + 16, by + 148, colW - 68, 8, 4);
      ctx.fillStyle = p.border;
      ctx.fill();
    }
  }

  // Footer
  drawPaletteSwatches(ctx, p, 56, h - 30);
  ctx.fillStyle = p.textMuted ?? '#64748b';
  ctx.font = '500 11px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(`Styled with ${input.themeName ?? 'Active Theme'}`, w - 260, h - 24);
}

function drawSettingsStudioCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  input: ComponentSnapshotInput,
  p: ComponentSnapshotPalette
) {
  const isCore = input.kind === 'core-plugin';
  const kindLabel = isCore
    ? 'CORE MODULE CONSOLE'
    : input.kind === 'dashboard-plugin'
      ? 'DASHBOARD PLUGIN SETTINGS'
      : 'PLUGIN SETTINGS STUDIO';

  drawWindowFrame(ctx, w, h, p.background, p.surface, p.border, `settings://${input.id} · ${kindLabel.toLowerCase()}`, p.textMuted ?? '#64748b', p.accent);

  // Inner Studio card with shadow border
  const sx = 38;
  const sy = 62;
  const sw = w - 76;
  const sh = h - 92;
  roundedRect(ctx, sx, sy, sw, sh, 12);
  ctx.fillStyle = p.surface;
  ctx.fill();
  ctx.strokeStyle = p.border;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Left icon/settings rail
  const railW = 196;
  ctx.save();
  roundedRect(ctx, sx, sy, railW, sh, 12);
  ctx.clip();
  ctx.fillStyle = isCore ? '#0b1220' : p.surfaceMuted ?? '#f1f5f9';
  ctx.fillRect(sx, sy, railW, sh);
  ctx.restore();
  ctx.fillStyle = p.border;
  ctx.fillRect(sx + railW, sy, 1, sh);

  ctx.fillStyle = p.accent;
  ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(isCore ? 'CORE SDK PRO' : 'CONFIGURATION', sx + 20, sy + 30);

  ctx.fillStyle = p.text;
  ctx.font = '700 13px system-ui, -apple-system, sans-serif';
  drawTruncatedText(ctx, input.title, sx + 20, sy + 52, railW - 36);

  const railTabs = isCore
    ? ['Module Settings', 'Capabilities', 'Conflict Guard', 'Telemetry', 'API Hooks']
    : ['General', 'Appearance', 'Behavior', 'Integrations', 'Advanced'];
  railTabs.forEach((lbl, idx) => {
    const ry = sy + 94 + idx * 38;
    if (idx === 0) {
      roundedRect(ctx, sx + 12, ry - 14, railW - 24, 28, 6);
      ctx.fillStyle = p.accent;
      ctx.fill();
      ctx.fillStyle = p.accentText ?? '#ffffff';
    } else {
      ctx.fillStyle = p.textMuted ?? '#64748b';
    }
    ctx.font = idx === 0 ? '600 12px system-ui, -apple-system, sans-serif' : '500 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(lbl, sx + 24, ry);
  });

  // Main settings pane
  const px = sx + railW + 30;
  const pw = sw - railW - 60;

  ctx.fillStyle = p.text;
  ctx.font = '800 20px system-ui, -apple-system, sans-serif';
  drawTruncatedText(ctx, input.title, px, sy + 36, pw - 110);

  ctx.fillStyle = p.textMuted ?? '#64748b';
  ctx.font = '500 11px ui-monospace, SFMono-Regular, monospace';
  drawTruncatedText(
    ctx,
    `${input.category ?? kindLabel} · v${input.version ?? '1.0.0'} · Background UI Snapshot`,
    px,
    sy + 58,
    pw
  );

  // Status pill
  roundedRect(ctx, px + pw - 96, sy + 20, 96, 24, 6);
  ctx.fillStyle = isCore ? 'rgba(56,189,248,0.16)' : 'rgba(16,185,129,0.14)';
  ctx.fill();
  ctx.fillStyle = isCore ? '#38bdf8' : '#047857';
  ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(isCore ? 'CORE READY' : 'VISUAL UI', px + pw - 82, sy + 32);

  ctx.fillStyle = p.border;
  ctx.fillRect(px, sy + 76, pw, 1);

  const fields = input.settingsFields ?? [];
  if (fields.length > 0) {
    fields.slice(0, 5).forEach((field, idx) => {
      const fy = sy + 96 + idx * 54;
      roundedRect(ctx, px, fy, pw, 44, 8);
      ctx.fillStyle = isCore ? '#162032' : p.background;
      ctx.fill();
      ctx.strokeStyle = p.border;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = p.text;
      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      drawTruncatedText(ctx, field.label, px + 14, fy + 22, pw * 0.52);

      // Draw realistic control on right based on real field type
      const cx = px + pw - 156;
      if (field.kind === 'boolean') {
        const isOn = field.value === undefined ? idx % 2 === 0 : Boolean(field.value);
        roundedRect(ctx, px + pw - 56, fy + 11, 40, 22, 11);
        ctx.fillStyle = isOn ? p.accent : p.border;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(isOn ? px + pw - 27 : px + pw - 45, fy + 22, 8, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      } else if (field.kind === 'color') {
        roundedRect(ctx, cx + 44, fy + 10, 24, 24, 5);
        ctx.fillStyle = safeParseColor(typeof field.value === 'string' ? field.value : undefined, p.accent);
        ctx.fill();
        ctx.strokeStyle = p.border;
        ctx.stroke();
        ctx.fillStyle = p.textMuted ?? '#64748b';
        ctx.font = '500 11px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(typeof field.value === 'string' ? field.value.slice(0, 7) : p.accent, cx + 76, fy + 22);
      } else if (field.kind === 'number') {
        roundedRect(ctx, cx, fy + 19, 104, 6, 3);
        ctx.fillStyle = p.border;
        ctx.fill();
        roundedRect(ctx, cx, fy + 19, 64, 6, 3);
        ctx.fillStyle = p.accent;
        ctx.fill();
        ctx.fillStyle = p.text;
        ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(String(field.value ?? 24), px + pw - 40, fy + 22);
      } else {
        roundedRect(ctx, cx, fy + 10, 140, 24, 5);
        ctx.fillStyle = p.surface;
        ctx.fill();
        ctx.strokeStyle = p.border;
        ctx.stroke();
        ctx.fillStyle = p.textMuted ?? '#64748b';
        ctx.font = '500 11px system-ui, -apple-system, sans-serif';
        const displayVal =
          typeof field.value === 'string' && field.value
            ? field.value
            : field.options?.[0] ?? 'Configured';
        drawTruncatedText(ctx, displayVal, cx + 10, fy + 22, 120);
      }
    });
  } else {
    // Fallback clean capabilities / tags visual preview
    ctx.fillStyle = p.textMuted ?? '#64748b';
    ctx.font = '400 13px system-ui, -apple-system, sans-serif';
    drawTruncatedText(
      ctx,
      input.description ?? 'Verified ValdevraCMS extension module.',
      px,
      sy + 114,
      pw
    );

    const chips = (input.permissions?.length ? input.permissions : input.tags ?? ['sandboxed', 'typed-sdk', 'hot-swappable']).slice(0, 6);
    chips.forEach((chip, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = px + col * (pw / 2 + 6);
      const by = sy + 148 + row * 56;
      roundedRect(ctx, bx, by, pw / 2 - 6, 44, 8);
      ctx.fillStyle = isCore ? '#162032' : p.background;
      ctx.fill();
      ctx.strokeStyle = p.border;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx + 18, by + 22, 4, 0, Math.PI * 2);
      ctx.fillStyle = p.accent;
      ctx.fill();
      ctx.fillStyle = p.text;
      ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
      drawTruncatedText(ctx, chip, bx + 32, by + 22, pw / 2 - 50);
    });
  }

  // Bottom sticky save bar
  ctx.fillStyle = p.border;
  ctx.fillRect(px, sy + sh - 56, pw, 1);
  ctx.fillStyle = p.textMuted ?? '#64748b';
  ctx.font = '500 11px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(
    fields.length > 0 ? `${fields.length} visual settings captured` : `ID: ${input.id}`,
    px,
    sy + sh - 28
  );
  roundedRect(ctx, px + pw - 122, sy + sh - 44, 122, 32, 6);
  ctx.fillStyle = p.accent;
  ctx.fill();
  ctx.fillStyle = p.accentText ?? '#ffffff';
  ctx.font = '600 12px system-ui, -apple-system, sans-serif';
  ctx.fillText('Save Settings', px + pw - 101, sy + sh - 28);
}

/**
 * Generates a crisp, theme-accurate 16:9 PNG/WebP screenshot data URL in the background
 * using HTML5 Canvas. Safe against Tailwind v4 oklch() colors and cross-origin tainting.
 */
export function renderComponentSnapshotDataUrl(
  input: ComponentSnapshotInput,
  options?: { format?: 'webp' | 'png'; quality?: number }
): {
  dataUrl: string;
  mimeType: 'image/webp' | 'image/png';
  width: number;
  height: number;
  sizeBytes: number;
  source: ComponentSnapshotSource;
} | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = SNAPSHOT_WIDTH;
  canvas.height = SNAPSHOT_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const palette = resolveDefaultPalette(input);
  let source: ComponentSnapshotSource = 'auto-ui';

  if (input.kind === 'website-theme') {
    drawWebsiteThemeCanvas(ctx, SNAPSHOT_WIDTH, SNAPSHOT_HEIGHT, input, palette);
  } else if (input.kind === 'dashboard-theme') {
    drawDashboardThemeCanvas(ctx, SNAPSHOT_WIDTH, SNAPSHOT_HEIGHT, input, palette);
  } else if (input.kind === 'website-widget' || input.kind === 'dashboard-widget') {
    drawWidgetCanvas(ctx, SNAPSHOT_WIDTH, SNAPSHOT_HEIGHT, input, palette);
  } else {
    source = 'settings-bg';
    drawSettingsStudioCanvas(ctx, SNAPSHOT_WIDTH, SNAPSHOT_HEIGHT, input, palette);
  }

  const preferredFormat = options?.format ?? 'webp';
  const quality = Math.min(0.95, Math.max(0.5, options?.quality ?? 0.84));
  let dataUrl = '';
  let mimeType: 'image/webp' | 'image/png' = preferredFormat === 'png' ? 'image/png' : 'image/webp';
  try {
    if (preferredFormat === 'png') {
      dataUrl = canvas.toDataURL('image/png');
    } else {
      dataUrl = canvas.toDataURL('image/webp', quality);
      if (!dataUrl.startsWith('data:image/webp;base64,')) {
        dataUrl = canvas.toDataURL('image/png');
        mimeType = 'image/png';
      }
    }
  } catch {
    try {
      dataUrl = canvas.toDataURL('image/png');
      mimeType = 'image/png';
    } catch {
      return null;
    }
  }

  if (!isValidSnapshotDataUrl(dataUrl)) return null;
  return {
    dataUrl,
    mimeType,
    width: SNAPSHOT_WIDTH,
    height: SNAPSHOT_HEIGHT,
    sizeBytes: estimateDataUrlBytes(dataUrl),
    source,
  };
}

function isCanvasMostlyUniform(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return true;
  const w = canvas.width;
  const h = canvas.height;
  if (w < 8 || h < 8) return true;
  try {
    const sample = ctx.getImageData(Math.floor(w * 0.1), Math.floor(h * 0.1), 1, 1).data;
    const pts: Array<[number, number]> = [
      [0.25, 0.2],
      [0.5, 0.2],
      [0.75, 0.2],
      [0.2, 0.5],
      [0.5, 0.5],
      [0.8, 0.5],
      [0.25, 0.8],
      [0.5, 0.8],
      [0.75, 0.8],
    ];
    for (const [rx, ry] of pts) {
      const px = ctx.getImageData(Math.floor(w * rx), Math.floor(h * ry), 1, 1).data;
      const diff =
        Math.abs(px[0]! - sample[0]!) +
        Math.abs(px[1]! - sample[1]!) +
        Math.abs(px[2]! - sample[2]!) +
        Math.abs(px[3]! - sample[3]!);
      if (diff > 18) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function encodeCanvasToSnapshotDataUrl(
  sourceCanvas: HTMLCanvasElement,
  backgroundColor: string,
  options?: { format?: 'webp' | 'png'; quality?: number }
): {
  dataUrl: string;
  mimeType: 'image/webp' | 'image/png';
  width: number;
  height: number;
  sizeBytes: number;
} | null {
  if (typeof document === 'undefined') return null;
  if (isCanvasMostlyUniform(sourceCanvas)) return null;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = SNAPSHOT_WIDTH;
  outCanvas.height = SNAPSHOT_HEIGHT;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, SNAPSHOT_WIDTH, SNAPSHOT_HEIGHT);

  // Top-aligned cover crop so website/dashboard headers and plugin titles stay crisp and framed.
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  if (srcW > 0 && srcH > 0) {
    const scale = Math.max(SNAPSHOT_WIDTH / srcW, SNAPSHOT_HEIGHT / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const dx = Math.round((SNAPSHOT_WIDTH - drawW) / 2);
    ctx.drawImage(sourceCanvas, dx, 0, Math.round(drawW), Math.round(drawH));
  }

  const preferredFormat = options?.format ?? 'webp';
  let quality = Math.min(0.95, Math.max(0.55, options?.quality ?? 0.8));

  for (let attempt = 0; attempt < 3; attempt++) {
    let dataUrl = '';
    let mimeType: 'image/webp' | 'image/png' = preferredFormat === 'png' ? 'image/png' : 'image/webp';
    try {
      if (preferredFormat === 'png') {
        dataUrl = outCanvas.toDataURL('image/png');
      } else {
        dataUrl = outCanvas.toDataURL('image/webp', quality);
        if (!dataUrl.startsWith('data:image/webp;base64,')) {
          dataUrl = outCanvas.toDataURL('image/png');
          mimeType = 'image/png';
        }
      }
    } catch {
      return null;
    }

    if (!isValidSnapshotDataUrl(dataUrl)) return null;
    const sizeBytes = estimateDataUrlBytes(dataUrl);
    if (sizeBytes > 1200 && sizeBytes <= MAX_DATA_URL_BYTES) {
      return {
        dataUrl,
        mimeType,
        width: SNAPSHOT_WIDTH,
        height: SNAPSHOT_HEIGHT,
        sizeBytes,
      };
    }
    if (preferredFormat === 'png') break;
    quality = Math.max(0.45, quality - 0.16);
  }
  return null;
}

/**
 * Attempts a real DOM print-screen using modern-screenshot (preserves Tailwind CSS v4, oklch,
 * Lucide SVGs, Flexbox/Grid, gradients, shadows, and exact theme tokens) and falls back cleanly
 * to the deterministic Canvas renderer only when no browser DOM renderer is available.
 */
export async function captureElementOrRenderSnapshot(
  element: HTMLElement | null,
  input: ComponentSnapshotInput,
  options?: { format?: 'webp' | 'png'; quality?: number }
): Promise<ComponentSnapshotRecord | null> {
  if (element && typeof document !== 'undefined' && typeof window !== 'undefined') {
    try {
      const rect = element.getBoundingClientRect();
      if (rect.width >= 120 && rect.height >= 60) {
        const { domToCanvas } = await import('modern-screenshot');
        const captureW = Math.max(120, Math.round(rect.width));
        const captureH = Math.max(60, Math.round(rect.height));
        const capturedCanvas = await domToCanvas(element, {
          width: captureW,
          height: captureH,
          scale: Math.min(1, SNAPSHOT_WIDTH / captureW),
          backgroundColor: input.palette?.background ?? '#ffffff',
          font: false,
          timeout: 2500,
          filter: (node) => {
            if (node instanceof HTMLElement && node.dataset?.snapshotIgnore === 'true') {
              return false;
            }
            return true;
          },
          features: {
            restoreScrollPosition: false,
          },
        });
        const encoded = encodeCanvasToSnapshotDataUrl(
          capturedCanvas,
          input.palette?.background ?? '#ffffff',
          options
        );
        if (encoded) {
          return saveComponentSnapshot({
            key: buildSnapshotKey(input.kind, input.id),
            kind: input.kind,
            id: input.id,
            title: input.title,
            dataUrl: encoded.dataUrl,
            mimeType: encoded.mimeType,
            width: encoded.width,
            height: encoded.height,
            sizeBytes: encoded.sizeBytes,
            source: 'live-dom',
            themeLabel: input.themeName,
            capturedAt: new Date().toISOString(),
            renderVersion: REAL_DOM_SNAPSHOT_VERSION,
          });
        }
      }
    } catch {
      // Fall through cleanly to Canvas renderer if browser DOM capture fails.
    }
  }

  const rendered = renderComponentSnapshotDataUrl(input, options);
  if (!rendered) return null;

  return saveComponentSnapshot({
    key: buildSnapshotKey(input.kind, input.id),
    kind: input.kind,
    id: input.id,
    title: input.title,
    dataUrl: rendered.dataUrl,
    mimeType: rendered.mimeType,
    width: rendered.width,
    height: rendered.height,
    sizeBytes: rendered.sizeBytes,
    source: rendered.source,
    themeLabel: input.themeName,
    capturedAt: new Date().toISOString(),
    renderVersion: 1,
  });
}

/**
 * Persists a captured component featured image inside the CMS Media Library.
 * Reuses/updates the existing media item when the same snapshot filename is already saved.
 */
export async function saveSnapshotToMediaLibrary(
  kernel: ValdevraKernel,
  record: ComponentSnapshotRecord
): Promise<{ ok: true; mediaId: string } | { ok: false; error: string }> {
  if (!kernel.can('media:write')) {
    return { ok: false, error: 'Permission denied: media:write is required to save to Media Library.' };
  }
  if (!isValidSnapshotDataUrl(record.dataUrl)) {
    return { ok: false, error: 'Invalid snapshot image format.' };
  }
  if (record.sizeBytes > 2 * 1024 * 1024) {
    return { ok: false, error: 'Snapshot exceeds the 2 MB Media Library limit.' };
  }

  const ext = record.mimeType === 'image/webp' ? 'webp' : 'png';
  const safeId = record.id.replace(/[^a-zA-Z0-9_-]/g, '-');
  const filename = `snapshot-${record.kind}-${safeId}.${ext}`;
  const alt = `${record.title} featured UI screenshot (${record.kind})`;
  const activeUserId = kernel.getSnapshot().activeUserId || 'system';

  try {
    const existing = kernel.getSnapshot().media.find((m) => m.filename === filename);
    if (existing) {
      if (existing.url === record.dataUrl) {
        await kernel.updateMediaItem(existing.id, { alt });
        saveComponentSnapshot({ ...record, mediaId: existing.id });
        return { ok: true, mediaId: existing.id };
      }
      await kernel.deleteMediaItem(existing.id);
    }
    const created = await kernel.addMediaItem({
      filename,
      mimeType: record.mimeType,
      sizeBytes: record.sizeBytes,
      url: record.dataUrl,
      alt,
      width: record.width,
      height: record.height,
      uploadedBy: activeUserId,
    });
    saveComponentSnapshot({ ...record, mediaId: created.id });
    return { ok: true, mediaId: created.id };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Convenience background capture invoked automatically when saving/installing components
 * from the Catalog, or manually from Capture buttons across admin views.
 * Completely inactive (returns null with zero side effects) when the Snapshot Studio plugin is deactivated.
 */
export async function autoCaptureComponentFeaturedImage(
  kernel: ValdevraKernel,
  input: ComponentSnapshotInput,
  options?: {
    element?: HTMLElement | null;
    saveToMedia?: boolean;
    quiet?: boolean;
    isAutoTrigger?: boolean;
  }
): Promise<ComponentSnapshotRecord | null> {
  if (!isSnapshotStudioActive(kernel)) {
    return null;
  }
  const settings = getSnapshotStudioSettings(kernel);
  if (options?.isAutoTrigger && !settings.autoCaptureOnSave) {
    return null;
  }

  try {
    const captureOptions = {
      format: settings.imageFormat,
      quality: settings.imageQuality / 100,
    };
    let record: ComponentSnapshotRecord | null = null;
    if (!options?.element && liveSnapshotProvider) {
      record = await liveSnapshotProvider(input, captureOptions);
    }
    if (!record) {
      record = await captureElementOrRenderSnapshot(options?.element ?? null, input, captureOptions);
    }
    if (!record) return null;

    const shouldSaveToMedia =
      options?.saveToMedia ?? (settings.autoSyncToMedia || getAutoSaveSnapshotsToMediaPref());
    if (shouldSaveToMedia && kernel.can('media:write')) {
      await saveSnapshotToMediaLibrary(kernel, record);
    }

    if (!options?.quiet) {
      kernel.notify({
        title: `Featured screenshot saved: ${input.title}`,
        description:
          shouldSaveToMedia && kernel.can('media:write')
            ? 'Saved as the component featured image and added to Media Library.'
            : 'Saved automatically as the component featured image.',
        variant: 'success',
      });
    }
    return getComponentSnapshot(input.kind, input.id) ?? record;
  } catch {
    return null;
  }
}
