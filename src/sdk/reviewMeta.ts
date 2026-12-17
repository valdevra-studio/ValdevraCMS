/**
 * Review, Affiliate & Official Social Video Contract for @cmsvaldevra/sdk.
 *
 * Pure local TypeScript module (zero external network fetches, zero React JSX).
 * Powers both the Article Editor "Review, Video & Affiliate Studio" and any
 * review-capable theme such as Valdevra CineReview Pro.
 */

export type ValdevraReviewNicheId =
  | 'games'
  | 'movies'
  | 'electronics'
  | 'products'
  | 'audio'
  | 'software'
  | 'cameras'
  | 'books'
  | 'fitness'
  | 'home';

export type ValdevraArticleFormat =
  | 'review'
  | 'movie'
  | 'product'
  | 'tutorial'
  | 'comparison';

export type ValdevraVideoPosition =
  | 'after-image'
  | 'replace-image'
  | 'center'
  | 'before-review'
  | 'bottom'
  | 'manual'
  | 'none';

export type ValdevraReviewBoxPosition =
  | 'bottom'
  | 'top'
  | 'after-video'
  | 'center'
  | 'sidebar'
  | 'split-top-bottom';

export type ValdevraCoverImageSource = 'default-image' | 'auto-from-video';

export type ValdevraAffiliateButtonStyle = 'gradient' | 'solid' | 'outline-glow';

export type ValdevraAnimationStyle = 'cinematic' | 'energetic' | 'subtle' | 'none';

export type ValdevraSocialVideoPlatform =
  | 'youtube'
  | 'vimeo'
  | 'facebook'
  | 'tiktok'
  | 'dailymotion'
  | 'twitch'
  | 'direct'
  | 'unknown';

export interface ValdevraReviewAspect {
  readonly label: string;
  readonly score: number; // 0 - 10 scale (1 decimal)
  readonly note?: string;
}

export interface ValdevraReviewSpec {
  readonly label: string;
  readonly value: string;
}

export interface ValdevraAffiliateOffer {
  readonly store: string;
  readonly price: string;
  readonly originalPrice?: string;
  readonly discountLabel?: string;
  readonly url: string;
  readonly label?: string;
  readonly highlight?: boolean;
}

export interface ValdevraReviewNichePreset {
  readonly id: ValdevraReviewNicheId;
  readonly label: string;
  readonly shortLabel: string;
  readonly itemNoun: string;
  readonly storeTitle: string;
  readonly storeSubtitle: string;
  readonly defaultCtaText: string;
  readonly defaultVideoRole: string;
  readonly verdictHeading: string;
  readonly defaultFormat: ValdevraArticleFormat;
  readonly defaultGradient: readonly [string, string];
  readonly defaultAspects: readonly string[];
  readonly sampleSpecLabels: readonly string[];
}

