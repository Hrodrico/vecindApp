"use client";

import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { buttonClass } from "./button-styles";
import { notify } from "./notify";

type Props = {
  /** Prepara la imagen a compartir; se llama una vez. */
  getFile: () => Promise<File>;
  /** Mensaje que la acompaña. */
  text: string;
  label: string;
  icon: ReactNode;
  variant?: "primary" | "secondary";
  /**
   * Solo en pantallas táctiles: el menú Compartir de un computador no ofrece WhatsApp y, en macOS, su "Copiar" pega
   * la imagen dos veces. Ahí va el `fallback`.
   */
  touchOnly?: boolean;
  /** Lo que se muestra donde no se pueden compartir archivos (casi todo computador). Sin él, nada. */
  fallback?: ReactNode;
};

const noChange = () => () => {};

/** El equipo puede compartir archivos (casi todo celular; no todo computador). */
function canShareFiles(): boolean {
  if (typeof navigator.canShare !== "function") return false;
  return navigator.canShare({ files: [new File([""], "foto.jpg", { type: "image/jpeg" })] });
}

const canShareByTouch = () => canShareFiles() && window.matchMedia("(pointer: coarse)").matches;

/**
 * Comparte una imagen con un mensaje por el menú Compartir del celular: un enlace a un chat de WhatsApp solo lleva
 * texto, así que el contacto lo elige quien la envía.
 */
export function ShareFileButton({
  getFile,
  text,
  label,
  icon,
  variant = "secondary",
  touchOnly = false,
  fallback = null,
}: Props) {
  const available = useSyncExternalStore(noChange, touchOnly ? canShareByTouch : canShareFiles, () => false);
  const file = useRef<Promise<File> | null>(null);
  const [working, setWorking] = useState(false);
  if (!available) return fallback;

  // * Se prepara al acercar el dedo o el mouse: Safari solo abre Compartir justo después del toque.
  function prepare() {
    file.current ??= getFile().catch((error: unknown) => {
      file.current = null;
      throw error;
    });
    return file.current;
  }
  const prepareEarly = () => void prepare().catch(() => {});

  async function share() {
    setWorking(true);
    try {
      await navigator.share({ files: [await prepare()], text });
    } catch (error) {
      // * Cerró el menú sin elegir: no es un error.
      if (!(error instanceof DOMException && error.name === "AbortError"))
        notify.error("No se pudo abrir Compartir. Inténtalo de nuevo.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <button
      type="button"
      disabled={working}
      onPointerDown={prepareEarly}
      onPointerEnter={prepareEarly}
      onFocus={prepareEarly}
      onClick={share}
      className={buttonClass(variant, "sm")}
    >
      {icon}
      {label}
    </button>
  );
}
