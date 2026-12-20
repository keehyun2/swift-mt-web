import { type ReactNode } from 'react';

/** Applied to a whole line when it matches the active MT tag / MX element. */
export const ACTIVE_LINE_CLASS =
  'box-decoration-clone rounded-sm bg-indigo-500/25 ring-1 ring-indigo-400/50';

// ---------------------------------------------------------------------------
// FIN (SWIFT MT) highlighting
// ---------------------------------------------------------------------------

export interface ParsedMtTag {
  /** "Block1".."Block5" or a sub-tag ref like "Block3:121"; null for field tags. */
  block: string | null;
  /** Field tag, e.g. "20", "61". */
  tag: string;
  /** 1-based occurrence for repeated tags ("61[2]" -> 2); 0 = first occurrence. */
  occurrence: number;
}

/** Parse a mapping's `mt_tag` ("20", "61[1]", "Block1", "Block3:121") into a target. */
export function parseMtTag(activeMtTag?: string | null): ParsedMtTag | null {
  if (!activeMtTag) return null;
  const trimmed = activeMtTag.trim();
  if (!trimmed) return null;
  const repeated = trimmed.match(/^([A-Za-z0-9]+)\[(\d+)\]$/);
  if (repeated) {
    return { block: null, tag: repeated[1], occurrence: Number(repeated[2]) };
  }
  if (/^Block/i.test(trimmed)) {
    return { block: trimmed, tag: '', occurrence: 0 };
  }
  return { block: null, tag: trimmed, occurrence: 0 };
}

const FIN_BLOCK_COLORS: Record<string, string> = {
  '1': 'text-sky-300',
  '2': 'text-violet-300',
  '3': 'text-pink-300',
  '5': 'text-slate-400',
};

/**
 * Per-line FIN tokens: block open/close + content ({1:..}{2:..}{3:{..}}{4:}),
 * the block-4 terminator (-}), generic nested {...} tags, and :TAG: markers.
 */
const FIN_LINE_RE =
  /(\{[1235]:)([^{}]*(?:\{[^{}]*\}[^{}]*)*?)(\})|(\{4:)|(-\})|(\{[^{}]*\})|(:\d{1,2}[A-Z]?:)/g;

const FIN_FIELD_TAG_RE = /^:(\d{1,2}[A-Z]?):/;

function finBlockTokenOf(line: string): string | undefined {
  if (line.includes('{1:')) return 'Block1';
  if (line.includes('{2:')) return 'Block2';
  if (line.includes('{3:')) return 'Block3';
  if (line.includes('{4:')) return 'Block4';
  if (line.includes('{5:')) return 'Block5';
  return undefined;
}

function finLineMatchesBlock(line: string, block: string): boolean {
  if (block === 'Block1') return line.includes('{1:');
  if (block === 'Block2') return line.includes('{2:');
  if (block === 'Block3') return line.includes('{3:');
  if (block === 'Block4') return line.includes('{4:');
  if (block === 'Block5') return line.includes('{5:');
  // Sub-tag refs, e.g. "Block3:121" -> a {121:...} token anywhere on the line
  const sub = block.match(/^Block[34]:(.+)$/);
  if (sub) return line.includes(`{${sub[1]}:`);
  return false;
}

function tokenizeFinLine(line: string, inBlock4: boolean): ReactNode[] {
  const nodes: ReactNode[] = [];
  let key = 0;
  const push = (text: string, cls: string) => {
    if (text) nodes.push(<span key={key++} className={cls}>{text}</span>);
  };
  const valueClass = inBlock4 ? 'text-emerald-300' : 'text-slate-300';
  let last = 0;
  FIN_LINE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = FIN_LINE_RE.exec(line)) !== null) {
    if (m.index > last) push(line.slice(last, m.index), valueClass);
    if (m[1] !== undefined) {
      push(m[1], 'text-slate-500');
      push(m[2], FIN_BLOCK_COLORS[m[1][1]] ?? 'text-slate-300');
      push(m[3], 'text-slate-500');
    } else if (m[4] !== undefined) {
      push(m[4], 'text-slate-500');
    } else if (m[5] !== undefined) {
      push(m[5], 'text-slate-500');
    } else if (m[6] !== undefined) {
      push(m[6], 'text-pink-200');
    } else if (m[7] !== undefined) {
      push(m[7], inBlock4 ? 'font-bold text-amber-300' : 'text-emerald-300');
    }
    last = FIN_LINE_RE.lastIndex;
  }
  if (last < line.length) push(line.slice(last), valueClass);
  return nodes;
}

