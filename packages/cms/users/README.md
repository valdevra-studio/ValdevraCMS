# @valdevra-cms/users

User directory, RBAC role lifecycle guards, session switching, and per-user extension libraries for **ValdevraCMS**.

## Installation

```bash
npm install @valdevra-cms/users @valdevra-cms/shared @valdevra-cms/permissions
```

## Usage

```ts
import { UserDirectoryService } from '@valdevra-cms/users';

const directory = new UserDirectoryService({ users, roles, activeUserId: 'user-superadmin' });
console.log(directory.can('content:write'));
```

## License

MIT
