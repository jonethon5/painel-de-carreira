import { Fragment } from 'react';
import { languageFor, tokenizeLines } from '../../domain/highlight';
import { parseMarkdown, type Inline } from '../../domain/markdown';

function InlineText({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((part, i) =>
        part.kind === 'code' ? (
          <code key={i}>{part.text}</code>
        ) : part.kind === 'bold' ? (
          <strong key={i}>{part.text}</strong>
        ) : (
          <Fragment key={i}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}

function Lines({ lines }: { lines: Inline[][] }) {
  return lines.map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      <InlineText parts={line} />
    </Fragment>
  ));
}

/** Mostra um texto em markdown simples (enunciados colados do Claude). */
export function MarkdownView({ source, trackName }: { source: string; trackName?: string }) {
  const blocks = parseMarkdown(source);
  return (
    <div className="md">
      {blocks.map((block, i) => {
        switch (block.kind) {
          case 'heading': {
            const Tag = block.level === 1 ? 'h3' : block.level === 2 ? 'h4' : 'h5';
            return (
              <Tag key={i}>
                <InlineText parts={block.inline} />
              </Tag>
            );
          }
          case 'paragraph':
            return (
              <p key={i}>
                <Lines lines={block.lines} />
              </p>
            );
          case 'quote':
            return (
              <blockquote key={i}>
                <Lines lines={block.lines} />
              </blockquote>
            );
          case 'list': {
            const List = block.ordered ? 'ol' : 'ul';
            return (
              <List key={i}>
                {block.items.map((item, j) => (
                  <li key={j}>
                    <InlineText parts={item} />
                  </li>
                ))}
              </List>
            );
          }
          case 'code': {
            // A linguagem do bloco (```sql, ```python) vale mais que a da trilha.
            const language =
              block.language === 'py' ? 'python' : languageFor(block.language || trackName);
            return (
              <pre key={i} className="md-code">
                {tokenizeLines(block.code, language).map((tokens, j) => (
                  <div key={j}>
                    {tokens.map((token, k) =>
                      token.kind === 'plain' ? (
                        token.text
                      ) : (
                        <span key={k} className={`tk-${token.kind}`}>
                          {token.text}
                        </span>
                      ),
                    )}
                    {'\u200b'}
                  </div>
                ))}
              </pre>
            );
          }
        }
      })}
    </div>
  );
}
