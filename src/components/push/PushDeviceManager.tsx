"use client";

import { Alert } from "@/components/ui/Alert";
import type { ActionResult } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { BellIcon } from "@/components/ui/icons";
import { usePushDevice, type EnablePush } from "./usePushDevice";

export type PushDeviceProps = {
  /** Qué avisos llegan a esta persona, ya redactado. */
  description: string;
  /** Clave pública del servidor (VAPID). */
  publicKey: string;
  /** Activos para esta persona en este dispositivo. */
  enabled: boolean;
  /** Server Action: guarda el dispositivo (lo que entrega el navegador). */
  enableAction: EnablePush;
  disableAction: () => Promise<ActionResult>;
};

/** Activar o desactivar los avisos en este dispositivo, o qué falta para poder hacerlo. */
export function PushDeviceManager(props: PushDeviceProps) {
  const { support, active, pending, enable, disable } = usePushDevice(props);

  if (support === "install")
    return (
      <Alert severity="info">
        <p className="font-semibold">En iPhone y iPad, primero agrega la app a tu pantalla de inicio:</p>
        <InstallSteps />
      </Alert>
    );
  if (support === "unsupported")
    return <p className="text-sm">Este navegador no permite avisos. Prueba con Chrome, o actualiza tu teléfono.</p>;
  if (support === "blocked")
    return (
      <Alert severity="warning">
        <p className="font-semibold">Los avisos están bloqueados en este dispositivo.</p>
        <p className="mt-0.5">Permítelos en los ajustes del teléfono o del navegador y vuelve a esta página.</p>
      </Alert>
    );
  if (active)
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold">Activos en este dispositivo</p>
        <button type="button" onClick={disable} disabled={pending} className={buttonClass("secondary", "sm")}>
          {pending ? "Desactivando…" : "Desactivar"}
        </button>
      </div>
    );
  return (
    <button
      type="button"
      onClick={enable}
      disabled={pending || support === "unknown"}
      className={`${buttonClass("primary")} w-full sm:w-auto`}
    >
      <BellIcon className="h-5 w-5" />
      {pending ? "Activando…" : "Activar avisos"}
    </button>
  );
}

/** Apple solo permite avisos en la app agregada a la pantalla de inicio (iOS 16.4 o superior). */
export function InstallSteps() {
  return (
    <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-sm">
      <li>Abre esta página en Safari y toca Compartir.</li>
      <li>Elige &quot;Agregar a inicio&quot;.</li>
      <li>Abre la app desde el ícono nuevo, ingresa y toca &quot;Activar avisos&quot;.</li>
    </ol>
  );
}
