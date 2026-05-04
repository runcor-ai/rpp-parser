<!--
Sync Impact Report
==================
Version change: 0.0.0 → 1.0.0 (initial ratification)
Modified principles: N/A (initial)
Added sections: All (initial constitution)
-->

# rpp-parser Constitution

## Core Principles

### I. Standalone Sibling First (NON-NEGOTIABLE)

`rpp-parser` MUST be a standalone, independently testable, independently consumable Node.js package. It MUST NOT modify any other repo in the runcor-ai family (runcor, runcor-substrate, runcor-memory, runcor-data, runcor-integration, runcor-dialectic, autonomous-company-engine, rpp). Integration with other siblings happens through documented hooks (consumer imports the parser), never through code changes to those siblings.

Rationale: Build methodology — every component proves itself standalone before being folded into consumers.

### II. Spec Compliance (NON-NEGOTIABLE)

The parser MUST faithfully implement R++ language v0.5 as documented in `runcor-ai/rpp/rpp-language-reference-v0.5.md`. All 10 top-level blocks MUST be supported (TARGET, TOKENS, FORMAT, MAP, DATA, INIT, STRUCTURE, COMPONENT, BEHAVIOR, CHECKLIST). Aliases `SECTION` and `VIEW` for COMPONENT MUST be honored. The parser MUST handle every example in the language reference without errors.

Rationale: An R++ parser that doesn't parse all valid R++ is worse than no parser — it breaks the spec compliance contract that downstream consumers (substrate, future skill-consolidation) depend on.

### III. Real-Source Validation (NON-NEGOTIABLE)

The parser MUST successfully parse every `.rpp` file currently in use across the runcor-ai org:
- `runcor-substrate/specs/evaluate-action.rpp` (uses undocumented `RUNTIME_INPUTS` block)
- `runcor-data/specs/*.rpp` (5 files)
- `runcor-integration/specs/*.rpp` (5 files)
- `runcor-memory/specs/*.rpp` (4 files)
- `autonomous-company-engine/specs/*.rpp` (8 files)

If any real-world spec uses a syntax not in the v0.5 reference, the parser MUST handle it (with a deprecation/extension warning) — never reject it silently.

Rationale: If the parser can't read what's already shipping, it's useless.

### IV. Diagnostics Over Errors

When the parser encounters invalid input, it MUST emit structured `Diagnostic` objects with `{severity, message, span: {line, column, length}, code}` — not throw exceptions. Exceptions are reserved for catastrophic failures (corrupt input, out-of-memory). The parser MUST attempt to recover and continue parsing after a diagnostic is emitted, returning a partial AST plus the diagnostic list.

Rationale: Consumers (e.g. `runcor-skills` synthesizing R++ specs from outcomes) need to know what's wrong AND keep working. A parser that throws on the first error breaks the dialectic-driven spec rewriting loop.

### V. Zero Runtime Dependencies

The parser MUST have zero production dependencies (`dependencies: {}` in package.json). All parsing, AST construction, and validation MUST be implemented in pure TypeScript with no external libraries. Dev dependencies (vitest, tsup, typescript) are permitted.

Rationale: A parser that consumers embed in agent loops shouldn't drag in deps. Zero deps = no supply-chain risk, no version conflicts with consumers, no install-time cost.

## Quality Gates

- **Test framework**: Vitest (matches runcor sibling convention)
- **Test tiers**:
  - `unit/` — per-block parser tests with hand-written R++ snippets
  - `integration/` — full real-world `.rpp` files from runcor org
  - `regression/` — every example in the language reference must round-trip
- **Coverage gate**: ≥80% line coverage on `src/`, 100% on `src/lexer.ts` and `src/parser.ts` core paths
- **Real-source gate**: every `.rpp` file in the runcor-ai org parses cleanly on every release
- **Type safety**: TypeScript strict mode
- **No new runtime deps** without amending Principle V

## Development Workflow

- Specs live in `specs/NNN-feature-name/` per spec-kit convention
- Each parser change MUST update integration tests with new fixtures
- Real-source gate runs on every CI build (downloads `.rpp` files from runcor org)
- Language-spec changes (`v0.5 → v0.6`) require a new feature spec under `specs/`

## Governance

This constitution supersedes all other practices for `rpp-parser`. Amendments require a spec under `specs/NNN-amendment-...` and version bump per semver:
- MAJOR: Principle removal or backward-incompatible AST shape change
- MINOR: New language feature support / new principle
- PATCH: Clarifications and bug fixes

**Version**: 1.0.0 | **Ratified**: 2026-05-03 | **Last Amended**: 2026-05-03
