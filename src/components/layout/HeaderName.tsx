"use client";

import { useLayoutEffect, useRef, useState } from "react";

type Props = {
  /** De la más larga a la más corta, ej: ["Santa Herminia IV", "SH IV"]. Se muestra la primera que cabe; si ninguna, solo el símbolo. */
  names: string[];
};

/**
 * Nombre de la comunidad en el header: el más largo que cabe junto a las acciones, medido con el espacio real
 * (cambia con el ancho de la pantalla y con lo que muestre la derecha: campana, turno, cuenta). Así nunca queda
 * cortado con "…". El nombre accesible es siempre el completo.
 * * Antes de medir (sin JavaScript), el completo en pantallas anchas y el más corto en el celular.
 */
export function HeaderName({ names }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const measures = useRef<(HTMLSpanElement | null)[]>([]);
  const [shown, setShown] = useState<number | null>(null);
  const full = names[0];
  const last = names.length - 1;

  useLayoutEffect(() => {
    const text = ref.current;
    const box = text?.closest<HTMLElement>("[data-brand]");
    const link = text?.closest("a");
    if (!text || !box || !link) return;
    const check = () => {
      // * Lo que queda libre para el texto: el espacio del bloque menos el símbolo y los márgenes del enlace.
      const available = box.clientWidth - (link.offsetWidth - text.offsetWidth);
      const fit = measures.current.findIndex((measure) => measure && measure.offsetWidth <= available);
      // * Si ni el más corto cabe, queda solo el símbolo (-1: ningún nombre).
      setShown(fit);
    };
    const observer = new ResizeObserver(check);
    observer.observe(box);
    check();
    return () => observer.disconnect();
  }, [last]);

  return (
    <span ref={ref} className="relative min-w-0">
      <span className="sr-only">{full}</span>
      {names.map((name, index) => (
        <span
          key={name}
          aria-hidden
          data-name={index === shown ? "shown" : undefined}
          className={`truncate ${
            shown === null
              ? index === 0
                ? "hidden sm:block"
                : index === last
                  ? "block sm:hidden"
                  : "hidden"
              : index === shown
                ? "block"
                : "hidden"
          }`}
        >
          {name}
        </span>
      ))}
      {/* * Copias invisibles para medir cuánto ocupa cada nombre sin mostrarlo. */}
      {names.map((name, index) => (
        <span
          key={`measure-${name}`}
          aria-hidden
          ref={(el) => {
            measures.current[index] = el;
          }}
          className="invisible absolute top-0 left-0 whitespace-nowrap"
        >
          {name}
        </span>
      ))}
    </span>
  );
}
