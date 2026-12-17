import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraNewsletterManifest } from './manifest';
import { newsletterSettingsConfig, type NewsletterSettings } from './settings';
import {
  NewsletterEditor,
  createNewsletterAfterContentSlot,
  createNewsletterRender,
} from './components/NewsletterComponents';

export { valdevraNewsletterManifest, newsletterSettingsConfig };

export const valdevraNewsletterPlugin = defineValdevraPlugin<NewsletterSettings>({
  manifest: valdevraNewsletterManifest,
  settings: newsletterSettingsConfig,
  blocks: (api, ctx) => [
    {
      type: 'newsletter-cta',
      label: 'Newsletter CTA',
      category: 'plugin',
      description: 'Inline email capture block',
      defaultData: { title: 'Subscribe to Our Dispatch' },
      EditorComponent: NewsletterEditor,
      RenderComponent: createNewsletterRender(api, ctx.getSettings),
    },
  ],
  slots: (api, ctx) => [
    {
      slotName: 'frontend.afterContent',
      priority: 10,
      Component: createNewsletterAfterContentSlot(api, ctx.getSettings),
    },
  ],
});

export default valdevraNewsletterPlugin;
