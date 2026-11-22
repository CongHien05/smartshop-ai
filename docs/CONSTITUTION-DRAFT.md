# SmartShop AI — Draft Project Constitution

**Version:** 0.1.0 (proposed)  
**Status:** DRAFT, do not mark ratified until team approves.

## Principle I — Specification before implementation
Every production feature MUST have a feature specification with user stories, observable acceptance criteria and links to FR/UC IDs in `docs/SRS-SmartShop-AI-v1.0.md`. No agent may introduce features outside approved scope without a documented change.

## Principle II — Security and ownership by design
All sensitive reads/writes MUST enforce authentication and authorization on the server/database (including row ownership/RLS). Never trust UI authorization, submitted totals, role flags or product ownership from client inputs. API secrets and service-role keys MUST remain server-side.

## Principle III — Data integrity is non-negotiable
Checkouts MUST be atomic with inventory consistency, idempotent retry handling, seller separation and immutable purchase-price snapshots. Order cancellation MUST be idempotent. Missing successful transaction MUST NOT produce partial orders.

## Principle IV — AI grounded in catalog, not invented facts
AI recommendations MUST reference real active products retrieved from the database, with valid product IDs and server-verified prices. The assistant MUST state uncertainty or lack of suitable results. Log and evaluate AI quality without exposing secret or private user content.

## Principle V — Cross-platform consistency
Web and mobile MUST share business rules through documented API contracts. Differences in UI are allowed; divergences in permissions/order calculations are not. Support Web and Android acceptance testing; document iOS verification limitations explicitly.

## Principle VI — Tests and observability
P0 features MUST have test cases tied to acceptance criteria. Include negative authorization tests, inventory concurrency, invalid uploads, and AI hallucination tests. Keep reproducible seed data, errors without secrets, and demonstrable QA evidence.

## Principle VII — MVP discipline
P0 features take precedence; P1 only when P0 quality gates pass. No real-money payments, production logistics or livestream in MVP. An academic demo must label mock transactions and simulated data as such.

## Principle VIII — Documentation traceability
Maintain ID traceability SRS -> feature spec -> plan -> tasks -> tests. State assumptions and risks. Team review is required for changes to data model, roles, payment rules or security model.

## Development workflow
Constitution -> Specify -> Clarify -> Plan -> Checklist -> Tasks -> Analyze -> Implement -> Converge. Follow command syntax for the Codex integration installed in the project.

## Governance
- Team lead reviews specification and approves scope changes.
- Every PR must link FR/UC/TC identifiers affected.
- Ratification date: TODO, after team approval.
- Amendments require a change record and semantic version bump.