export const REVIEW_NICHE_PRESETS: readonly ValdevraReviewNichePreset[] = Object.freeze([
  {
    id: 'games',
    label: 'Video Games',
    shortLabel: 'Games',
    itemNoun: 'Game',
    storeTitle: 'Game Reviews & Deals',
    storeSubtitle: 'In-depth playthrough scores, gameplay trailers, and verified store keys.',
    defaultCtaText: 'Get Best Game Price',
    defaultVideoRole: 'Gameplay Review',
    verdictHeading: 'Final Playthrough Verdict',
    defaultFormat: 'review',
    defaultGradient: ['#E11D48', '#F59E0B'],
    defaultAspects: ['Gameplay', 'Graphics & Art', 'Story & World', 'Audio & Score', 'Value & Replay'],
    sampleSpecLabels: ['Platforms', 'Genre', 'Release Year', 'Playtime'],
  },
  {
    id: 'movies',
    label: 'Movies & Series',
    shortLabel: 'Movies',
    itemNoun: 'Film',
    storeTitle: 'Cinema & Streaming Picks',
    storeSubtitle: 'Spoiler-free ratings, official trailers, and instant streaming access.',
    defaultCtaText: 'Watch / Stream Now',
    defaultVideoRole: 'Official Trailer',
    verdictHeading: 'Critic Screening Verdict',
    defaultFormat: 'movie',
    defaultGradient: ['#D97706', '#DC2626'],
    defaultAspects: ['Direction', 'Acting & Cast', 'Screenplay', 'Cinematography', 'Sound Design'],
    sampleSpecLabels: ['Director', 'Runtime', 'Release Year', 'Format'],
  },
  {
    id: 'electronics',
    label: 'Electronics & Tech',
    shortLabel: 'Electronics',
    itemNoun: 'Device',
    storeTitle: 'Tech Lab & Hardware Store',
    storeSubtitle: 'Benchmarked reviews, hands-on video demos, and curated partner deals.',
    defaultCtaText: 'Check Latest Price',
    defaultVideoRole: 'Hands-On Demo',
    verdictHeading: 'Hardware Lab Verdict',
    defaultFormat: 'product',
    defaultGradient: ['#2563EB', '#06B6D4'],
    defaultAspects: ['Build Quality', 'Performance', 'Display / I/O', 'Battery & Thermal', 'Price Value'],
    sampleSpecLabels: ['Chipset', 'Display', 'Battery', 'Warranty'],
  },
  {
    id: 'products',
    label: 'Consumer Products',
    shortLabel: 'Products',
    itemNoun: 'Product',
    storeTitle: 'Curated Product Reviews',
    storeSubtitle: 'Tested everyday gear with video tutorials and trusted affiliate links.',
    defaultCtaText: 'Shop This Pick',
    defaultVideoRole: 'Product Walkthrough',
    verdictHeading: 'Buyer Guide Verdict',
    defaultFormat: 'product',
    defaultGradient: ['#059669', '#0EA5E9'],
    defaultAspects: ['Build Quality', 'Design & Fit', 'Ease of Use', 'Durability', 'Value for Money'],
    sampleSpecLabels: ['Brand', 'Materials', 'Dimensions', 'Warranty'],
  },
  {
    id: 'audio',
    label: 'Audio & Studio Gear',
    shortLabel: 'Audio',
    itemNoun: 'Audio Gear',
    storeTitle: 'Audio & Hi-Fi Showcase',
    storeSubtitle: 'Acoustic measurements, sound demos, and verified studio offers.',
    defaultCtaText: 'Check Studio Deal',
    defaultVideoRole: 'Sound Test & Review',
    verdictHeading: 'Acoustic Test Verdict',
    defaultFormat: 'product',
    defaultGradient: ['#B45309', '#F59E0B'],
    defaultAspects: ['Sound Clarity', 'Bass & Staging', 'Comfort & Fit', 'Connectivity', 'Value'],
    sampleSpecLabels: ['Driver Type', 'Impedance', 'Weight', 'Connection'],
  },
  {
    id: 'software',
    label: 'Software & SaaS',
    shortLabel: 'Software',
    itemNoun: 'App',
    storeTitle: 'Software & AI Tool Directory',
    storeSubtitle: 'Workflow walkthroughs, tutorial clips, and exclusive partner discounts.',
    defaultCtaText: 'Claim Partner Offer',
    defaultVideoRole: 'Setup Tutorial',
    verdictHeading: 'Workflow Verdict',
    defaultFormat: 'tutorial',
    defaultGradient: ['#4F46E5', '#06B6D4'],
    defaultAspects: ['Features', 'Speed & UX', 'Reliability', 'Security & Privacy', 'Pricing'],
    sampleSpecLabels: ['Platforms', 'Pricing Model', 'Free Tier', 'Integrations'],
  },
  {
    id: 'cameras',
    label: 'Cameras & Photo',
    shortLabel: 'Cameras',
    itemNoun: 'Camera',
    storeTitle: 'Cinema & Photo Gear',
    storeSubtitle: 'Field-tested bodies and optics with sample reels and kit pricing.',
    defaultCtaText: 'View Camera Kit',
    defaultVideoRole: 'Sample Footage & Review',
    verdictHeading: 'Optical Field Verdict',
    defaultFormat: 'product',
    defaultGradient: ['#0F766E', '#10B981'],
    defaultAspects: ['Image Quality', 'Autofocus', 'Video Specs', 'Ergonomics', 'Lens Value'],
    sampleSpecLabels: ['Sensor', 'Video Max', 'Mount', 'Body Weight'],
  },
  {
    id: 'books',
    label: 'Books & Courses',
    shortLabel: 'Books',
    itemNoun: 'Title',
    storeTitle: 'Books & Learning Library',
    storeSubtitle: 'Concise summaries, lesson previews, and verified publisher links.',
    defaultCtaText: 'Get Book / Enroll',
    defaultVideoRole: 'Summary & Preview',
    verdictHeading: 'Editorial Verdict',
    defaultFormat: 'review',
    defaultGradient: ['#9333EA', '#E11D48'],
    defaultAspects: ['Depth & Clarity', 'Structure', 'Practical Value', 'Engagement', 'Production'],
    sampleSpecLabels: ['Author', 'Length', 'Edition', 'Format'],
  },
  {
    id: 'fitness',
    label: 'Fitness & Sports',
    shortLabel: 'Fitness',
    itemNoun: 'Gear',
    storeTitle: 'Performance & Gear Reviews',
    storeSubtitle: 'Real training tests, technique tutorials, and athlete-picked deals.',
    defaultCtaText: 'View Best Offer',
    defaultVideoRole: 'Training Guide',
    verdictHeading: 'Performance Verdict',
    defaultFormat: 'tutorial',
    defaultGradient: ['#EA580C', '#E11D48'],
    defaultAspects: ['Effectiveness', 'Build & Safety', 'Comfort', 'Versatility', 'Value'],
    sampleSpecLabels: ['Category', 'Weight / Size', 'Material', 'Warranty'],
  },
  {
    id: 'home',
    label: 'Home & Appliances',
    shortLabel: 'Home',
    itemNoun: 'Appliance',
    storeTitle: 'Smart Home & Living Picks',
    storeSubtitle: 'Long-term living tests, care guides, and verified retailer savings.',
    defaultCtaText: 'Check Store Price',
    defaultVideoRole: 'Unboxing & Guide',
    verdictHeading: 'Everyday Home Verdict',
    defaultFormat: 'product',
    defaultGradient: ['#0284C7', '#10B981'],
    defaultAspects: ['Performance', 'Build & Finish', 'Noise & Energy', 'Ease of Care', 'Value'],
    sampleSpecLabels: ['Power', 'Capacity', 'Noise Level', 'Warranty'],
  },
]);

