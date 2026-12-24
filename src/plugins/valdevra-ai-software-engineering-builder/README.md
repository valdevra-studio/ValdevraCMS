# Valdevra AI Software Engineering Builder

Factory master plugin (`valdevra-ai-software-engineering-builder`) responsible for designing, generating, validating, packaging, versioning, incrementally updating, and maintaining:

1. **AI Software Engineering Master Plugin** (`valdevra-ai-software-engineering`) — runtime engineering engine with 24 independent modules, 12 specialized agents, 10-stage app generation, and strict project isolation.
2. **AI Software Engineering Studio Theme** (`valdevra-ai-software-engineering-theme`) — project-installable development studio consuming `ai-engineering:core` exclusively via `sdk.getService()`.

## Architectural Guarantee
- Never modifies or replaces the parent Valdevra Studio dashboard.
- Generated products have zero runtime dependency on this Builder plugin.
- Incremental generation preserves `customModified` artifacts and stores pre-upgrade rollback snapshots.
- Strictly adheres to SDK isolation (zero `src/core/*` or sibling-plugin imports).
