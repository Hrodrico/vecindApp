"use client";

import { useLayoutEffect, useRef, type SelectHTMLAttributes } from "react";
import { ChevronDownIcon } from "./icons";
import styles from "./Select.module.css";

type Props = SelectHTMLAttributes<HTMLSelectElement> & {
  /** Clases del contenedor (por defecto, a todo el ancho de su columna). */
  wrapperClassName?: string;
};

/**
 * Lista desplegable de toda la app: el campo con una línea que separa el contenido del chevron, que gira al
 * abrirla, y la lista de opciones con el estilo del tema. Es un `<select>` de verdad (teclado, lector de
 * pantalla, autocompletar y envío del formulario sin JavaScript); donde el navegador no permite darle estilo
 * a la lista (Firefox), muestra la del sistema.
 */
export function Select({ className = "", wrapperClassName = "block w-full", children, onBlur, ...select }: Props) {
  const ref = useRef<HTMLSelectElement>(null);
  const marked = select.value ?? select.defaultValue;
  /**
   * ! React 19 reinicia el formulario al terminar su acción y el navegador vuelve a la opción marcada en el
   * ! HTML, que React no marca: la lista volvía a la primera ("Sin cargo") aunque lo guardado fuera otro.
   * ! Se marca la que trae la página en cada render: tras un reinicio, el select sigue esa marca aunque llegue
   * ! después, y mientras la persona elige, no la toca. Con `value`, lo elegido sobrevive a un error al guardar.
   */
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || marked === undefined) return;
    const values = (Array.isArray(marked) ? marked : [marked]).map(String);
    for (const option of element.options) option.defaultSelected = values.includes(option.value);
  });
  return (
    <span className={`${styles.wrap} relative ${wrapperClassName}`}>
      <select
        ref={ref}
        className={`${styles.select} ${className}`}
        {...select}
        onBlur={(event) => {
          /**
           * ! Con la lista propia, las opciones son hijas del select: abrirla o moverse entre ellas con las
           * ! flechas también dispara blur. Solo cuenta salir del campo, si no se validaría mientras se elige.
           */
          const next = event.relatedTarget;
          if (next instanceof Node && event.currentTarget.contains(next)) return;
          if (event.target !== event.currentTarget && !(next instanceof Node)) return;
          onBlur?.(event);
        }}
      >
        {children}
      </select>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-2 right-0 flex items-center gap-3 border-l border-border pr-3 pl-3 text-foreground"
      >
        <ChevronDownIcon className={`${styles.chevron} h-5 w-5`} />
      </span>
    </span>
  );
}