export function getReviewNichePreset(id?: string): ValdevraReviewNichePreset {
  const found = REVIEW_NICHE_PRESETS.find((p) => p.id === id);
  return found ?? REVIEW_NICHE_PRESETS[0]!;
}

export interface ParsedSocialVideo {
  readonly valid: boolean;
  readonly platform: ValdevraSocialVideoPlatform;
  readonly platformLabel: string;
  readonly originalUrl: string;
  readonly embedUrl: string | null;
  readonly videoId: string | null;
  readonly autoThumbnailUrl: string | null;
  readonly fallbackThumbnailUrl: string | null;
  readonly isDirectVideo: boolean;
}

const SAFE_ID_REGEX = /^[A-Za-z0-9_-]{3,80}$/;
const NUMERIC_ID_REGEX = /^[0-9]{4,24}$/;

/**
 * Parses YouTube time query parameters like "90", "90s", "1m30s", or "1h2m3s"
 * into non-negative whole seconds.
 */
function parseYouTubeStartSeconds(raw: string | null): number | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) {
    const secs = Number(trimmed);
    return secs > 0 && secs < 86400 ? secs : null;
  }
  const match = trimmed.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!match) return null;
  const h = match[1] ? Number(match[1]) : 0;
  const m = match[2] ? Number(match[2]) : 0;
  const s = match[3] ? Number(match[3]) : 0;
  const total = h * 3600 + m * 60 + s;
  return total > 0 && total < 86400 ? total : null;
}

/**
 * Builds an embed URL with autoplay enabled for click-to-play lite facades,
 * so users never have to click play twice.
 */
export function buildAutoplayEmbedUrl(video: ParsedSocialVideo): string | null {
  if (!video.valid || !video.embedUrl) return null;
  if (video.isDirectVideo) return video.embedUrl;
  try {
    const u = new URL(video.embedUrl);
    if (
      video.platform === 'youtube' ||
      video.platform === 'vimeo' ||
      video.platform === 'dailymotion'
    ) {
      u.searchParams.set('autoplay', '1');
      return u.toString();
    }
    if (video.platform === 'twitch') {
      u.searchParams.set('autoplay', 'true');
      return u.toString();
    }
    return video.embedUrl;
  } catch {
    return video.embedUrl;
  }
}

/**
 * Deterministically parses official video URLs (YouTube, Vimeo, Facebook,
 * TikTok, Dailymotion, Twitch, or direct MP4/WebM) into safe embed URLs and
 * official poster thumbnail URLs with zero backend/network API calls.
 */
