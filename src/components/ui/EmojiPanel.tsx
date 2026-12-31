"use client";

import { EmojiPicker } from "frimousse";

type Props = {
  onSelect: (emoji: string) => void;
};

/**
 * * Selector de emojis del texto con formato, con buscador en español ("agua", "fiesta", "perro"). Usa `frimousse`
 * * (sin estilos propios, así sigue el tema) con los datos de Emojibase que `scripts/copy-emoji-data.mjs` deja en
 * * /emoji: se sirven desde la propia app (la CSP no permite una CDN) y el navegador los guarda tras la primera vez.
 * ! Es el único archivo que importa la librería: cambiarla toca solo este.
 */
export function EmojiPanel({ onSelect }: Props) {
  return (
    <EmojiPicker.Root
      locale="es"
      emojibaseUrl="/emoji"
      columns={8}
      onEmojiSelect={(emoji) => onSelect(emoji.emoji)}
      className="flex h-80 w-[19rem] max-w-full flex-col"
    >
      <EmojiPicker.Search
        aria-label="Buscar emoji"
        placeholder="Buscar emoji"
        className="mb-2 h-11 w-full rounded-xl border border-control bg-surface px-3 text-base sm:h-10"
      />
      <EmojiPicker.Viewport className="relative flex-1 overflow-y-auto outline-none">
        <EmojiPicker.Loading className="absolute inset-0 flex items-center justify-center text-sm text-muted">
          Cargando emojis…
        </EmojiPicker.Loading>
        <EmojiPicker.Empty className="absolute inset-0 flex items-center justify-center text-sm text-muted">
          No hay emojis con esa palabra.
        </EmojiPicker.Empty>
        <EmojiPicker.List
          className="pb-1 select-none"
          components={{
            CategoryHeader: ({ category, ...props }) => (
              <div {...props} className="bg-background px-1 pt-2 pb-1 text-xs font-semibold text-muted">
                {category.label}
              </div>
            ),
            Row: ({ children, ...props }) => (
              <div {...props} className="flex">
                {children}
              </div>
            ),
            Emoji: ({ emoji, ...props }) => (
              <button
                {...props}
                className="flex size-9 items-center justify-center rounded-lg text-2xl data-active:bg-primary/12"
              >
                {emoji.emoji}
              </button>
            ),
          }}
        />
      </EmojiPicker.Viewport>
    </EmojiPicker.Root>
  );
}
