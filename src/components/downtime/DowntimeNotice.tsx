import Link from "next/link";
import { Alert } from "@/components/ui/Alert";
import { RichText } from "@/components/ui/RichText";
import { CloseIcon } from "@/components/ui/icons";

type Props = {
  title: string;
  /** Cuándo: "El sábado 19 de diciembre de 22:00 a 23:00, el servicio no estará disponible.". */
  text: string;
  /** El motivo, con su formato (viñetas, negrita). */
  reason?: string;
  /** Para el super administrador: a dónde ir a apagarla o cambiarla. */
  link?: { href: string; label: string };
  /** Ocultarlo hasta mañana; sin ella (el día de la mantención) no se puede cerrar. */
  dismissAction?: (formData: FormData) => Promise<void>;
};

/**
 * Aviso fijo del modo mantención a la comunidad, para todos los perfiles: la mantención programada o,
 * al super administrador, que está encendida. Con el amarillo de las advertencias.
 */
export function DowntimeNotice({ title, text, reason, link, dismissAction }: Props) {
  return (
    <Alert severity="warning" role="status" className="relative pr-12">
      <p className="font-semibold">{title}</p>
      <p className="mt-0.5">{text}</p>
      {reason && <RichText text={reason} className="mt-1" />}
      {link && (
        <Link href={link.href} className="mt-1 inline-flex min-h-11 items-center font-semibold underline">
          {link.label}
        </Link>
      )}
      {dismissAction && (
        <form action={dismissAction} className="absolute top-1 right-1">
          <button
            type="submit"
            aria-label="Ocultar el aviso de mantención hasta mañana"
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted transition hover:bg-background hover:text-foreground"
          >
            <CloseIcon aria-hidden="true" className="h-5 w-5" />
          </button>
        </form>
      )}
    </Alert>
  );
}