export function parseSocialVideoUrl(rawUrl?: string | null): ParsedSocialVideo {
  const originalUrl = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  const empty: ParsedSocialVideo = {
    valid: false,
    platform: 'unknown',
    platformLabel: 'Video',
    originalUrl,
    embedUrl: null,
    videoId: null,
    autoThumbnailUrl: null,
    fallbackThumbnailUrl: null,
    isDirectVideo: false,
  };
  if (!originalUrl) return empty;

  // Allow relative local direct video files (/assets/...)
  if (
    originalUrl.startsWith('/') &&
    !originalUrl.startsWith('//') &&
    /\.(mp4|webm|ogg)(?:\?.*)?$/i.test(originalUrl)
  ) {
    return {
      valid: true,
      platform: 'direct',
      platformLabel: 'Direct Video',
      originalUrl,
      embedUrl: originalUrl,
      videoId: null,
      autoThumbnailUrl: null,
      fallbackThumbnailUrl: null,
      isDirectVideo: true,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(originalUrl);
  } catch {
    return empty;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return empty;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  const pathname = parsed.pathname;

  // 1. Direct HTTPS MP4 / WebM / OGG
  if (/\.(mp4|webm|ogg)$/i.test(pathname)) {
    return {
      valid: true,
      platform: 'direct',
      platformLabel: 'Direct Video',
      originalUrl,
      embedUrl: parsed.toString(),
      videoId: null,
      autoThumbnailUrl: null,
      fallbackThumbnailUrl: null,
      isDirectVideo: true,
    };
  }

  // 2. YouTube (youtube.com, youtu.be, youtube-nocookie.com)
  if (
    host === 'youtube.com' ||
    host === 'youtu.be' ||
    host === 'youtube-nocookie.com' ||
    host === 'music.youtube.com'
  ) {
    let vid: string | null = null;
    if (host === 'youtu.be') {
      vid = pathname.split('/').filter(Boolean)[0] ?? null;
    } else if (pathname === '/watch') {
      vid = parsed.searchParams.get('v');
    } else {
      const segs = pathname.split('/').filter(Boolean);
      if (segs[0] && ['embed', 'shorts', 'live', 'v'].includes(segs[0]) && segs[1]) {
        vid = segs[1];
      }
    }
    if (vid && SAFE_ID_REGEX.test(vid)) {
      const startSecs =
        parseYouTubeStartSeconds(parsed.searchParams.get('t')) ??
        parseYouTubeStartSeconds(parsed.searchParams.get('start'));
      const startParam = startSecs ? `&start=${startSecs}` : '';
      return {
        valid: true,
        platform: 'youtube',
        platformLabel: 'YouTube',
        originalUrl,
        embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(vid)}?rel=0&modestbranding=1${startParam}`,
        videoId: vid,
        autoThumbnailUrl: `https://img.youtube.com/vi/${encodeURIComponent(vid)}/maxresdefault.jpg`,
        fallbackThumbnailUrl: `https://img.youtube.com/vi/${encodeURIComponent(vid)}/hqdefault.jpg`,
        isDirectVideo: false,
      };
    }
  }

  // 3. Vimeo (vimeo.com/<id>, player.vimeo.com/video/<id>)
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const segs = pathname.split('/').filter(Boolean);
    const numeric = [...segs].reverse().find((s) => NUMERIC_ID_REGEX.test(s)) ?? null;
    if (numeric) {
      return {
        valid: true,
        platform: 'vimeo',
        platformLabel: 'Vimeo',
        originalUrl,
        embedUrl: `https://player.vimeo.com/video/${numeric}?dnt=1&title=0&byline=0&portrait=0`,
        videoId: numeric,
        autoThumbnailUrl: `https://vumbnail.com/${numeric}.jpg`,
        fallbackThumbnailUrl: null,
        isDirectVideo: false,
      };
    }
  }

  // 4. Facebook (facebook.com/.../videos/..., facebook.com/watch/?v=..., facebook.com/reel/..., facebook.com/share/v/..., fb.watch/<id>)
  if (host === 'facebook.com' || host === 'fb.watch' || host === 'web.facebook.com') {
    const vParam = parsed.searchParams.get('v');
    const segs = pathname.split('/').filter(Boolean);
    const isFbShort = host === 'fb.watch' && Boolean(segs[0] && SAFE_ID_REGEX.test(segs[0]));
    const isFbWatchParam = Boolean(vParam && NUMERIC_ID_REGEX.test(vParam));
    const lowerPath = pathname.toLowerCase();
    const isFbVideoPath =
      /\/videos?\/[^/]+/.test(lowerPath) ||
      /\/reels?\/[^/]+/.test(lowerPath) ||
      /\/share\/[vr]\/[^/]+/.test(lowerPath);

    if (isFbShort || isFbWatchParam || isFbVideoPath) {
      const safeHref = encodeURIComponent(parsed.toString());
      const idCandidate =
        (isFbWatchParam ? vParam : null) ??
        segs.find((s) => NUMERIC_ID_REGEX.test(s)) ??
        segs[segs.length - 1] ??
        'clip';
      return {
        valid: true,
        platform: 'facebook',
        platformLabel: 'Facebook Video',
        originalUrl,
        embedUrl: `https://www.facebook.com/plugins/video.php?href=${safeHref}&show_text=false`,
        videoId: idCandidate,
        autoThumbnailUrl: null,
        fallbackThumbnailUrl: null,
        isDirectVideo: false,
      };
    }
  }

  // 5. TikTok (tiktok.com/@user/video/<id>)
  if (host === 'tiktok.com') {
    const match = pathname.match(/\/video\/([0-9]{6,25})/);
    const vid = match?.[1] ?? null;
    if (vid) {
      return {
        valid: true,
        platform: 'tiktok',
        platformLabel: 'TikTok',
        originalUrl,
        embedUrl: `https://www.tiktok.com/embed/v2/${vid}`,
        videoId: vid,
        autoThumbnailUrl: null,
        fallbackThumbnailUrl: null,
        isDirectVideo: false,
      };
    }
  }

  // 6. Dailymotion (dailymotion.com/video/<id>, dai.ly/<id>)
  if (host === 'dailymotion.com' || host === 'dai.ly' || host === 'geo.dailymotion.com') {
    const segs = pathname.split('/').filter(Boolean);
    const vid =
      host === 'dai.ly'
        ? segs[0] ?? null
        : segs[0] === 'video'
          ? segs[1] ?? null
          : parsed.searchParams.get('video');
    if (vid && SAFE_ID_REGEX.test(vid)) {
      return {
        valid: true,
        platform: 'dailymotion',
        platformLabel: 'Dailymotion',
        originalUrl,
        embedUrl: `https://www.dailymotion.com/embed/video/${encodeURIComponent(vid)}`,
        videoId: vid,
        autoThumbnailUrl: `https://www.dailymotion.com/thumbnail/video/${encodeURIComponent(vid)}`,
        fallbackThumbnailUrl: null,
        isDirectVideo: false,
      };
    }
  }

  // 7. Twitch (twitch.tv/videos/<id>, clips.twitch.tv/<slug>)
  if (host === 'twitch.tv' || host === 'clips.twitch.tv') {
    const parentHost =
      typeof window !== 'undefined' && window.location?.hostname
        ? window.location.hostname
        : 'localhost';
    const segs = pathname.split('/').filter(Boolean);
    if (host === 'clips.twitch.tv' && segs[0] && SAFE_ID_REGEX.test(segs[0])) {
      return {
        valid: true,
        platform: 'twitch',
        platformLabel: 'Twitch Clip',
        originalUrl,
        embedUrl: `https://clips.twitch.tv/embed?clip=${encodeURIComponent(segs[0])}&parent=${encodeURIComponent(parentHost)}`,
        videoId: segs[0],
        autoThumbnailUrl: null,
        fallbackThumbnailUrl: null,
        isDirectVideo: false,
      };
    }
    if (segs[0] === 'videos' && segs[1] && NUMERIC_ID_REGEX.test(segs[1])) {
      return {
        valid: true,
        platform: 'twitch',
        platformLabel: 'Twitch VOD',
        originalUrl,
        embedUrl: `https://player.twitch.tv/?video=${segs[1]}&parent=${encodeURIComponent(parentHost)}&autoplay=false`,
        videoId: segs[1],
        autoThumbnailUrl: null,
        fallbackThumbnailUrl: null,
        isDirectVideo: false,
      };
    }
  }

  return empty;
}

