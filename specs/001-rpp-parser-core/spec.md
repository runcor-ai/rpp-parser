# Feature Specification: rpp-parser v1.0 — Core Lexer + Parser + AST

**Feature Branch**: `001-rpp-parser-core`
**Created**: 2026-05-03
**Status**: Draft

## Summary

Pure-TypeScript parser for R++ language v0.5. Tokenizes R++ source into a stream, parses into a typed AST covering all 10 top-level blocks, emits structured diagnostics with source spans on invalid input. Zero runtime dependencies. Used by future runcor siblings (`runcor-skills`, validation hooks in `runcor-substrate`) to mechanically read and rewrite R++ specs.

## User Scenarios & Testing

### User Story 1 — Parse a valid R++ source into a typed AST (P1 — MVP)

A consumer imports `parse(source)` and gets back `{ast, diagnostics}`. For valid R++, `diagnostics` is empty and `ast.blocks` contains one entry per top-level block (TARGET, TOKENS, FORMAT, etc.) with full structured content (e.g. TOKENS becomes `Map<string, TokenValue>`, FORMAT becomes `FormatFunction[]`, BEHAVIOR becomes `BehaviorRule[]`).

**Independent Test**: `parse(rppText)` returns an AST that round-trips: serializing the AST back to R++ produces equivalent source (whitespace + ordering may differ).

**Acceptance Scenarios**:
1. Given a TARGET block with output/lang/profile, when parsed, then `ast.target = {output, lang, profile}`.
2. Given a TOKENS block with `name:value | name:value`, when parsed, then `ast.tokens.get(name) === parsedValue` for every token.
3. Given all 10 top-level blocks in one source, when parsed, then `ast.blocks.length === 10` and each block has the correct kind.

### User Story 2 — Handle every real-world `.rpp` in the runcor-ai org (P1)

The parser MUST cleanly parse all `.rpp` files currently used across runcor siblings (substrate, data, integration, memory, autonomous-company-engine). This includes the substrate's undocumented `RUNTIME_INPUTS` block — extension blocks not in the v0.5 reference are accepted with a `'extension'` severity diagnostic, not rejected.

**Independent Test**: A regression test downloads every `.rpp` file from the runcor-ai org via `gh api` and runs `parse()` on each — all must produce a non-error AST.

**Acceptance Scenarios**:
1. Given `runcor-substrate/specs/evaluate-action.rpp`, when parsed, then no `'error'` diagnostics emitted (extension warnings OK).
2. Given each of the 5 files in `runcor-data/specs/`, when parsed, then each returns a populated AST.
3. Given a real-world file with the undocumented `RUNTIME_INPUTS` block, when parsed, then the block appears in `ast.extensionBlocks` with a diagnostic of severity `'extension'`.

### User Story 3 — Emit structured diagnostics on invalid input (P1)

When the parser encounters syntax errors, it emits `Diagnostic[]` instead of throwing. Each diagnostic has `{severity, message, span: {line, column, length}, code}`. The parser MUST recover and continue, returning a partial AST plus the full diagnostic list — not bail on the first error.

**Independent Test**: Synthetically broken sources (unclosed brace, missing colon in TOKENS, malformed conditional) produce diagnostics with correct line/column spans.

**Acceptance Scenarios**:
1. Given source missing closing `}`, when parsed, then a `Diagnostic` with `code: 'unclosed-block'` and the correct span is emitted.
2. Given a TOKENS block with `name=value` (wrong operator), when parsed, then a `Diagnostic` with `code: 'invalid-token-syntax'` is emitted, parser recovers, continues to next block.
3. Given source with 3 separate errors, when parsed, then `diagnostics.length === 3` (not 1 or fewer).

### User Story 4 — Round-trip every example in the language reference (P2)

Every R++ example block in `rpp-language-reference-v0.5.md` MUST parse cleanly. This is the regression suite — if the language reference contains it, the parser MUST handle it.

**Independent Test**: A test extracts every code-fence block tagged as R++ in the language reference and runs `parse()` on each.

**Acceptance Scenarios**:
1. Given each of the ~40 examples in the language reference, when parsed, then no `'error'` diagnostics emitted.

### User Story 5 — Pretty-print an AST back to R++ source (P2)

A `format(ast)` function takes a parsed AST and emits canonical R++ source. Useful for `runcor-skills` consumers that mutate an AST and need to write back.

**Independent Test**: For each language-reference example, `parse(format(parse(source).ast)).ast` produces the same AST (modulo formatting).

**Acceptance Scenarios**:
1. Given a parsed AST, when `format()`-ed, then the output is valid R++ that re-parses to an equivalent AST.

### User Story 6 — Validate semantic constraints (P2)

