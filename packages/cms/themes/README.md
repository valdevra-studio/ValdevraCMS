# @valdevra-cms/themes

CSS custom-property design token mappers, WCAG 2.1 contrast auditing, and headless theme registry utilities for **ValdevraCMS**.

## Installation

```bash
npm install @valdevra-cms/themes @valdevra-cms/shared @valdevra-cms/validation
```

## Usage

```ts
import { auditThemeTokens, themeTokensToCssVars } from '@valdevra-cms/themes';

const vars = themeTokensToCssVars(tokens);
const report = auditThemeTokens(tokens);
console.log(report.grade, report.score);
```

## License

MIT
