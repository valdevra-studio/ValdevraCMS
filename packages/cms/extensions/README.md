# `@valdevra-cms/extensions`

Headless extension runtime engines for ValdevraCMS plugins and themes:

- `IsolatedHookEngine` (error-contained action & filter pipeline with recursion guard)
- `ValdevraNpmLibraryRegistry` (SemVer-checked local npm library bridge)
- `evaluatePluginConflicts` / `evaluateCoreModuleConflicts` / `auditCoreStackConflicts`
- `defineValdevraPlugin`, `defineValdevraTheme`, `validateExternalPlugin`, `validateExternalTheme`
- `createMockPluginAPI`, `testValdevraPlugin`, `certifyExternalExtension`, `verifyExtensionBeforeInstall`
