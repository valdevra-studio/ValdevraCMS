import type { ValdevraThemeTemplates } from '@cmsvaldevra/sdk';
import { EditorialShell } from '../components/EditorialShell';
import { EditorialHome } from '../components/EditorialHome';
import { EditorialPage, EditorialSingle } from '../components/EditorialArticle';
import {
  EditorialArchive,
  EditorialNotFound,
  EditorialSearch,
} from '../components/EditorialArchive';

export const valdevraEditorialProTemplates: ValdevraThemeTemplates = {
  Shell: EditorialShell,
  Home: EditorialHome,
  Single: EditorialSingle,
  Page: EditorialPage,
  Archive: EditorialArchive,
  Search: EditorialSearch,
  NotFound: EditorialNotFound,
};
