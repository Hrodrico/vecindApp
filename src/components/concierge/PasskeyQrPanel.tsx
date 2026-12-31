"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/button-styles";
import { keepFocus } from "@/components/ui/keep-focus";
import { QrCode } from "@/components/ui/QrCode";
import { Spinner } from "@/components/ui/Spinner";
import type { QrLogo } from "@/lib/qr";
import type { ConciergePasskeyPurpose } from "@/types/content";

/** El QR listo: su id, el enlace que abre el celular y cuántos segundos dura. */
export type PasskeyStart =
  { status: "ready"; id: string; url: string; seconds: number } | { status: "error"; message: string };

/** Mientras el conserje no pone su huella. Cuando la pone, la acción redirige (el turno ya está abierto). */
export type PasskeyPoll = { status: "pending" | "expired" } | { status: "error"; message: string };

type Props = {
  conciergeId: string;
  /** "Juan Pérez": para el nombre accesible del QR. */
  name: string;
  purpose: ConciergePasskeyPurpose;
  start: (conciergeId: string, purpose: ConciergePasskeyPurpose) => Promise<PasskeyStart>;
  poll: (id: string) => Promise<PasskeyPoll>;
  /** Cada cuánto pregunta (ms). */
  pollMs: number;
  /** El símbolo de la comunidad, al centro del QR. */
  logo?: QrLogo;
  /** Modo demo: el enlace se abre en este equipo (un celular no llega a la app local). */
  showLink?: boolean;
  /** Otra forma de seguir, junto a los pasos (ej: "Usar mi PIN"): sirve también si el QR falla o vence. */
  children?: ReactNode;
};

type State =
  | { step: "loading" }
  | { step: "ready"; id: string; url: string; deadline: number }
  | { step: "expired" }
  | { step: "error"; message: string };

/** El panel del QR (hay uno a la vez): ahí sigue el foco al pasar del PIN a la huella. */
export const PASSKEY_PANEL_ID = "qr-huella";

/** Lo que oye quien usa lector de pantalla. El error se anuncia solo (`role="alert"`). */
const announcements: Record<State["step"], string> = {
  loading: "",
  ready: "QR listo. Esperando tu huella.",
  expired: "Se acabó el tiempo del QR.",
  error: "",
};

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/**
 * La caseta muestra un QR que el conserje escanea con la cámara de su celular: ahí pone su huella o Face ID y esta
 * pantalla sigue sola (pregunta cada pocos segundos). El QR sirve una vez y vence en 2 minutos; vencido, se pide otro.
 */
export function PasskeyQrPanel({
  conciergeId,
  name,
  purpose,
  start,
  poll,
  pollMs,
  logo,
  showLink = false,
  children,
}: Props) {
  const [state, setState] = useState<State>({ step: "loading" });
  const [now, setNow] = useState(() => Date.now());
  const [, startTransition] = useTransition();
  const polling = useRef(false);

  /** Cada paso reemplaza sus botones: si el foco estaba en uno (ej: "Usar mi PIN" al vencer), queda en el panel. */
  const go = useCallback((next: State) => {
    keepFocus()();
    setState(next);
  }, []);

  const load = useCallback(() => {
    startTransition(async () => {
      const result = await start(conciergeId, purpose);
      // * Una sola lectura de la hora: con dos, si pasa un milisegundo entre ambas, la cuenta parte en 2:01.
      const current = Date.now();
      setNow(current);
      go(
        result.status === "ready"
          ? { step: "ready", id: result.id, url: result.url, deadline: current + result.seconds * 1000 }
          : { step: "error", message: result.message },
      );
    });
  }, [conciergeId, purpose, start, go]);

  // * Un QR nuevo al abrir el panel (el panel se monta de nuevo al cambiar de conserje: `key`).
  useEffect(load, [load]);
  const again = () => {
    go({ step: "loading" });
    load();
  };

  const readyId = state.step === "ready" ? state.id : null;
  const deadline = state.step === "ready" ? state.deadline : 0;
  useEffect(() => {
    if (!readyId) return;
    const tick = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= deadline) go({ step: "expired" });
    }, 1000);
    const ask = () => {
      // * Una pregunta a la vez: si la red se demora, no se acumulan.
      if (polling.current) return;
      polling.current = true;
      startTransition(async () => {
        try {
          const result = await poll(readyId);
          if (result.status === "expired") go({ step: "expired" });
          else if (result.status === "error") go({ step: "error", message: result.message });
        } finally {
          polling.current = false;
        }
      });
    };
    // * Con la pestaña oculta no pregunta (nadie mira el QR); al volver pregunta de inmediato, por si ya puso la huella.
    const check = setInterval(() => {
      if (document.visibilityState === "visible") ask();
    }, pollMs);
    const onVisible = () => {
      if (document.visibilityState === "visible") ask();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(tick);
      clearInterval(check);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [readyId, deadline, poll, pollMs, go]);

  const action = purpose === "register" ? "registrar tu huella" : "identificarte";

  // * Región propia, siempre montada: recibe el foco si desaparece lo que se tocó, y el lector de pantalla anuncia
  // * cada paso una vez (la cuenta regresiva, que cambia cada segundo, solo se ve).
  const frame = (content: ReactNode) => (
    <div role="region" aria-label={`QR para ${action}`} tabIndex={-1} id={PASSKEY_PANEL_ID}>
      <p role="status" className="sr-only">
        {announcements[state.step]}
      </p>
      {content}
    </div>
  );

  if (state.step === "loading")
    return frame(
      <div className="flex min-h-64 flex-col items-center justify-center gap-4 text-muted">
        <p className="flex items-center gap-2">
          <Spinner className="h-5 w-5" />
          Preparando el QR…
        </p>
        {children}
      </div>,
    );

  if (state.step === "expired" || state.step === "error")
    return frame(
      // * Mismo alto que con el QR y los botones juntos al centro: al vencer, nada cambia de lugar.
      <div className="flex flex-col justify-center gap-4 sm:min-h-56">
        <Alert
          role={state.step === "error" ? "alert" : undefined}
          severity={state.step === "error" ? "warning" : "info"}
        >
          {state.step === "error" ? state.message : "El QR venció. Pide otro y escanéalo de inmediato."}
        </Alert>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" onClick={again} className={buttonClass("primary", "md")}>
            Generar otro QR
          </button>
          {children}
        </div>
      </div>,
    );

  const seconds = Math.max(0, Math.ceil((state.deadline - now) / 1000));
  return frame(
    <div
      className="flex flex-col items-center gap-5 sm:flex-row sm:items-start sm:justify-center"
      data-passkey-request={state.id}
    >
      <QrCode value={state.url} label={`QR para ${action}: ${name}`} logo={logo} className="shrink-0 sm:w-56" />
      <div className="flex min-w-0 flex-col items-center gap-3 sm:items-start">
        <ol className="space-y-2 text-lg leading-[1.5rem]">
          <li>1. Escanea este QR con tu celular.</li>
          <li>2. Pon tu huella o Face ID.</li>
          <li>3. Listo, esta pantalla sigue sola.</li>
        </ol>
        <p className="flex items-center gap-2 text-base text-muted">
          <Spinner className="h-4 w-4 shrink-0" />
          <span>
            Esperando tu huella · vence en <span className="font-mono tabular-nums">{clock(seconds)}</span>
          </span>
        </p>
        {children}
        {showLink && (
          <a
            href={state.url}
            target="_blank"
            rel="noopener"
            className="text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            Abrir el enlace en este equipo (modo demo)
          </a>
        )}
      </div>
    </div>,
  );
}
