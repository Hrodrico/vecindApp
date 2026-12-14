"use client";

import { useId } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Alert } from "@/components/ui/Alert";
import type { ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { ChevronDownIcon, QrIcon } from "@/components/ui/icons";
import { notify } from "@/components/ui/notify";
import { ShareFileButton } from "@/components/ui/ShareFileButton";
import { passImageFile, qrModules, type PassImage } from "./pass-qr";

export type VisitorPassItem = {
  id: string;
  /** La visita o la empresa. */
  name: string;
  /** Encargado, si es una empresa. */
  contact?: string;
  /** "Hoy", "Mañana" o "sáb 19 dic". */
  dayLabel: string;
  /** "RUT 12.345.678-5 · BBCC-12 · 9 1234 5678". */
  detail: string;
  skipCall: boolean;
  /** Ya entró: "Entró: Hoy, 15:20". Sin QR ni opciones. */
  usedLabel?: string;
  /** Sin valor (una empresa), se autoriza sin QR. `message`: el texto que lo acompaña. */
  qr?: { image: PassImage; message: string };
};

type Props = {
  item: VisitorPassItem;
  /** Recibe `id`. */
  cancelAction: ResultAction;
};

async function download(image: PassImage) {
  try {
    const file = await passImageFile(image);
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    URL.revokeObjectURL(url);
  } catch {
    notify.error("No se pudo preparar el QR. Inténtalo de nuevo.");
  }
}

/** Copia solo la imagen, para pegarla en el chat (ej: WhatsApp Web). */
async function copy(image: PassImage) {
  try {
    // ! Safari exige entregar la promesa: si se espera la imagen antes, el toque ya no cuenta y rechaza la copia.
    const png: Promise<Blob> = passImageFile(image);
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    notify.success("QR copiado: pégalo en el chat");
  } catch {
    notify.error("No se pudo copiar el QR. Descárgalo y adjúntalo en el chat.");
  }
}

/** Una visita autorizada, para quien la autorizó: enviar o ver su QR (una empresa no lleva), y anularla. */
export function VisitorPassCard({ item, cancelAction }: Props) {
  const titleId = useId();
  const { qr } = item;
  const qrIcon = <QrIcon aria-hidden className="h-4 w-4 shrink-0" />;
  return (
    <article
      aria-labelledby={titleId}
      className="relative space-y-3 rounded-2xl border border-border bg-background p-4"
    >
      <div className="pr-12">
        <h3 id={titleId} className="font-semibold">
          {item.name}
        </h3>
        <p className="text-sm">
          {item.dayLabel}
          {item.skipCall && (
            <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">
              Sin llamar
            </span>
          )}
          {item.contact && (
            <span className="ml-2 rounded-full bg-surface px-2 py-0.5 text-xs font-semibold">Empresa</span>
          )}
        </p>
        {item.contact && <p className="text-sm text-muted">A cargo de {item.contact}</p>}
        <p className="text-sm text-muted">{item.detail}</p>
        {item.usedLabel && <p className="text-sm text-muted">{item.usedLabel}</p>}
      </div>
      {!item.usedLabel && (
        <>
          {qr && (
            <>
              <div className="flex flex-wrap gap-2">
                <ShareFileButton
                  getFile={() => passImageFile(qr.image)}
                  text={qr.message}
                  label="Enviar QR"
                  icon={qrIcon}
                  variant="primary"
                  touchOnly
                  fallback={
                    <>
                      <button type="button" onClick={() => copy(qr.image)} className={buttonClass("primary", "sm")}>
                        {qrIcon}
                        Copiar QR
                      </button>
                      <button
                        type="button"
                        onClick={() => download(qr.image)}
                        className={buttonClass("secondary", "sm")}
                      >
                        Descargar QR
                      </button>
                    </>
                  }
                />
              </div>
              <details className="group/qr">
                <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                  Ver QR
                  <ChevronDownIcon
                    aria-hidden
                    className="h-5 w-5 transition-transform group-open/qr:rotate-180 motion-reduce:transition-none"
                  />
                </summary>
                <PassQr image={qr.image} />
              </details>
            </>
          )}
          <ActionMenu
            label={`Opciones de ${item.name}`}
            actions={[
              {
                id: "cancel",
                label: "Anular autorización",
                destructive: true,
                panel: (
                  <ActionForm action={cancelAction} className="grid gap-4">
                    <input type="hidden" name="id" value={item.id} />
                    <Alert severity="warning">
                      <p className="font-semibold">¿Anular la autorización de {item.name}?</p>
                      <p className="mt-0.5">
                        {qr
                          ? "Su QR deja de servir de inmediato. Avísale, porque no le llega ningún aviso."
                          : "Sale de la lista de esperadas de inmediato. Avísales, porque no les llega ningún aviso."}
                      </p>
                    </Alert>
                    <button type="submit" className={`${buttonClass("danger")} w-full sm:w-auto sm:justify-self-start`}>
                      Anular autorización
                    </button>
                  </ActionForm>
                ),
              },
            ]}
          />
        </>
      )}
    </article>
  );
}

/** ! Oscuro sobre blanco también en modo oscuro: invertido, muchos lectores no lo leen. */
function PassQr({ image }: { image: PassImage }) {
  const modules = qrModules(image.code);
  const size = modules.length + 8;
  const path = modules.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + 4} ${y + 4}h1v1h-1z` : ""))).join("");
  return (
    <svg
      role="img"
      aria-label={`QR de ${image.name}`}
      data-code={image.code}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="mt-2 w-full max-w-64 rounded-xl"
    >
      <rect width={size} height={size} fill="white" />
      <path d={path} fill="black" />
    </svg>
  );
}
