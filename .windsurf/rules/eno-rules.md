---
trigger: always_on
---

# Eno Machine Development Rules

## Code Organization
- **Surgical updates only**: Modify existing files; don't create duplicate implementations
- **No random .md files**: Documentation goes in `_docs/` only
- **Plan before coding**: Update task plan before generating new files

## Licensing Discipline
- **GPL Firewall**: Never import Drift code into Oblique packages
- **Communication**: Oblique ↔ Drift via HTTP/JSON only
- **Clean Room**: No copy-paste from TidalCycles/Strudel source code
- **License headers**: Every Drift file must have GPL-3.0 header

## Architecture Constraints
- **Drift**: Stateless microservice (1 instance per channel)
- **Oblique**: Stateful orchestrator (manages channel registry)
- **SuperDirt**: Black box (configure, don't modify)

## Testing Requirements
- **Drift**: TDD mandatory - write tests before implementation
- **Oblique**: Integration tests for agent workflows
- **No manual testing**: Automate OSC message validation

## AI Agent Development
- **Use GPT-5**: Leverage `reasoning: { effort: "high" }` for Composer agent
- **Structured outputs**: All agents return Zod-validated schemas
- **RAG first**: Query vector store before generating patterns
- **Eval loop**: Critic agent must validate before sending to Drift

## Observability Requirements
- **Structured logging**: Winston or Pino with JSON format
- **Correlation IDs**: Every log must include channel_id and morph_id where applicable
- **Metrics**: Prometheus metrics for all critical paths
- **Health checks**: Every service must expose GET /health endpoint

## Database Conventions
- **Use PostgreSQL**: With pgvector extension for RAG
- **JSONB for configs**: Store Drift JSON configurations in JSONB columns
- **UUIDs for IDs**: Use gen_random_uuid() for all primary keys
- **Timestamps**: Always include created_at, updated_at where applicable

## Deployment Conventions
- **Containerization**: All services must be Docker-compatible
- **Environment variables**: Never hardcode credentials or URLs
- **Graceful shutdown**: Handle SIGTERM for clean container termination
- **Health checks**: Must respond within 2 seconds