export interface ResolvedReviewData {
  readonly enabled: boolean;
  readonly niche: ValdevraReviewNicheId;
  readonly hasExplicitNiche: boolean;
  readonly articleFormat: ValdevraArticleFormat;
  readonly score: number | null; // 0 - 10
  readonly autoScore: boolean;
  readonly verdictTitle: string;
  readonly verdictSummary: string;
  readonly badgeLabel: string;
  readonly aspects: readonly ValdevraReviewAspect[];
  readonly pros: readonly string[];
  readonly cons: readonly string[];
  readonly specs: readonly ValdevraReviewSpec[];
  readonly reviewBoxPosition: ValdevraReviewBoxPosition;
  readonly animationStyle: ValdevraAnimationStyle | 'inherit';
  readonly coverImageSource: ValdevraCoverImageSource;
  readonly videoUrl: string;
  readonly videoTitle: string;
  readonly videoRole: string;
  readonly videoDuration: string;
  readonly videoPosition: ValdevraVideoPosition;
  readonly parsedVideo: ParsedSocialVideo;
  readonly affiliateUrl: string;
  readonly affiliateLabel: string;
  readonly affiliateStoreName: string;
  readonly affiliatePrice: string;
  readonly affiliateOriginalPrice: string;
  readonly affiliateDiscountLabel: string;
  readonly affiliateCouponCode: string;
  readonly affiliateButtonStyle: ValdevraAffiliateButtonStyle | 'inherit';
  readonly affiliateButtonStartColor: string;
  readonly affiliateButtonEndColor: string;
  readonly affiliateButtonTextColor: string;
  readonly affiliateOffers: readonly ValdevraAffiliateOffer[];
  readonly headerImageLink: string;
  readonly headerImageClickable: boolean;
  readonly showHeaderScoreCircle: boolean;
  readonly showHeaderAffiliateButton: boolean;
  readonly releaseYear: string;
}

