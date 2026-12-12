"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { CameraIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/button-styles";
import { notify } from "@/components/ui/notify";

type Props = {
  /** La foto, servida por la app con la sesión. */
  src: string;
  message: string;
  /** Con varios destinatarios, a quién le habla el mensaje. */
  name?: string;
};

const noChange = () => () => {};

/** El equipo puede compartir archivos (casi todo celular; no todo computador). */
function canShareFiles(): boolean {
  if (typeof navigator.canShare !== "function") return false;
  return navigator.canShare({ files: [new File([""], "foto.jpg", { type: "image/jpeg" })] });
}

/** La foto en JPEG: WhatsApp trata un WebP, el formato en que se guarda, como un sticker. */
async function photoFile(src: string): Promise<File> {
  const response = await fetch(src);
  if (!response.ok) throw new Error("La foto no está disponible.");
  const bitmap = await createImageBitmap(await response.blob());
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  bitmap.close();
  const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!jpeg) throw new Error("No se pudo preparar la foto.");
  return new File([jpeg], "encomienda.jpg", { type: "image/jpeg" });
}

/**
 * El mensaje con la foto del paquete, por el menú Compartir del celular: un enlace a un chat de WhatsApp solo lleva
 * texto, así que aquí el contacto lo elige el conserje. Donde no se puede, el botón no aparece.
 */
export function SharePhotoButton({ src, message, name }: Props) {
  const available = useSyncExternalStore(noChange, canShareFiles, () => false);
  const file = useRef<Promise<File> | null>(null);
  const [working, setWorking] = useState(false);
  if (!available) return null;

  // * Se prepara al acercar el dedo o el mouse: Safari solo abre Compartir justo después del toque.
  function prepare() {
    file.current ??= photoFile(src).catch((error: unknown) => {
      file.current = null;
      throw error;
    });
    return file.current;
  }
  const prepareEarly = () => void prepare().catch(() => {});

  async function share() {
    setWorking(true);
    try {
      await navigator.share({ files: [await prepare()], text: message });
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
      className={buttonClass("secondary", "sm")}
    >
      <CameraIcon aria-hidden className="h-4 w-4 shrink-0 text-primary" />
      {name ? `Enviar con foto a ${name}` : "Enviar con foto"}
    </button>
  );
}
