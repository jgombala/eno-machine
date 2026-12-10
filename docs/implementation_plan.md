# Eno Machine: Implementation Plan

**Status:** Architecture Complete - Ready for Development  
**Last Updated:** December 6, 2025

## Executive Summary

This document outlines the phased implementation plan for the Eno Machine generative music system. The architecture has been validated and all critical design decisions have been made.

## Confirmed Architecture Decisions

### ✅ Deployment Model
- **Environment:** AWS/GCP cloud (headless services)
- **Development:** Local testing, cloud production
- **Services:** 3 independent services (Oblique, Drift, SuperDirt)
- **Scaling:** 1-2 concurrent creators, 100s-1000s consumers via RTMP

### ✅ Channel Architecture
- **Model:** 1:1 channel-to-Drift-instance mapping
- **Lifecycle:** Persistent 24/7 processes until paused/stopped
- **Creation:** On-demand via creator prompt
- **Orchestration:** Oblique manages Drift container lifecycle via ECS/K8s API

### ✅ Morphing Strategy
- **Type:** Option B+ (Oblique stays active, periodic morphing)
- **Triggers:** 4 types
  1. **Agentic** - Autonomous AI-driven evolution (timer-based)
  2. **Manual** - Creator via web UI controls
  3. **Chat** - Twitch/YouTube community input
  4. **External** - News/weather feed integration
- **Mechanism:** Hot-swap via Drift `/morph` endpoint (no audio interruption)

### ✅ Data Layer
- **Database:** PostgreSQL with pgvector extension
- **RAG:** Vector embeddings for musical strategies + learned patterns
- **Schema:** 4 core tables (channels, morph_triggers, morph_history, musical_strategies)

### ✅ Observability
- **Logging:** Winston/Pino with structured JSON
- **Metrics:** Prometheus for telemetry
- **Health Checks:** All services expose `/pulse` endpoints
- **Alerting:** Timing drift, morph failures, container crashes

## Implementation Phases

### Phase 1: Foundation (Weeks 1-3)
**Goal:** Core infrastructure and basic Drift engine

#### 1.1 Project Setup
- [ ] Initialize monorepo structure (packages/drift-legacy, packages/oblique)
- [ ] Configure TypeScript, ESLint, Prettier
- [ ] Set up Docker Compose for local development
- [ ] Configure PostgreSQL with pgvector extension
- [ ] Set up GitHub Actions CI/CD pipeline

#### 1.2 Drift MVP (GPL-3.0)
- [ ] Implement basic pattern primitives (sequence, slow, fast)
- [ ] Build self-correcting clock with hrtime
- [ ] Implement OSC client (node-osc)
- [ ] Create mini-notation parser (basic: "0 1 2 ~")
- [ ] Add POST /morph endpoint with Zod validation
- [ ] Add GET /pulse endpoint
- [ ] Write unit tests (TDD approach)
- [ ] Add GPL-3.0 license headers to all files

#### 1.3 SuperDirt Setup
- [ ] Install SuperCollider + SuperDirt
- [ ] Create startup.scd configuration
- [ ] Load standard Dirt samples
- [ ] Test OSC communication from Drift
- [ ] Document SuperDirt configuration

**Deliverable:** Drift can play simple patterns through SuperDirt

---

### Phase 2: Oblique Core (Weeks 4-6)
**Goal:** Basic AI agent system and channel management

#### 2.1 Database Schema
- [ ] Implement schema from architecture_implementation_guide.md
- [ ] Create migration scripts (using node-pg-migrate or Prisma)
- [ ] Seed musical_strategies table with curated examples
- [ ] Set up pgvector indexes

#### 2.2 Channel Manager Service
- [ ] Implement Channel CRUD API (Express)
- [ ] Build container orchestration client (AWS ECS SDK or K8s client)
- [ ] Implement channel lifecycle (create, pause, resume, stop)
- [ ] Add channel health monitoring
- [ ] Write integration tests

