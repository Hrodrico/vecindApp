import Image from "next/image";

type Props = {
  name: string;
  src?: string;
  /** Lado del círculo, con clases del tema (ej: "h-16 w-16"). */
  className?: string;
};

/** Foto redonda de un conserje; sin foto, la inicial de su nombre. El nombre va siempre al lado: no se repite al lector. */
export function ConciergePhoto({ name, src, className = "h-16 w-16" }: Props) {
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-background ${className}`}
    >
      {src ? (
        <Image src={src} alt="" fill sizes="96px" unoptimized className="object-cover" />
      ) : (
        <span aria-hidden className="text-2xl font-bold text-primary">
          {name.charAt(0)}
        </span>
      )}
    </span>
  );
}