export function clampReviewScore(value: unknown, fallback = 8.5): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.min(10, Math.max(0, num)) * 10) / 10;
}

export function computeReviewAverage(aspects: readonly ValdevraReviewAspect[]): number | null {
  if (aspects.length === 0) return null;
  const sum = aspects.reduce((acc, item) => acc + clampReviewScore(item.score, 0), 0);
  return Math.round((sum / aspects.length) * 10) / 10;
}

export function getScoreVerdictLabel(score: number): string {
  if (score >= 9.5) return 'Masterpiece';
  if (score >= 9.0) return 'Essential';
  if (score >= 8.5) return 'Superb';
  if (score >= 8.0) return 'Great';
  if (score >= 7.0) return 'Good';
  if (score >= 6.0) return 'Solid';
  if (score >= 5.0) return 'Mixed';
  return 'Skip';
}

export function formatScoreForScale(score: number, scale: '10' | '100' = '10'): string {
  const clamped = clampReviewScore(score, 0);
  if (scale === '100') {
    return String(Math.round(clamped * 10));
  }
  return clamped.toFixed(1);
}

export function computeDiscountPercentValue(
  price?: string,
  originalPrice?: string,
  discountLabel?: string
): number {
  const parsePrice = (s?: string): number | null => {
    if (!s) return null;
    const cleaned = s.replace(/[^0-9.,]/g, '').replace(/,(?=\d{3}\b)/g, '');
    const normalized = cleaned.includes('.') ? cleaned : cleaned.replace(',', '.');
    const n = Number(normalized);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const p = parsePrice(price);
  const o = parsePrice(originalPrice);
  if (p !== null && o !== null && o > p) {
    const pct = Math.round(((o - p) / o) * 100);
    if (pct >= 1 && pct <= 95) return pct;
  }
  if (discountLabel) {
    const m = discountLabel.match(/(\d{1,2})\s*%/);
    if (m?.[1]) {
      const n = Number(m[1]);
      if (n >= 1 && n <= 95) return n;
    }
  }
  return 0;
}

export function computeDiscountPercentLabel(price?: string, originalPrice?: string): string {
  const pct = computeDiscountPercentValue(price, originalPrice);
  return pct > 0 ? `Save ${pct}%` : '';
}

function readString(fields: Record<string, unknown>, key: string, fallback = ''): string {
  const val = fields[key];
  return typeof val === 'string' ? val.trim() : fallback;
}

function readBool(fields: Record<string, unknown>, key: string, fallback: boolean): boolean {
  const val = fields[key];
  return typeof val === 'boolean' ? val : fallback;
}

function parseAspects(raw: unknown): ValdevraReviewAspect[] {
  if (!Array.isArray(raw)) return [];
  const out: ValdevraReviewAspect[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const label = typeof rec.label === 'string' ? rec.label.trim() : '';
    if (!label) continue;
    const score = clampReviewScore(rec.score, 8.0);
    const note = typeof rec.note === 'string' && rec.note.trim() ? rec.note.trim() : undefined;
    out.push({ label, score, note });
  }
  return out;
}

function parseStringList(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .filter((v): v is string => typeof v === 'string')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (typeof raw === 'string') {
    return raw
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function parseSpecs(raw: unknown): ValdevraReviewSpec[] {
  if (!Array.isArray(raw)) return [];
  const out: ValdevraReviewSpec[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const label = typeof rec.label === 'string' ? rec.label.trim() : '';
    const value = typeof rec.value === 'string' ? rec.value.trim() : '';
    if (label && value) out.push({ label, value });
  }
  return out;
}

function parseAffiliateOffers(raw: unknown): ValdevraAffiliateOffer[] {
  if (!Array.isArray(raw)) return [];
  const out: ValdevraAffiliateOffer[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const store = typeof rec.store === 'string' ? rec.store.trim() : '';
    const price = typeof rec.price === 'string' ? rec.price.trim() : '';
    const url = typeof rec.url === 'string' ? rec.url.trim() : '';
    if (!store || !url) continue;
    const originalPrice =
      typeof rec.originalPrice === 'string' && rec.originalPrice.trim()
        ? rec.originalPrice.trim()
        : undefined;
    const label =
      typeof rec.label === 'string' && rec.label.trim() ? rec.label.trim() : undefined;
    const explicitDiscount =
      typeof rec.discountLabel === 'string' && rec.discountLabel.trim()
        ? rec.discountLabel.trim()
        : '';
    const computedDiscount =
      explicitDiscount || computeDiscountPercentLabel(price, originalPrice) || undefined;
    out.push({
      store,
      price,
      originalPrice,
      discountLabel: computedDiscount,
      url,
      label,
      highlight: rec.highlight === true,
    });
  }
  return out;
}

const VALID_NICHES = new Set<string>(REVIEW_NICHE_PRESETS.map((p) => p.id));
const VALID_FORMATS = new Set<string>(['review', 'movie', 'product', 'tutorial', 'comparison']);
const VALID_VIDEO_POS = new Set<string>([
  'after-image',
  'replace-image',
  'center',
  'before-review',
  'bottom',
  'manual',
  'none',
]);
const VALID_REVIEW_POS = new Set<string>([
  'bottom',
  'top',
  'after-video',
  'center',
  'sidebar',
  'split-top-bottom',
]);
const VALID_BTN_STYLES = new Set<string>(['gradient', 'solid', 'outline-glow']);
const VALID_ANIM_STYLES = new Set<string>(['cinematic', 'energetic', 'subtle', 'none']);

export interface ReviewResolveDefaults {
  niche?: ValdevraReviewNicheId;
  articleFormat?: ValdevraArticleFormat;
  videoPosition?: ValdevraVideoPosition;
  reviewBoxPosition?: ValdevraReviewBoxPosition;
}

export function resolveEntryReviewData(
  fields: Record<string, unknown> | undefined,
  defaults: ReviewResolveDefaults = {}
): ResolvedReviewData {
  const f = fields ?? {};
  const rawNiche = readString(f, 'reviewNiche');
  const hasExplicitNiche = VALID_NICHES.has(rawNiche);
  const niche: ValdevraReviewNicheId = hasExplicitNiche
    ? (rawNiche as ValdevraReviewNicheId)
    : (defaults.niche ?? 'games');
  const preset = getReviewNichePreset(niche);

  const rawFormat = readString(f, 'articleFormat');
  const articleFormat: ValdevraArticleFormat = VALID_FORMATS.has(rawFormat)
    ? (rawFormat as ValdevraArticleFormat)
    : (defaults.articleFormat ?? preset.defaultFormat);

  const aspects = parseAspects(f.reviewAspects);
  const pros = parseStringList(f.reviewPros);
  const cons = parseStringList(f.reviewCons);
  const specs = parseSpecs(f.reviewSpecs);
  const affiliateOffers = parseAffiliateOffers(f.affiliateOffers);
  const autoScore = readBool(f, 'reviewAutoScore', aspects.length > 0 && f.reviewScore === undefined);

  const hasExplicitScore =
    typeof f.reviewScore === 'number'
      ? Number.isFinite(f.reviewScore)
      : typeof f.reviewScore === 'string' && f.reviewScore.trim() !== '' && Number.isFinite(Number(f.reviewScore));

  const computedAvg = computeReviewAverage(aspects);
  const score =
    autoScore && computedAvg !== null
      ? computedAvg
      : hasExplicitScore
        ? clampReviewScore(f.reviewScore, 8.5)
        : computedAvg;

  const videoUrl = readString(f, 'videoUrl');
  const parsedVideo = parseSocialVideoUrl(videoUrl);

  const rawVideoPos = readString(f, 'videoPosition');
  const videoPosition: ValdevraVideoPosition = VALID_VIDEO_POS.has(rawVideoPos)
    ? (rawVideoPos as ValdevraVideoPosition)
    : (defaults.videoPosition ?? 'after-image');

  const rawReviewPos = readString(f, 'reviewBoxPosition');
  const reviewBoxPosition: ValdevraReviewBoxPosition = VALID_REVIEW_POS.has(rawReviewPos)
    ? (rawReviewPos as ValdevraReviewBoxPosition)
    : (defaults.reviewBoxPosition ?? 'bottom');

  const rawCoverSource = readString(f, 'coverImageSource');
  const coverImageSource: ValdevraCoverImageSource =
    rawCoverSource === 'auto-from-video' ? 'auto-from-video' : 'default-image';

  const rawBtnStyle = readString(f, 'affiliateButtonStyle');
  const affiliateButtonStyle: ValdevraAffiliateButtonStyle | 'inherit' = VALID_BTN_STYLES.has(rawBtnStyle)
    ? (rawBtnStyle as ValdevraAffiliateButtonStyle)
    : 'inherit';

  const rawAnim = readString(f, 'reviewAnimationStyle');
  const animationStyle: ValdevraAnimationStyle | 'inherit' = VALID_ANIM_STYLES.has(rawAnim)
    ? (rawAnim as ValdevraAnimationStyle)
    : 'inherit';

  const affiliateUrl = readString(f, 'affiliateUrl');
  const affiliatePrice = readString(f, 'affiliatePrice');
  const affiliateOriginalPrice = readString(f, 'affiliateOriginalPrice');
  const headerImageLink = readString(f, 'headerImageLink') || affiliateUrl;

  const explicitEnabled = typeof f.reviewEnabled === 'boolean' ? f.reviewEnabled : undefined;
  const enabled =
    explicitEnabled !== undefined
      ? explicitEnabled
      : score !== null || aspects.length > 0 || pros.length > 0 || cons.length > 0 || Boolean(affiliateUrl);

  return {
    enabled,
    niche,
    hasExplicitNiche,
    articleFormat,
    score,
    autoScore,
    verdictTitle:
      readString(f, 'reviewVerdictTitle') ||
      (score !== null ? getScoreVerdictLabel(score) : preset.verdictHeading),
    verdictSummary: readString(f, 'reviewVerdictSummary') || readString(f, 'excerpt'),
    badgeLabel: readString(f, 'reviewBadgeLabel'),
    aspects,
    pros,
    cons,
    specs,
    reviewBoxPosition,
    animationStyle,
    coverImageSource,
    videoUrl,
    videoTitle: readString(f, 'videoTitle'),
    videoRole: readString(f, 'videoRole') || preset.defaultVideoRole,
    videoDuration: readString(f, 'videoDuration'),
    videoPosition,
    parsedVideo,
    affiliateUrl,
    affiliateLabel: readString(f, 'affiliateLabel'),
    affiliateStoreName: readString(f, 'affiliateStoreName'),
    affiliatePrice,
    affiliateOriginalPrice,
    affiliateDiscountLabel:
      readString(f, 'affiliateDiscountLabel') ||
      computeDiscountPercentLabel(affiliatePrice, affiliateOriginalPrice),
    affiliateCouponCode: readString(f, 'affiliateCouponCode'),
    affiliateButtonStyle,
    affiliateButtonStartColor: readString(f, 'affiliateButtonStartColor'),
    affiliateButtonEndColor: readString(f, 'affiliateButtonEndColor'),
    affiliateButtonTextColor: readString(f, 'affiliateButtonTextColor'),
    affiliateOffers,
    headerImageLink,
    headerImageClickable: readBool(f, 'headerImageClickable', Boolean(headerImageLink)),
    showHeaderScoreCircle: readBool(f, 'showHeaderScoreCircle', true),
    showHeaderAffiliateButton: readBool(f, 'showHeaderAffiliateButton', Boolean(affiliateUrl)),
    releaseYear: readString(f, 'releaseYear'),
  };
}

/**
 * Resolves the primary and fallback cover image URL for an entry, honoring
 * `coverImageSource: 'auto-from-video'` when a YouTube/Vimeo/Dailymotion URL is attached.
 */
export function resolveReviewCoverImage(
  fields: Record<string, unknown> | undefined,
  review: ResolvedReviewData
): { primaryUrl: string; fallbackUrl: string } {
  const defaultImg =
    fields && typeof fields.featuredImage === 'string' ? fields.featuredImage.trim() : '';
  if (review.coverImageSource === 'auto-from-video' && review.parsedVideo.autoThumbnailUrl) {
    return {
      primaryUrl: review.parsedVideo.autoThumbnailUrl,
      fallbackUrl: review.parsedVideo.fallbackThumbnailUrl || defaultImg,
    };
  }
  return {
    primaryUrl: defaultImg || review.parsedVideo.fallbackThumbnailUrl || '',
    fallbackUrl: review.parsedVideo.fallbackThumbnailUrl || '',
  };
}