#### 2.3 Basic AI Agents (OpenAI Agents SDK)
- [ ] Implement Director agent (prompt → tags)
- [ ] Implement Librarian agent (RAG query with pgvector)
- [ ] Implement Composer agent (GPT-5 with high reasoning)
- [ ] Implement Critic agent (validation + scoring)
- [ ] Configure structured outputs with Zod schemas
- [ ] Add agent telemetry (token usage tracking)

**Deliverable:** Can create a channel from a prompt, generates basic Drift JSON

---

### Phase 3: Advanced Drift Features (Weeks 7-9)
**Goal:** Support complex patterns from reference examples

#### 3.1 Advanced Mini-Notation
- [ ] Implement subdivision: `[0 1]`
- [ ] Implement alternation: `<0 1>`
- [ ] Implement speed: `0*2`
- [ ] Implement elongation: `0@2`
- [ ] Implement rests: `~`
- [ ] Write comprehensive parser tests

#### 3.2 Pattern Transformations
- [ ] Implement `mask(pattern)`
- [ ] Implement `euclid(n, k)`
- [ ] Implement `jux(fn)` (stereo splitting)
- [ ] Implement `chunk(n, fn)`
- [ ] Implement `rarely(fn)`, `degrade()`
- [ ] Add transformation pipeline processor

#### 3.3 Signal Functions (LFOs)
- [ ] Implement `sine`, `saw`, `square` oscillators
- [ ] Implement `rand` (deterministic per-cycle)
- [ ] Implement `perlin` noise
- [ ] Add LFO evaluation engine (per-tick)
- [ ] Support LFO parameter strings (e.g., "sine.range(3,8).slow(8)")

**Deliverable:** Can execute "Coastline" reference example

---

### Phase 4: Morphing System (Weeks 10-12)
**Goal:** Implement all 4 morph trigger types

#### 4.1 Morph Orchestrator
- [ ] Build event-driven morph queue
- [ ] Implement guardrails (rate limiting, validation)
- [ ] Add morph history tracking
- [ ] Implement feedback loop (successful morphs → RAG)

#### 4.2 Agentic Trigger
- [ ] Timer-based scheduler (configurable interval)
- [ ] Context-aware variation generation
- [ ] Gradual evolution algorithm (small changes)

#### 4.3 Manual Trigger
- [ ] Web API endpoints for parameter adjustments
- [ ] Config merging logic
- [ ] Real-time preview (optional)

#### 4.4 Chat Trigger
- [ ] Twitch/YouTube chat integration (webhooks or polling)
- [ ] Sentiment analysis (OpenAI moderation API)
- [ ] Command parsing ("make it darker", "more drums")
- [ ] Community voting system (optional)

#### 4.5 External Data Trigger
- [ ] Weather API integration (OpenWeatherMap)
- [ ] News feed integration (RSS or NewsAPI)
- [ ] Event detection logic
- [ ] Context injection into Composer prompt

**Deliverable:** All 4 morph triggers functional

---

### Phase 5: Observability & Production Readiness (Weeks 13-14)
**Goal:** Production-grade monitoring and deployment

#### 5.1 Logging & Metrics
- [ ] Integrate Winston/Pino in all services
- [ ] Add Prometheus metrics exporters
- [ ] Set up Grafana dashboards
- [ ] Configure alerting rules (PagerDuty/Slack)

#### 5.2 Infrastructure as Code
- [ ] Create Terraform/CloudFormation templates
- [ ] Configure ECS task definitions or K8s manifests
- [ ] Set up RDS PostgreSQL instance
- [ ] Configure VPC, security groups, IAM roles

#### 5.3 Testing & QA
- [ ] End-to-end tests (channel creation → morphing → audio output)
- [ ] Load testing (multiple concurrent channels)
- [ ] Chaos engineering (container failures, network issues)
- [ ] Audio quality validation

