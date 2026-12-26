"use client";

import { useState, useSyncExternalStore } from "react";
import { buttonClass } from "@/components/ui/button-styles";
import { BellIcon, CloseIcon } from "@/components/ui/icons";
import { InstallSteps, type PushDeviceProps } from "./PushDeviceManager";
import { usePushDevice } from "./usePushDevice";

const KEY = "push-invite-dismissed";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Solo en pantallas táctiles: en el computador se activan desde Mi Perfil, sin invitar. */
function shouldInvite(): boolean {
  try {
    return matchMedia("(pointer: coarse)").matches && localStorage.getItem(KEY) !== "1";
  } catch {
    return false;
  }
}

/** Invitación del inicio a activar los avisos en este celular; la X la oculta para siempre en él. */
export function PushInvite(props: PushDeviceProps) {
  const { support, active, pending, enable } = usePushDevice(props);
  const [showSteps, setShowSteps] = useState(false);
  const invited = useSyncExternalStore(subscribe, shouldInvite, () => false);
  if (!invited || active || (support !== "ready" && support !== "install")) return null;

  const dismiss = () => {
    localStorage.setItem(KEY, "1");
    listeners.forEach((listener) => listener());
  };

  return (
    <section
      aria-labelledby="invitacion-avisos"
      className="relative flex flex-col items-start gap-3 rounded-2xl border border-primary/30 bg-[color-mix(in_oklab,var(--color-primary)_8%,var(--color-background))] p-4"
    >
      <div className="flex items-start gap-3 pr-8">
        <BellIcon className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
        <div>
          <h2 id="invitacion-avisos" className="font-semibold">
            Recibe los avisos en tu celular
          </h2>
          <p className="mt-0.5 text-sm">{props.description}</p>
        </div>
      </div>
      {support === "install" && showSteps ? (
        <div>
          <p className="text-sm font-semibold">Primero agrega la app a tu pantalla de inicio:</p>
          <InstallSteps />
        </div>
      ) : support === "install" ? (
        <button type="button" onClick={() => setShowSteps(true)} className={buttonClass("primary", "sm")}>
          Ver cómo activarlos
        </button>
      ) : (
        <button type="button" onClick={enable} disabled={pending} className={buttonClass("primary", "sm")}>
          {pending ? "Activando…" : "Activar avisos"}
        </button>
      )}
      <button
        type="button"
        onClick={dismiss}
        aria-label="Ocultar la invitación a activar los avisos"
        className="absolute top-1 right-1 flex h-11 w-11 items-center justify-center rounded-full text-muted transition hover:text-foreground"
      >
        <CloseIcon className="h-5 w-5" />
      </button>
    </section>
  );
}
