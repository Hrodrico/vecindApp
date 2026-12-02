"use client";

import { useEffect, useRef, useState } from "react";
import { CloseIcon } from "@/components/ui/icons";

type Props = {
  /** Lee el RUT desde el texto del QR (null si no es una cédula). */
  parse: (text: string) => string | null;
  onScan: (rut: string) => void;
};

type DetectorLike = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/**
 * Escanea el QR de la cédula con la cámara trasera, en el mismo celular y sin servicios externos:
 * usa el lector del navegador si existe (Chrome en Android) y si no, jsqr (Safari en iPhone).
 * * La cámara se apaga al leer, al cerrar o al salir de la página.
 */
export function IdScanner({ parse, onScan }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("Apunta la cámara al código QR del reverso de la cédula.");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | undefined;
    let frame = 0;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      } catch {
        setMessage("No se pudo abrir la cámara. Revisa el permiso de cámara del navegador o escribe el RUT.");
        return;
      }
      const video = videoRef.current;
      if (!video || stopped) return;
      video.srcObject = stream;
      await video.play().catch(() => {});

      const Detector = (globalThis as { BarcodeDetector?: new (options: { formats: string[] }) => DetectorLike })
        .BarcodeDetector;
      const detector = Detector ? new Detector({ formats: ["qr_code"] }) : null;
      const jsQR = detector ? null : (await import("jsqr")).default;

      const scan = async () => {
        if (stopped || !video.videoWidth) {
          if (!stopped) frame = requestAnimationFrame(scan);
          return;
        }
        let text: string | undefined;
        if (detector) {
          text = (await detector.detect(video).catch(() => []))[0]?.rawValue;
        } else if (jsQR && context) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          context.drawImage(video, 0, 0);
          text = jsQR(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data;
        }
        if (text) {
          const rut = parse(text);
          if (rut) {
            onScan(rut);
            setOpen(false);
            return;
          }
          setMessage("Ese código no es el de una cédula. Busca el QR del reverso.");
        }
        frame = requestAnimationFrame(scan);
      };
      frame = requestAnimationFrame(scan);
    }

    start();
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [open, parse, onScan]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setMessage("Apunta la cámara al código QR del reverso de la cédula.");
          setOpen(true);
        }}
        className="min-h-11 shrink-0 rounded-full border border-border px-4 text-sm font-semibold transition hover:bg-surface active:scale-95 motion-reduce:active:scale-100"
      >
        Escanear cédula
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby="id-scanner-title"
        onClose={() => setOpen(false)}
        className="m-auto w-[min(100%-2rem,28rem)] rounded-3xl bg-background p-4 text-foreground backdrop:bg-foreground/60"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id="id-scanner-title" className="font-semibold">
            Escanear cédula
          </h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Cerrar"
            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>
        {open && (
          <video
            ref={videoRef}
            muted
            playsInline
            className="aspect-[4/3] w-full rounded-2xl bg-foreground object-cover"
          />
        )}
        <p role="status" className="mt-3 text-sm">
          {message}
        </p>
      </dialog>
    </>
  );
}
