"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { exactOption, searchOptions } from "@/lib/search";
import { ClearButton } from "./ClearableInput";
import { controlClass, describedBy, FieldText, labelClass } from "./FormField";

type Option = { value: string; label: string };

type Props = {
  id: string;
  /** Nombre del input oculto con el valor elegido. */
  name: string;
  label: string;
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
  /** Texto cuando nada coincide, ej: "Ninguna vivienda con ese número". */
  emptyMessage: string;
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
  className,
}: Props) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  // * null: no se está escribiendo y el campo muestra la opción elegida.
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const selected = options.find((option) => option.value === value);
  const text = query ?? selected?.label ?? "";
  const matches = query ? searchOptions(options, query) : options;
  // * Abierta y sin coincidencias se muestra `emptyMessage` en vez de la lista.
  const activeOption = open ? matches[active] : undefined;
  const optionId = (index: number) => `${listId}-${index}`;

  useEffect(() => {
    if (!open) return;
    // * `?.()`: jsdom (tests) no implementa scrollIntoView.
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [open, active]);

  function choose(option: Option) {
    onValueChange(option.value);
    setQuery(null);
    setOpen(false);
  }

  function leave() {
    setOpen(false);
    if (query === null) return onBlur?.(value);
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
      setActive((current) => (current + step + matches.length) % Math.max(matches.length, 1));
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
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onClick={() => setOpen(true)}
          onKeyDown={onKeyDown}
          onBlur={leave}
          className={`${controlClass(error)} pr-12`}
        />
        <input type="hidden" name={name} value={value} />
        {text && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-1">
            <ClearButton
              label={clearLabel}
              onClear={() => {
                onValueChange("");
                setQuery("");
                setActive(0);
                setOpen(true);
                inputRef.current?.focus();
              }}
            />
          </div>
        )}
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
        {open && !matches.length && (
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
