import type { ValdevraThemeTemplates } from '@cmsvaldevra/sdk';
import {
  EngineeringStudioArchive,
  EngineeringStudioHome,
  EngineeringStudioNotFound,
  EngineeringStudioPage,
  EngineeringStudioSearch,
  EngineeringStudioShell,
  EngineeringStudioSingle,
} from '../components/EngineeringThemeTemplates';

export const valdevraAiEngThemeTemplates: ValdevraThemeTemplates = {
  Shell: EngineeringStudioShell,
  Home: EngineeringStudioHome,
  Single: EngineeringStudioSingle,
  Page: EngineeringStudioPage,
  Archive: EngineeringStudioArchive,
  Search: EngineeringStudioSearch,
  NotFound: EngineeringStudioNotFound,
};
