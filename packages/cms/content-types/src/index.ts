import {
  VALDEVRA_ERROR_CODES,
  ValdevraValidationError,
  type ValdevraContentTypeSchema,
} from '@valdevra-cms/shared';
import { ContentTypeSchemaZod } from '@valdevra-cms/validation';

export const BUILTIN_CONTENT_TYPES: readonly ValdevraContentTypeSchema[] = Object.freeze([
  {
    id: 'page',
    name: 'Pages',
    singularName: 'Page',
    slugPrefix: '/',
    description: 'Static landing pages, documentation pages, and editorial cornerstones.',
    icon: 'file-text',
    supportsBlocks: true,
    supportsI18n: true,
    fields: [
      { key: 'excerpt', label: 'Summary / Excerpt', type: 'textarea', localizable: true },
      { key: 'featuredImage', label: 'Featured Image', type: 'media' },
      { key: 'seoTitle', label: 'SEO Title', type: 'text', localizable: true },
      { key: 'seoDescription', label: 'SEO Description', type: 'textarea', localizable: true },
      { key: 'focusKeyword', label: 'Focus Keyword', type: 'text' },
    ],
    registeredBy: 'core',
  },
  {
    id: 'post',
    name: 'Articles',
    singularName: 'Article',
    slugPrefix: '/posts/',
    description: 'Editorial dispatches, reviews, guides, and blog posts.',
    icon: 'newspaper',
    supportsBlocks: true,
    supportsI18n: true,
    fields: [
      { key: 'category', label: 'Category', type: 'text', required: true },
      { key: 'readTime', label: 'Reading Time', type: 'text' },
      { key: 'excerpt', label: 'Summary / Excerpt', type: 'textarea', localizable: true },
      { key: 'featuredImage', label: 'Featured Image', type: 'media' },
      { key: 'seoTitle', label: 'SEO Title', type: 'text', localizable: true },
      { key: 'seoDescription', label: 'SEO Description', type: 'textarea', localizable: true },
      { key: 'focusKeyword', label: 'Focus Keyword', type: 'text' },
    ],
    registeredBy: 'core',
  },
]);

export class ContentTypeRegistry {
  private readonly types = new Map<string, ValdevraContentTypeSchema>();
  private readonly builtinIds = new Set(BUILTIN_CONTENT_TYPES.map((t) => t.id));

  constructor(customTypes: ReadonlyArray<ValdevraContentTypeSchema> = []) {
    for (const ct of BUILTIN_CONTENT_TYPES) {
      this.types.set(ct.id, structuredClone(ct));
    }
    for (const ct of customTypes) {
      this.register(ct);
    }
  }

  isBuiltIn(typeId: string): boolean {
    return this.builtinIds.has(typeId);
  }

  has(typeId: string): boolean {
    return this.types.has(typeId);
  }

  get(typeId: string): ValdevraContentTypeSchema | undefined {
    const found = this.types.get(typeId);
    return found ? structuredClone(found) : undefined;
  }

  list(): ValdevraContentTypeSchema[] {
    return [...this.types.values()].map((ct) => structuredClone(ct));
  }

  register(schema: ValdevraContentTypeSchema): ValdevraContentTypeSchema {
    const parsed = ContentTypeSchemaZod.safeParse(schema);
    if (!parsed.success) {
      throw new ValdevraValidationError(
        'Invalid content type schema definition.',
        parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`),
        '@valdevra-cms/content-types'
      );
    }
    const clean = structuredClone(parsed.data);
    this.types.set(clean.id, clean);
    return structuredClone(clean);
  }

  unregister(typeId: string): boolean {
    if (this.builtinIds.has(typeId)) {
      throw new ValdevraValidationError(
        `Built-in content type "${typeId}" cannot be unregistered.`,
        [VALDEVRA_ERROR_CODES.FORBIDDEN],
        '@valdevra-cms/content-types'
      );
    }
    return this.types.delete(typeId);
  }

  unregisterByPlugin(pluginId: string): number {
    let removed = 0;
    for (const [id, schema] of this.types.entries()) {
      if (!this.builtinIds.has(id) && schema.registeredBy === pluginId) {
        this.types.delete(id);
        removed += 1;
      }
    }
    return removed;
  }
}
