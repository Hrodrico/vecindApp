import { parseRichText } from "@/lib/rich-text";

type Props = {
  text: string;
  className?: string;
};

/** Texto con el formato de WhatsApp (*negrita*, _cursiva_, ~tachado~) y sus saltos de línea. */
export function RichText({ text, className = "" }: Props) {
  return (
    <p className={`whitespace-pre-line ${className}`}>
      {parseRichText(text).map((segment, index) => {
        let node: React.ReactNode = segment.text;
        if (segment.strike) node = <s>{node}</s>;
        if (segment.italic) node = <em>{node}</em>;
        if (segment.bold) node = <strong className="font-semibold">{node}</strong>;
        return <span key={index}>{node}</span>;
      })}
    </p>
  );
}
