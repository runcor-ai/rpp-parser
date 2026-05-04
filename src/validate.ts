// Semantic validation pass — runs over a parsed AST and checks cross-block references.

import type {
  Block,
  ChecklistBlock,
  ComponentBlock,
  RppDocument,
  StructureBlock,
  StructureNode,
} from './ast.js';
import type { Diagnostic } from './diagnostic.js';
import { diagnostic } from './diagnostic.js';

/**
 * Validate cross-block constraints on an AST. Returns diagnostics array
 * (empty if everything is well-formed).
 */
export function validate(ast: RppDocument): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];

  const componentNames = new Set<string>();
  const seenComponentNames = new Map<string, ComponentBlock>();
  for (const block of ast.blocks) {
    if (block.kind === 'component') {
      if (seenComponentNames.has(block.name)) {
        diagnostics.push(
          diagnostic(
            'warning',
            'duplicate-component-name',
            `Duplicate ${block.keyword} name "${block.name}" — only the first will be referenced by STRUCTURE`,
            block.span,
          ),
        );
      } else {
        seenComponentNames.set(block.name, block);
      }
      componentNames.add(block.name);
    }
  }

  // Walk STRUCTURE blocks and check every referenced component exists
  for (const block of ast.blocks) {
    if (block.kind === 'structure') {
      checkStructureReferences(block, componentNames, diagnostics);
    }
    if (block.kind === 'checklist') {
      checkChecklistQuality(block, diagnostics);
    }
  }

  return diagnostics;
}

function checkStructureReferences(
  block: StructureBlock,
  defined: Set<string>,
  diagnostics: Diagnostic[],
): void {
  const visit = (node: StructureNode): void => {
    if (!defined.has(node.name)) {
      diagnostics.push(
        diagnostic(
          'error',
          'undefined-component',
          `STRUCTURE references "${node.name}" but no COMPONENT/SECTION/VIEW block defines it`,
          node.span,
          { name: node.name },
        ),
      );
    }
    for (const child of node.inlineChildren) {
      if (!defined.has(child)) {
        diagnostics.push(
          diagnostic(
            'error',
            'undefined-component',
            `STRUCTURE references "${child}" (inline) but no COMPONENT/SECTION/VIEW block defines it`,
            node.span,
            { name: child },
          ),
        );
      }
    }
    for (const child of node.children) visit(child);
  };
  for (const root of block.roots) visit(root);
}

const VAGUE_PHRASES = [
  /\bworks correctly\b/i,
  /\bhandles errors\b/i,
  /\bvalidation works\b/i,
  /\b(is|be) good\b/i,
  /\bproperly\b/i,
];

function checkChecklistQuality(
  block: ChecklistBlock,
  diagnostics: Diagnostic[],
): void {
  for (const item of block.items) {
    for (const re of VAGUE_PHRASES) {
      if (re.test(item.text)) {
        diagnostics.push(
          diagnostic(
            'warning',
            'invalid-checklist-item',
            `CHECKLIST item is vague — should be specific and falsifiable: "${item.text}"`,
            item.span,
          ),
        );
        break;
      }
    }
  }
}

/** Convenience: collect all blocks of a given kind. */
export function blocksOfKind<K extends Block['kind']>(
  ast: RppDocument,
  kind: K,
): Extract<Block, { kind: K }>[] {
  return ast.blocks.filter((b): b is Extract<Block, { kind: K }> => b.kind === kind);
}
