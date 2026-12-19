# @valdevra-cms/permissions

Capability-based plugin permission guards, RBAC wildcard matching, and object deep-freeze helpers for **ValdevraCMS**.

## Installation

```bash
npm install @valdevra-cms/permissions @valdevra-cms/shared @valdevra-cms/validation
```

## Usage

```ts
import { canUserPerform, assertPermission } from '@valdevra-cms/permissions';

assertPermission('my-plugin', ['content:read'], 'content:read', 'query entries');
```

## License

MIT