**Deliverable:** Production-ready system with monitoring

---

### Phase 6: Web Interface (Weeks 15-17)
**Goal:** Creator-facing web application

#### 6.1 Frontend (React/Next.js)
- [ ] Channel creation form
- [ ] Channel dashboard (status, controls)
- [ ] Real-time audio visualization (optional)
- [ ] Morph trigger configuration UI
- [ ] Morph history viewer

#### 6.2 Authentication & Authorization
- [ ] User authentication (Auth0, Clerk, or custom)
- [ ] Channel ownership model
- [ ] API key management for creators

#### 6.3 RTMP Streaming Integration
- [ ] Design audio capture service (Drift → FFmpeg)
- [ ] Integrate AWS MediaLive or custom FFmpeg pipeline
- [ ] Configure YouTube/Twitch streaming endpoints
- [ ] Add stream health monitoring

**Deliverable:** Full creator workflow (prompt → channel → stream)

---

## Technical Stack Summary

### Oblique (Proprietary)
- **Runtime:** Node.js 20+
- **Language:** TypeScript 5.0+
- **Framework:** Express 4.x
- **AI:** OpenAI Agents SDK, GPT-5
- **Database:** PostgreSQL 15+ with pgvector
- **ORM:** Prisma or node-postgres
- **Logging:** Winston
- **Metrics:** prom-client

### Drift (GPL-3.0)
- **Runtime:** Node.js 20+
- **Language:** TypeScript 5.0+
- **Framework:** Express 4.x
- **Validation:** Zod 3.x
- **OSC:** node-osc
- **Testing:** Jest or Vitest
- **Logging:** Pino (lightweight)

### Infrastructure
- **Cloud:** AWS (ECS, RDS, MediaLive) or GCP (GKE, Cloud SQL)
- **Containers:** Docker
- **Orchestration:** ECS or Kubernetes
- **Database:** PostgreSQL 15+ with pgvector extension
- **Monitoring:** Prometheus + Grafana
- **CI/CD:** GitHub Actions

## Risk Mitigation

### Technical Risks
1. **Timing Drift Accumulation**
   - Mitigation: High-resolution clock with self-correction, extensive testing
   
2. **GPL License Contamination**
   - Mitigation: Strict HTTP-only communication, code review process
   
3. **AI Hallucination (Bad Patterns)**
   - Mitigation: Critic agent validation, RAG grounding, human-in-loop for learning

4. **Container Orchestration Complexity**
   - Mitigation: Start with ECS (simpler), migrate to K8s if needed

### Operational Risks
1. **Channel Crash Recovery**
   - Mitigation: Auto-restart with last known config, persistent state in DB
   
2. **Cost Overruns (GPT-5 tokens)**
   - Mitigation: Token usage monitoring, caching, prompt optimization

3. **Audio Quality Degradation**
   - Mitigation: Timing drift alerts, audio analysis pipeline

## Success Metrics

### MVP (End of Phase 4)
- [ ] Can create channel from natural language prompt
- [ ] Channel runs 24/7 without crashes for 48+ hours
- [ ] Timing drift < 5ms sustained
- [ ] Morph success rate > 80% (Critic score > 0.8)
- [ ] All 4 morph triggers functional

### Production (End of Phase 6)
- [ ] 5+ concurrent channels running
- [ ] 99.9% uptime for Oblique service
- [ ] < 2s latency for manual morphs
- [ ] Successful RTMP stream to YouTube/Twitch
- [ ] Creator web interface functional

## Next Steps

1. **Review this plan** - Confirm phases and priorities
2. **Set up development environment** - Docker Compose, PostgreSQL, SuperCollider
3. **Start Phase 1.2** - Build Drift MVP with TDD approach
4. **Weekly check-ins** - Review progress, adjust plan as needed

---

**Questions or concerns?** Let's discuss before starting implementation.
