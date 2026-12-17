import type { ValdevraContentEntry } from '@cmsvaldevra/sdk';

export interface SeoAnalysisResult {
  score: number;
  titleLength: number;
  descriptionLength: number;
  keywordCount: number;
  headingCount: number;
  checks: { label: string; passed: boolean; hint: string }[];
}

export interface SeoService {
  analyzeEntry: (entry: ValdevraContentEntry) => SeoAnalysisResult;
}

export function analyzeSeo(entry: ValdevraContentEntry): SeoAnalysisResult {
  const seoTitle =
    typeof entry.fields.seoTitle === 'string' && entry.fields.seoTitle.trim()
      ? entry.fields.seoTitle.trim()
      : entry.title;
  const seoDesc =
    typeof entry.fields.seoDescription === 'string' && entry.fields.seoDescription.trim()
      ? entry.fields.seoDescription.trim()
      : typeof entry.fields.excerpt === 'string'
        ? entry.fields.excerpt.trim()
        : '';
  const focusKeyword =
    typeof entry.fields.focusKeyword === 'string' ? entry.fields.focusKeyword.trim().toLowerCase() : '';

  const blockText = entry.blocks
    .map((b) => JSON.stringify(b.data))
    .join(' ')
    .toLowerCase();
  const headingCount = entry.blocks.filter((b) => b.type === 'heading').length;

  const keywordCount = focusKeyword
    ? `${seoTitle} ${seoDesc} ${blockText}`.toLowerCase().split(focusKeyword).length - 1
    : 0;

  const checks = [
    {
      label: 'SEO Title Length (30–65 chars)',
      passed: seoTitle.length >= 30 && seoTitle.length <= 65,
      hint: `Current length: ${seoTitle.length} characters`,
    },
    {
      label: 'Meta Description (70–160 chars)',
      passed: seoDesc.length >= 70 && seoDesc.length <= 160,
      hint: `Current length: ${seoDesc.length} characters`,
    },
    {
      label: 'Structured Headings Present',
      passed: headingCount > 0,
      hint: `${headingCount} heading block(s) found`,
    },
    {
      label: 'Focus Keyword Utilization',
      passed: focusKeyword.length > 0 && keywordCount >= 1,
      hint: focusKeyword ? `Found "${focusKeyword}" ${keywordCount} time(s)` : 'Set a focus keyword',
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);

  return {
    score,
    titleLength: seoTitle.length,
    descriptionLength: seoDesc.length,
    keywordCount,
    headingCount,
    checks,
  };
}