A `validate(ast)` function performs semantic checks on a parsed AST:
- TOKENS names referenced (e.g., `TOKENS.gapMd`) must exist
- MAP names referenced (`MAP.STATUS_LABEL`) must be defined
- Every COMPONENT in STRUCTURE must have a matching `COMPONENT Name {...}` definition
- BEHAVIOR event references must point to declared variables/components
- CHECKLIST items should be specific (not vague — heuristic warning)

**Independent Test**: Synthetic ASTs with broken references produce expected diagnostic codes.

### Edge Cases

- **Comments mid-line**: `name:value  // comment` — comment must be stripped before value parsing.
- **Blank lines between blocks**: ignored.
- **Indentation in STRUCTURE**: significant for parent-child relationships.
- **Markdown tables in DATA**: parser must accept `|` as both column separator AND co-apply operator depending on context (DATA = column, elsewhere = co-apply).
- **Nested braces**: `MAP { STATUS { active:"x" }}` must parse correctly with brace depth tracking.
- **String literals with escaped quotes**: `"a \"quoted\" word"` must lex correctly.
- **Multi-line BEHAVIOR rules**: a single rule may span multiple lines — must continue until the next rule or block-close.

## Requirements

### Functional Requirements

- **FR-001**: `parse(source: string) → ParseResult` is the primary public API.
- **FR-002**: `ParseResult = {ast: RppDocument, diagnostics: Diagnostic[]}`.
- **FR-003**: `RppDocument.blocks: Block[]` where Block is a discriminated union of all 10+ block kinds.
- **FR-004**: System MUST tokenize R++ into `Token[]` using a hand-written lexer (no regex-based shortcuts that miss edge cases).
- **FR-005**: System MUST emit a `Diagnostic` with structured span on every syntax error.
- **FR-006**: System MUST recover and continue parsing after each diagnostic — never bail.
- **FR-007**: System MUST handle the substrate's `RUNTIME_INPUTS` extension block (extension severity, not error).
- **FR-008**: System MUST honor `SECTION` and `VIEW` as aliases for `COMPONENT`.
- **FR-009**: System MUST parse all 4 documented profile syntaxes (ui, api, data, cli) under COMPONENT/STRUCTURE blocks.
- **FR-010**: `format(ast: RppDocument) → string` produces canonical R++ source from an AST.
- **FR-011**: `validate(ast: RppDocument) → Diagnostic[]` performs semantic validation.
- **FR-012**: System MUST have zero production dependencies (Constitution Principle V).
- **FR-013**: System MUST NOT throw exceptions except on catastrophic failure (corrupt input, OOM).
- **FR-014**: AST node types MUST be exported for consumer pattern-matching.

### Key Entities

- **Token**: `{kind: TokenKind, value: string, span: Span}`
- **Span**: `{start: {line, column, offset}, end: {line, column, offset}}`
- **Diagnostic**: `{severity: 'error'|'warning'|'extension'|'info', message: string, span: Span, code: string}`
- **RppDocument**: `{blocks: Block[], comments: Comment[], source: string}`
- **Block**: discriminated union — `TargetBlock | TokensBlock | FormatBlock | MapBlock | DataBlock | InitBlock | StructureBlock | ComponentBlock | BehaviorBlock | ChecklistBlock | ExtensionBlock`
- Each block type has its own typed body (e.g., `TokensBlock.tokens: Map<string, TokenValue>`)

## Success Criteria

- **SC-001**: All 10 top-level blocks parse correctly on hand-written test cases.
- **SC-002**: Every `.rpp` file in the runcor-ai org parses with no `error` diagnostics.
- **SC-003**: Every R++ example in the v0.5 language reference parses with no `error` diagnostics.
- **SC-004**: Round-trip property holds: `parse(format(parse(s).ast)).ast ≡ parse(s).ast` for all reference examples.
- **SC-005**: Median parse time < 50ms for typical R++ files (~3KB).
- **SC-006**: Bundle size ≤ 40KB minified, zero runtime dependencies.
- **SC-007**: Test coverage ≥ 80% on `src/`, 100% on `src/lexer.ts` core paths.

## Assumptions

- R++ language v0.5 is the canonical spec (downloaded into `.rpp-language-reference-v0.5.md` for offline reference).
- The runcor-ai org `.rpp` files are accessible via `gh api` for the real-source gate.
- Node.js >= 20.6.0, TypeScript 5.x strict.
- Vitest for testing.
- The parser produces an AST suitable for both reading (consumers inspect) and rewriting (consumers mutate then `format()`).

## Constitutional Alignment

- **Principle I (Standalone Sibling First)** → FR-012, SC-006
- **Principle II (Spec Compliance)** → US1, US4, FR-007, FR-008, FR-009, SC-003
- **Principle III (Real-Source Validation)** → US2, SC-002
- **Principle IV (Diagnostics Over Errors)** → US3, FR-005, FR-006, FR-013
- **Principle V (Zero Runtime Dependencies)** → FR-012, SC-006
