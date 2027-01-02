"use client";

import { buttonClass } from "@/components/ui/button-styles";
import { AlertCircleIcon, CameraIcon, CloseIcon } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/Spinner";
import { GUIDE, guideBox } from "./mrz-reader";
import { useIdScanner, type IdScannerProps } from "./useIdScanner";

const guide = guideBox();

/**
 * Escanea el reverso de la cédula o el frente de la licencia de conducir con la cámara trasera, en el mismo
 * celular y sin servicios externos:
 * - el QR, con el lector del navegador si existe (Chrome en Android) o con jsqr (Safari). El de la cédula
 *   nueva trae RUT y nombre, y basta; el de la antigua, solo el RUT. El de la licencia trae solo el RUN y no
 *   hay MRZ: el nombre sale del historial si la visita ya vino, o se escribe;
 * - la MRZ (RUT y nombre), con OCR. Un nombre se acepta tras dos lecturas iguales: no tiene dígito de control.
 * Si el QR se lee primero sin el nombre, sigue buscándolo en la MRZ unos segundos o hasta "Usar solo el RUT";
 * si ese RUT ya vino (`knownName`), toma el nombre de su último ingreso y termina sin esperar.
 * El lector de la MRZ se empieza a preparar al abrir el formulario, no al tocar el botón.
 * * Ninguna imagen se guarda ni sale del celular. La cámara se apaga al leer, al cerrar o al salir.
 */
export function IdScanner(props: IdScannerProps) {
  const { onPass, documents = true } = props;
  const { dialogRef, videoRef, open, message, qrCard, progress, done, start, close, onClose, complete } =
    useIdScanner(props);

  return (
    <>
      <button
        type="button"
        onClick={start}
        // * Botón principal: es lo más rápido para registrar una visita y, con borde, pasaba inadvertido.
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none sm:w-auto"
      >
        <CameraIcon aria-hidden className="h-5 w-5" />
        {!onPass ? "Escanear documento" : documents ? "Escanear QR o documento" : "Escanear QR"}
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby="id-scanner-title"
        onClose={onClose}
        // * Como el visor de fotos: deslizar sobre la ventana no mueve la página de atrás.
        className="m-auto w-[min(100%-2rem,28rem)] overscroll-contain rounded-3xl bg-background p-4 text-foreground backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-foreground/60"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id="id-scanner-title" className="font-semibold">
            {!onPass ? "Escanear cédula o licencia" : documents ? "Escanear QR, cédula o licencia" : "Escanear QR"}
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label="Cerrar"
            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>
        {open && !done && (
          <div className="relative overflow-hidden rounded-2xl">
            {/* * aspect-[4/3]: debe coincidir con VIEW_ASPECT de mrz-reader.ts (el OCR lee la franja marcada). */}
            <video ref={videoRef} muted playsInline className="block aspect-[4/3] w-full bg-foreground object-cover" />
            {documents && <CardGuide />}
          </div>
        )}
        {done && (
          <div className="flex aspect-[4/3] w-full items-center justify-center rounded-2xl bg-surface">
            {done === "name" ? (
              <Spinner className="h-12 w-12" />
            ) : (
              <AlertCircleIcon aria-hidden className="h-12 w-12 text-accent-text" />
            )}
          </div>
        )}
        <p
          role="status"
          className={`mt-3 flex items-center gap-2 text-sm ${done === "rut-only" ? "font-semibold" : ""}`}
        >
          {!done && progress === "preparing" && <Spinner className="h-4 w-4 shrink-0" />}
          {message}
        </p>
        {!done && typeof progress === "number" && <NameProgress value={progress} />}
        {qrCard && !done && (
          <button
            type="button"
            onClick={() => complete(qrCard)}
            className={`${buttonClass("secondary", "sm")} mt-3 w-full`}
          >
            Usar solo el RUT
          </button>
        )}
      </dialog>
    </>
  );
}

/** El recuadro de la cédula sobre el video, con la franja donde van las 3 líneas de la MRZ. */
function CardGuide() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute rounded-xl border-2 border-primary-foreground/80"
      style={{
        left: `${guide.left * 100}%`,
        top: `${guide.top * 100}%`,
        width: `${guide.width * 100}%`,
        height: `${guide.height * 100}%`,
      }}
    >
      <div
        className="absolute inset-x-0 bottom-0 rounded-b-xl border-t-2 border-dashed border-primary-foreground/80 bg-primary-foreground/10"
        style={{ height: `${(1 - GUIDE.mrzFrom) * 100}%` }}
      />
    </div>
  );
}

/** Cuánto queda de la espera del nombre (0 a 1). */
function NameProgress({ value }: { value: number }) {
  return (
    <div
      role="progressbar"
      aria-label="Leyendo el nombre"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface"
    >
      <div
        className="h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none forced-colors:bg-[CanvasText]"
        style={{ width: `${value * 100}%` }}
      />
    </div>
  );
}
