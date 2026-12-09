import { Suspense } from "react";
import { getBoothTerm } from "@/lib/data";
import { boothText } from "@/lib/booth-terms";

/**
 * * Un texto fijo de una página con el nombre que usa el condominio para el personal de la caseta (conserje o
 * * guardia). El nombre se lee por petición: mientras llega, el texto tal como está escrito.
 */
export function BoothText({ children }: { children: string }) {
  return (
    <Suspense fallback={children}>
      <BoothTextValue text={children} />
    </Suspense>
  );
}

async function BoothTextValue({ text }: { text: string }) {
  return boothText(text, await getBoothTerm());
}
