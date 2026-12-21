"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { exactOption, searchOptions } from "@/lib/search";
import { ClearButton } from "./ClearableInput";
import { ChevronDownIcon } from "./icons";
import { controlClass, describedBy, FieldText, labelClass } from "./FormField";

type Option = { value: string; label: string };

type Props = {
  id: string;
  /** Nombre del input oculto con el valor elegido. */
  name: string;
  label: ReactNode;
  options: Option[];
  /** Valor elegido ("" si ninguno). */
  value: string;
  onValueChange: (value: string) => void;
  /** Al salir del campo, con el valor que quedó (ya elegido si lo escrito no dejaba dudas). */
  onBlur?: (value: string) => void;
  error?: string;
  hint?: string;
  placeholder?: string;
  /** Nombre accesible de la X, ej: "Borrar la vivienda". */
  clearLabel: string;
  /** Texto cuando nada coincide, ej: "Ninguna vivienda con ese número". Con `freeText`, no se usa. */
  emptyMessage?: string;
  /**
   * Texto libre: la lista sugiere y lo escrito es el valor aunque no esté en ella (ej: el motivo del
   * certificado). El valor es el texto, no el `value` de la opción. Muestra un chevron que abre la lista.
   */
  freeText?: boolean;
  maxLength?: number;
  className?: string;
};

/**
 * Lista con buscador (combobox): se escribe parte del nombre o el número (ej: "14" para la Casa 14) y se
 * elige con el dedo, el mouse o el teclado (flechas, Enter, Esc). Al salir, si lo escrito corresponde a
 * una sola opción, la elige sola. Los números exactos van primero (`searchOptions`).
 */
export function ComboboxField({
  id,
  name,
  label,
  options,
  value,
  onValueChange,
  onBlur,
  error,
  hint,
  placeholder,
  clearLabel,
  emptyMessage,
  freeText = false,
  maxLength,
  className,
}: Props) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  // * null: no se está escribiendo y el campo muestra la opción elegida.
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  // * Con texto libre ninguna parte marcada: Enter no cambia lo escrito por una opción.
  const [active, setActive] = useState(freeText ? -1 : 0);
  const selected = options.find((option) => option.value === value);
  const text = freeText ? value : (query ?? selected?.label ?? "");
  // * Con texto libre, si lo escrito ya es una opción, la lista abre completa para cambiarla.
  const search = freeText ? (options.some((option) => option.label === value) ? "" : value) : query;
  const matches = search ? searchOptions(options, search) : options;
  // * Abierta y sin coincidencias se muestra `emptyMessage` en vez de la lista.
  const activeOption = open ? matches[active] : undefined;
  const optionId = (index: number) => `${listId}-${index}`;

  useEffect(() => {
    if (!open) return;
    // * `?.()`: jsdom (tests) no implementa scrollIntoView.
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [open, active]);

  function choose(option: Option) {
    onValueChange(freeText ? option.label : option.value);
    setQuery(null);
    setOpen(false);
  }

  function leave() {
    setOpen(false);
    if (freeText || query === null) return onBlur?.(value);
    const found = query.trim() ? exactOption(options, query) : undefined;
    const next = found?.value ?? "";
    if (next !== value) onValueChange(next);
    // * Sin una opción clara, lo escrito queda a la vista junto al error.
    if (found || !query.trim()) setQuery(null);
    onBlur?.(next);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) return setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) =>
        current < 0
          ? step > 0
            ? 0
            : matches.length - 1
          : (current + step + matches.length) % Math.max(matches.length, 1),
      );
    } else if (event.key === "Enter" && activeOption) {
      // * Enter elige la opción, no envía el formulario.
      event.preventDefault();
      choose(activeOption);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    }
  }

  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={activeOption ? optionId(active) : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error, hint)}
          data-focus-for={name}
          placeholder={placeholder}
          value={text}
          onChange={(e) => {
            // * Con texto libre no se marca la primera: Enter no debe cambiar lo escrito por una opción.
            if (freeText) onValueChange(e.target.value);
            else setQuery(e.target.value);
            setActive(freeText ? -1 : 0);
            setOpen(true);
          }}
          onClick={() => setOpen(true)}
          onKeyDown={onKeyDown}
          onBlur={leave}
          maxLength={maxLength}
          className={`${controlClass(error)} ${freeText ? "pr-24" : "pr-12"}`}
        />
        <input type="hidden" name={name} value={value} />
        <div className="absolute inset-y-0 right-0 flex items-center pr-1">
          {text && (
            <ClearButton
              label={clearLabel}
              onClear={() => {
                onValueChange("");
                setQuery(freeText ? null : "");
                setActive(freeText ? -1 : 0);
                setOpen(true);
                inputRef.current?.focus();
              }}
            />
          )}
          {freeText && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Ver opciones"
              // * mousedown sin foco: el campo conserva el foco y la lista no se cierra antes del clic.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setOpen((current) => !current);
                inputRef.current?.focus();
              }}
              className="flex h-11 w-11 items-center justify-center border-l border-border text-muted"
            >
              <ChevronDownIcon className={`h-5 w-5 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
          )}
        </div>
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="Opciones"
          hidden={!open || !matches.length}
          className="absolute top-full right-0 left-0 z-30 mt-1 max-h-64 overflow-y-auto rounded-xl border border-border bg-background py-1 shadow-lg"
        >
          {matches.map((option, index) => (
            <li
              key={option.value}
              id={optionId(index)}
              data-index={index}
              role="option"
              aria-selected={option.value === value}
              // * mousedown sin foco: el campo no pierde el foco (ni se cierra la lista) antes del clic.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(option)}
              className={`flex min-h-11 cursor-pointer items-center px-3 ${index === active ? "bg-surface" : ""} ${option.value === value ? "font-semibold text-primary" : ""}`}
            >
              {option.label}
            </li>
          ))}
        </ul>
        {open && !matches.length && !freeText && emptyMessage && (
          <p
            role="status"
            className="absolute top-full right-0 left-0 z-30 mt-1 rounded-xl border border-border bg-background px-3 py-3 text-sm text-muted shadow-lg"
          >
            {emptyMessage}
          </p>
        )}
      </div>
      <FieldText id={id} error={error} hint={hint} />
    </div>
  );
}
