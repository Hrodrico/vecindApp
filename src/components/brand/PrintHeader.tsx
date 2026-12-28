import { BrandMark } from "./BrandMark";

type Props = {
  name: string;
  /** Símbolo del condominio (`config.branding.mark`); sin él, va solo el nombre. */
  mark?: string;
};

/**
 * * El encabezado de una hoja impresa, igual al de los PDF: el símbolo, el nombre y una línea. Sin fondos, para gastar
 * * poca tinta.
 * ! El símbolo es un fondo recortado (`BrandMark`): sin `print-color-adjust` el navegador no lo imprime.
 */
export function PrintHeader({ name, mark }: Props) {
  return (
    <div className="flex items-end gap-3">
      {mark && <BrandMark src={mark} className="h-12 w-12 bg-primary [print-color-adjust:exact]" />}
      <p className="flex-1 border-b border-primary pb-1.5 text-sm font-semibold text-primary">{name}</p>
    </div>
  );
}
