"use client";

import { CameraIcon } from "@/components/ui/icons";
import { ShareFileButton } from "@/components/ui/ShareFileButton";

type Props = {
  /** La foto, servida por la app con la sesión. */
  src: string;
  message: string;
  /** Con varios destinatarios, a quién le habla el mensaje. */
  name?: string;
};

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

/** El mensaje con la foto del paquete, por el menú Compartir. Donde no se puede, el botón no aparece. */
export function SharePhotoButton({ src, message, name }: Props) {
  return (
    <ShareFileButton
      getFile={() => photoFile(src)}
      text={message}
      label={name ? `Enviar con foto a ${name}` : "Enviar con foto"}
      icon={<CameraIcon aria-hidden className="h-4 w-4 shrink-0 text-primary" />}
    />
  );
}