/**
 * Colorize a SWIFT FIN message and optionally highlight the line(s) belonging
 * to `activeMtTag` ("20", "32A", "61[2]", "Block1", "Block3:121", ...).
 * Field lines carry `data-fin-tag` so callers can scroll to a tag.
 */
export function highlightFin(fin: string, activeMtTag?: string | null): ReactNode[] {
  const target = parseMtTag(activeMtTag);
  const occurrences = new Map<string, number>();
  let inBlock4 = false;
  const lines = fin.split('\n');
  const out: ReactNode[] = [];

  lines.forEach((rawLine, lineIdx) => {
    const line = rawLine.replace(/\r$/, '');
    let dataTag: string | undefined;
    let active = false;

    const tagMatch = line.match(FIN_FIELD_TAG_RE);
    if (tagMatch) {
      const tag = tagMatch[1];
      const occ = (occurrences.get(tag) ?? 0) + 1;
      occurrences.set(tag, occ);
      dataTag = tag;
      active = !!target && !target.block && target.tag === tag
        && (target.occurrence === 0 || target.occurrence === occ);
    } else {
      dataTag = finBlockTokenOf(line);
      active = !!target?.block && finLineMatchesBlock(line, target.block);
    }

    const tokens = tokenizeFinLine(line, inBlock4);
    if (line.includes('{4:')) inBlock4 = true;
    if (inBlock4 && line.includes('-}')) inBlock4 = false;

    out.push(
      <span
        key={`fin-${lineIdx}`}
        data-fin-tag={dataTag}
        className={active ? ACTIVE_LINE_CLASS : undefined}
      >
        {tokens.length > 0 ? tokens : line}
        {lineIdx < lines.length - 1 ? '\n' : ''}
      </span>,
    );
  });

  return out;
}

/** Smoothly scroll `container` so a descendant line span sits at its vertical center. */
function scrollChildToCenter(container: HTMLElement, child: HTMLElement) {
  const top = child.offsetTop - container.clientHeight / 2 + child.clientHeight / 2;
  container.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}

/** Scroll a FIN pane so the line(s) of `activeMtTag` are visible. */
export function scrollFinToTag(container: HTMLElement | null, activeMtTag?: string | null) {
  const target = parseMtTag(activeMtTag);
  if (!container || !target) return;
  if (target.block) {
    // "Block3:121" lives on the same line as the rest of block 3
    const attr = target.block.match(/^Block[34]:/) ? target.block.slice(0, 6) : target.block;
    const el = container.querySelector<HTMLElement>(`[data-fin-tag="${CSS.escape(attr)}"]`);
    if (el) scrollChildToCenter(container, el);
    return;
  }
  const nodes = container.querySelectorAll<HTMLElement>(
    `[data-fin-tag="${CSS.escape(target.tag)}"]`,
  );
  const el = nodes[target.occurrence > 0 ? target.occurrence - 1 : 0] ?? nodes[0];
  if (el) scrollChildToCenter(container, el);
}

// ---------------------------------------------------------------------------
// ISO 20022 XML highlighting
// ---------------------------------------------------------------------------

const XML_LINE_RE =
  /(<\?[\s\S]*?\?>)|(<!--[\s\S]*?-->)|(<\/?)([A-Za-z_][\w.:-]*)((?:\s+[A-Za-z_][\w.:-]*\s*=\s*"[^"]*")*\s*\/?>)/g;

const XML_ATTR_RE = /([A-Za-z_][\w.:-]*)(\s*=\s*)("[^"]*")|(\s+)|(\/?>)/g;

function tokenizeXmlAttrs(attrs: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let key = 0;
  const push = (text: string, cls: string) => {
    if (text) nodes.push(<span key={key++} className={cls}>{text}</span>);
  };
  let last = 0;
  XML_ATTR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = XML_ATTR_RE.exec(attrs)) !== null) {
    if (m.index > last) push(attrs.slice(last, m.index), '');
    if (m[1] !== undefined) {
      push(m[1], 'text-violet-300');
      push(m[2], 'text-slate-500');
      push(m[3], 'text-amber-300');
    } else if (m[4] !== undefined) {
      push(m[4], '');
    } else if (m[5] !== undefined) {
      push(m[5], 'text-slate-500');
    }
    last = XML_ATTR_RE.lastIndex;
  }
  if (last < attrs.length) push(attrs.slice(last), '');
  return nodes;
}

