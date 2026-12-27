import { Fragment } from 'react';

interface FormattedTextProps {
  text: string;
  className?: string;
}

/** Safely renders inline **bold** and `code` segments without raw HTML injection. */
export function FormattedText({ text, className }: FormattedTextProps) {
  const lines = text.split('\n');
  return (
    <span className={className}>
      {lines.map((line, lineIdx) => (
        <Fragment key={lineIdx}>
          {lineIdx > 0 && <br />}
          {renderInlineTokens(line)}
        </Fragment>
      ))}
    </span>
  );
}

function renderInlineTokens(line: string) {
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#172B4D]">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={idx}
          dir="ltr"
          className="font-code inline-block rounded bg-[#EAF3FF] px-1.5 py-0.5 text-[0.88em] text-[#172B4D] align-middle"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={idx}>{token}</Fragment>;
  });
}
