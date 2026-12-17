import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraReviewScoreManifest } from './manifest';
import { reviewScoreSettingsConfig, type ReviewScoreSettings } from './settings';
import {
  ReviewScorecardBlockEditor,
  createReviewScoreAfterSlot,
  createReviewScoreBeforeSlot,
  createReviewScoreSidebarSlot,
  createReviewScorecardBlockRender,
} from './components/ReviewScorecardComponents';

export { valdevraReviewScoreManifest, reviewScoreSettingsConfig };

export const valdevraReviewScorePlugin = defineValdevraPlugin<ReviewScoreSettings>({
  manifest: valdevraReviewScoreManifest,
  settings: reviewScoreSettingsConfig,
  blocks: (_api, ctx) => [
    {
      type: 'review-scorecard',
      label: 'Review Scorecard',
      category: 'plugin',
      description: 'Standalone animated circular score ring with criteria breakdown bars.',
      defaultData: {
        title: 'Final Review Verdict',
        niche: 'games',
        badgeLabel: "Editor's Choice",
        verdictSummary: 'Balanced performance, sharp craftsmanship, and standout daily value.',
        autoScore: true,
        score: 9.0,
        aspects: [
          { label: 'Performance', score: 9.2, note: 'Fast and consistent under heavy loads.' },
          { label: 'Design & Build', score: 9.0, note: 'Refined finish with durable materials.' },
          { label: 'Features', score: 8.8, note: 'Thoughtful controls and modern ergonomics.' },
          { label: 'Value', score: 9.0, note: 'Competitive pricing for its class.' },
        ],
      },
      EditorComponent: ReviewScorecardBlockEditor,
      RenderComponent: createReviewScorecardBlockRender(ctx.getSettings),
    },
  ],
  slots: (_api, ctx) => [
    {
      slotName: 'frontend.beforeContent',
      priority: 15,
      Component: createReviewScoreBeforeSlot(ctx.getSettings),
    },
    {
      slotName: 'frontend.afterContent',
      priority: 5,
      Component: createReviewScoreAfterSlot(ctx.getSettings),
    },
    {
      slotName: 'frontend.sidebar',
      priority: 12,
      Component: createReviewScoreSidebarSlot(ctx.getSettings),
    },
  ],
});

export default valdevraReviewScorePlugin;
