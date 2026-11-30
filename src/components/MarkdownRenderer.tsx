import * as React from 'react';

interface MarkdownRendererProps {
  content: string;
}

function renderInline(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*.*?\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-zinc-900">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-800 border border-zinc-200"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      return (
        <em key={idx} className="italic text-zinc-700">
          {token.slice(1, -1)}
        </em>
      );
    }
    return token;
  });
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  if (!content) return null;

  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: React.ReactNode[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`list-${keyPrefix}`} className="my-1.5 ml-4 list-disc space-y-1 text-xs text-zinc-700">
          {listItems}
        </ul>
      );
      listItems = [];
    }
  };

  lines.forEach((rawLine, i) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(String(i));
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/) || line.match(/^\d+\.\s+(.+)$/);
    if (bulletMatch) {
      listItems.push(
        <li key={`li-${i}`} className="leading-relaxed">
          {renderInline(bulletMatch[1])}
        </li>
      );
    } else {
      flushList(String(i));
      const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
      if (headingMatch) {
        blocks.push(
          <h4 key={`h-${i}`} className="mt-2 mb-1 text-xs font-semibold text-zinc-900">
            {renderInline(headingMatch[1])}
          </h4>
        );
      } else {
        blocks.push(
          <p key={`p-${i}`} className="my-1 text-xs leading-relaxed text-zinc-700">
            {renderInline(line)}
          </p>
        );
      }
    }
  });

  flushList('end');

  return <div className="space-y-1">{blocks}</div>;
};
