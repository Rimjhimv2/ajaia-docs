export interface TipTapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TipTapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
  marks?: TipTapMark[];
  text?: string;
}

function renderInlineMarks(text: string, marks?: TipTapMark[]): string {
  if (!marks || marks.length === 0) return text;
  return marks.reduce((acc, mark) => {
    switch (mark.type) {
      case 'bold':
        return `**${acc}**`;
      case 'italic':
        return `*${acc}*`;
      case 'underline':
        return `<u>${acc}</u>`;
      case 'strike':
        return `~~${acc}~~`;
      case 'code':
        return `\`${acc}\``;
      case 'link': {
        const href = typeof mark.attrs?.href === 'string' ? mark.attrs.href : '';
        return href ? `[${acc}](${href})` : acc;
      }
      default:
        return acc;
    }
  }, text);
}

function renderInlineNodes(nodes?: TipTapNode[]): string {
  if (!nodes) return '';
  return nodes
    .map((node) => {
      if (node.type === 'text') {
        return renderInlineMarks(node.text ?? '', node.marks);
      }
      if (node.type === 'hardBreak') {
        return '  \n';
      }
      if (node.content) {
        return renderInlineNodes(node.content);
      }
      return '';
    })
    .join('');
}

function renderBlockNode(node: TipTapNode, indent = ''): string {
  switch (node.type) {
    case 'doc':
      return (node.content ?? []).map((child) => renderBlockNode(child)).filter(Boolean).join('\n\n');
    case 'heading': {
      const level = Math.min(Math.max(Number(node.attrs?.level ?? 1), 1), 6);
      const hashes = '#'.repeat(level);
      return `${hashes} ${renderInlineNodes(node.content)}`;
    }
    case 'paragraph': {
      const text = renderInlineNodes(node.content);
      return text || '';
    }
    case 'bulletList': {
      return (node.content ?? [])
        .map((item) => renderListItem(item, '- ', indent))
        .filter(Boolean)
        .join('\n');
    }
    case 'orderedList': {
      const start = Number(node.attrs?.start ?? 1);
      return (node.content ?? [])
        .map((item, idx) => renderListItem(item, `${start + idx}. `, indent))
        .filter(Boolean)
        .join('\n');
    }
    case 'blockquote': {
      const inner = (node.content ?? []).map((child) => renderBlockNode(child)).join('\n');
      return inner
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n');
    }
    case 'codeBlock': {
      const lang = typeof node.attrs?.language === 'string' ? node.attrs.language : '';
      const code = (node.content ?? []).map((c) => c.text ?? '').join('');
      return `\`\`\`${lang}\n${code}\n\`\`\``;
    }
    case 'horizontalRule':
      return '---';
    default:
      return renderInlineNodes(node.content);
  }
}

function renderListItem(item: TipTapNode, marker: string, indent: string): string {
  const children = item.content ?? [];
  const parts: string[] = [];
  children.forEach((child, index) => {
    if (child.type === 'bulletList' || child.type === 'orderedList') {
      parts.push(renderBlockNode(child, `${indent}  `));
    } else {
      const line = renderBlockNode(child, indent);
      if (index === 0) {
        parts.push(`${indent}${marker}${line}`);
      } else {
        parts.push(`${indent}  ${line}`);
      }
    }
  });
  return parts.join('\n');
}

export function tiptapJsonToMarkdown(title: string, contentJson: string | null, fallbackPlainText: string): string {
  let body = '';
  if (contentJson) {
    try {
      const parsed = JSON.parse(contentJson) as TipTapNode;
      body = renderBlockNode(parsed).trim();
    } catch {
      body = fallbackPlainText.trim();
    }
  } else {
    body = fallbackPlainText.trim();
  }

  return body ? `# ${title}\n\n${body}\n` : `# ${title}\n`;
}
