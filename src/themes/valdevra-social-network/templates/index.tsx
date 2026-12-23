import type { ValdevraThemeTemplates } from '@cmsvaldevra/sdk';
import {
  SocialNetworkArchive,
  SocialNetworkHome,
  SocialNetworkNotFound,
  SocialNetworkPage,
  SocialNetworkSearch,
  SocialNetworkShell,
  SocialNetworkSingle,
} from '../components/SocialThemeTemplates';

export const valdevraSocialNetworkTemplates: ValdevraThemeTemplates = {
  Shell: SocialNetworkShell,
  Home: SocialNetworkHome,
  Single: SocialNetworkSingle,
  Page: SocialNetworkPage,
  Archive: SocialNetworkArchive,
  Search: SocialNetworkSearch,
  NotFound: SocialNetworkNotFound,
};
