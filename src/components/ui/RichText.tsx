import { parseInline, parseRichBlocks } from "@/lib/rich-text";

type Props = {
  text: string;
  className?: string;
};

/** Una línea con su formato: negrita, cursiva, tachado y enlaces. */
function Inline({ text }: { text: string }) {
  return parseInline(text).map((segment, index) => {
    let node: React.ReactNode = segment.text;
    if (segment.href)
      node = (
        <a
          href={segment.href}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="font-medium break-all text-primary underline underline-offset-2"
        >
          {node}
        </a>
      );
    if (segment.strike) node = <s>{node}</s>;
    if (segment.italic) node = <em>{node}</em>;
    if (segment.bold) node = <strong className="font-semibold">{node}</strong>;
    return <span key={index}>{node}</span>;
  });
}

/**
 * Texto con el formato de WhatsApp (*negrita*, _cursiva_, ~tachado~, viñetas, lista numerada y cita), sus saltos de
 * línea y las direcciones web como enlaces. Nunca HTML: cada parte es un elemento de React.
 */
export function RichText({ text, className = "" }: Props) {
  return (
    <div className={`space-y-2 ${className}`}>
      {parseRichBlocks(text).map((block, index) => {
        switch (block.kind) {
          case "bullets":
            return (
              <ul key={index} className="list-disc space-y-1 pl-6 marker:text-muted">
                {block.items.map((item, i) => (
                  <li key={i}>
                    <Inline text={item} />
                  </li>
                ))}
              </ul>
            );
          case "numbers":
            return (
              <ol key={index} start={block.start} className="list-decimal space-y-1 pl-6 marker:text-muted">
                {block.items.map((item, i) => (
                  <li key={i}>
                    <Inline text={item} />
                  </li>
                ))}
              </ol>
            );
          case "quote":
            return (
              <blockquote key={index} className="border-l-4 border-primary/40 pl-3 whitespace-pre-line text-muted">
                {block.text.split("\n").map((line, i) => (
                  <span key={i}>
                    {i > 0 && "\n"}
                    <Inline text={line} />
                  </span>
                ))}
              </blockquote>
            );
          default:
            return (
              <p key={index} className="whitespace-pre-line">
                {block.text.split("\n").map((line, i) => (
                  <span key={i}>
                    {i > 0 && "\n"}
                    <Inline text={line} />
                  </span>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
}