function tokenizeXmlLine(line: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let key = 0;
  const push = (text: string, cls: string) => {
    if (text) nodes.push(<span key={key++} className={cls}>{text}</span>);
  };
  let last = 0;
  XML_LINE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = XML_LINE_RE.exec(line)) !== null) {
    if (m.index > last) push(line.slice(last, m.index), 'text-emerald-300');
    if (m[1] !== undefined) {
      push(m[0], 'italic text-slate-400');
    } else if (m[2] !== undefined) {
      push(m[0], 'italic text-slate-500');
    } else if (m[3] !== undefined) {
      push(m[3], 'text-slate-500');
      push(m[4], 'text-sky-300');
      nodes.push(...tokenizeXmlAttrs(m[5]));
    }
    last = XML_LINE_RE.lastIndex;
  }
  if (last < line.length) push(line.slice(last), 'text-emerald-300');
  return nodes;
}

const XML_OPEN_TAG_RE = /<([A-Za-z_][\w.:-]*)(?=[\s/>])/g;

function xmlLineElements(line: string): string[] {
  const names: string[] = [];
  XML_OPEN_TAG_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = XML_OPEN_TAG_RE.exec(line)) !== null) {
    names.push(m[1]);
  }
  return names;
}

function xmlLineText(line: string): string {
  return line.replace(/<[^>]*>/g, '').trim();
}

/**
 * Colorize ISO 20022 XML (declaration, tags, attributes, text values) and
 * optionally highlight the line of `activeMxElement` — preferring the line
 * whose text value contains `activeMxValue` when the element repeats.
 * Lines with an opening tag carry `data-mx-element` for scroll targeting.
 */
export function highlightXml(
  xml: string,
  activeMxElement?: string | null,
  activeMxValue?: string | null,
): ReactNode[] {
  const el = activeMxElement?.trim() || null;
  const value = activeMxValue?.trim() || null;
  const lines = xml.split('\n');

  let activeLineIdx = -1;
  let firstMatchingLineIdx = -1;
  if (el) {
    lines.forEach((rawLine, idx) => {
      const line = rawLine.replace(/\r$/, '');
      if (activeLineIdx >= 0) return;
      if (xmlLineElements(line).includes(el)) {
        if (firstMatchingLineIdx < 0) firstMatchingLineIdx = idx;
        if (!value || xmlLineText(line).includes(value)) {
          activeLineIdx = idx;
        }
      }
    });
    if (activeLineIdx < 0) activeLineIdx = firstMatchingLineIdx;
  }

  return lines.map((rawLine, idx) => {
    const line = rawLine.replace(/\r$/, '');
    const names = xmlLineElements(line);
    const active = idx === activeLineIdx;
    return (
      <span
        key={`xml-${idx}`}
        data-mx-element={names[0]}
        className={active ? ACTIVE_LINE_CLASS : undefined}
      >
        {line ? tokenizeXmlLine(line) : line}
        {idx < lines.length - 1 ? '\n' : ''}
      </span>
    );
  });
}

/** Scroll an MX XML pane to the first line of `element` (matching `value` if given). */
export function scrollXmlToElement(
  container: HTMLElement | null,
  element?: string | null,
  value?: string | null,
) {
  const el = element?.trim();
  if (!container || !el) return;
  const nodes = Array.from(
    container.querySelectorAll<HTMLElement>(`[data-mx-element="${CSS.escape(el)}"]`),
  );
  let target = nodes[0];
  const trimmedValue = value?.trim();
  if (trimmedValue) {
    const match = nodes.find((n) => (n.textContent ?? '').includes(trimmedValue));
    if (match) target = match;
  }
  if (target) scrollChildToCenter(container, target);
}
