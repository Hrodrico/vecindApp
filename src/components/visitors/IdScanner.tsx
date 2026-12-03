"use client";

import { useEffect, useRef, useState } from "react";
import { idCardFromMrz, idCardFromQr, sameIdCard, type IdCardData } from "@/lib/id-card";
import { formatRut } from "@/lib/rut";
import { CloseIcon } from "@/components/ui/icons";
import { createMrzReader, type MrzReader } from "./mrz-reader";

type Props = {
  onScan: (card: IdCardData) => void;
};

type DetectorLike = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/**
 * Cuánto se sigue buscando el nombre en la MRZ después de leer el QR, antes de seguir solo con el RUT.
 * * Cuenta desde que el lector está listo: la primera vez, el celular descarga el modelo (~15 MB con el motor).
 */
const NAME_WAIT_MS = 10_000;

/** Ancho máximo del cuadro para buscar el QR con jsqr: con la cámara en alta resolución sería lento. */
const QR_FRAME_WIDTH = 960;

const START_MESSAGE = "Apunta la cámara al reverso de la cédula: el código QR y las 3 líneas de abajo.";

/**
 * Escanea el reverso de la cédula con la cámara trasera, en el mismo celular y sin servicios externos:
 * - el QR (solo el RUT), con el lector del navegador si existe (Chrome en Android) o con jsqr (Safari);
 * - la MRZ (RUT y nombre), con OCR. Un nombre se acepta tras dos lecturas iguales: no tiene dígito de control.
 * Si el QR se lee primero, sigue buscando el nombre unos segundos o hasta "Usar solo el RUT".
 * El lector de la MRZ se empieza a preparar al abrir el formulario, no al tocar el botón.
 * * Ninguna imagen se guarda ni sale del celular. La cámara se apaga al leer, al cerrar o al salir.
 */
export function IdScanner({ onScan }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  // * El lector de la MRZ se prepara una vez y sirve para cada escaneo mientras el formulario esté abierto.
  const readerRef = useRef<Promise<MrzReader | null> | null>(null);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState(START_MESSAGE);
  const [qrCard, setQrCard] = useState<IdCardData | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    // * Si el OCR no carga (sin conexión la primera vez), el escáner sigue con el QR.
    readerRef.current ??= createMrzReader().catch(() => null);
    return () => {
      readerRef.current?.then((reader) => reader?.terminate());
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | undefined;
    let frame = 0;
    let stopped = false;
    let fromQr: IdCardData | null = null;
    // * Desde cuándo se espera el nombre: null mientras el lector se prepara.
    let waitFrom: number | null = null;
    let previous: IdCardData | null = null;
    let reading = false;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });

    const finish = (card: IdCardData) => {
      if (stopped) return;
      stopped = true;
      onScan(card);
      setOpen(false);
    };

    const readingName = (card: IdCardData) =>
      setMessage(`RUT ${formatRut(card.rut)} leído. Acerca la cámara a las 3 líneas de abajo para leer el nombre.`);

    readerRef.current ??= createMrzReader().catch(() => null);
    let reader: MrzReader | null | undefined;
    readerRef.current.then((ready) => {
      reader = ready;
      if (!fromQr) return;
      if (!ready) return finish(fromQr);
      waitFrom = Date.now();
      readingName(fromQr);
    });

    /** Lee la MRZ de a un cuadro a la vez: el OCR tarda más que un cuadro del video. */
    const readMrz = (video: HTMLVideoElement) => {
      if (!reader || reading) return;
      reading = true;
      reader
        .read(video)
        .then((lines) => {
          const card = idCardFromMrz(lines);
          if (!card || (fromQr && card.rut !== fromQr.rut)) return;
          if (sameIdCard(previous, card)) finish(card);
          previous = card;
        })
        .catch(() => {})
        .finally(() => {
          reading = false;
        });
    };

    async function start() {
      try {
        // * En alta resolución: con la imagen por defecto (a veces 640×480), la MRZ queda ilegible.
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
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
        if (stopped) return;
        if (!video.videoWidth) {
          frame = requestAnimationFrame(scan);
          return;
        }
        if (!fromQr) {
          let text: string | undefined;
          if (detector) {
            text = (await detector.detect(video).catch(() => []))[0]?.rawValue;
          } else if (jsQR && context) {
            const scale = Math.min(1, QR_FRAME_WIDTH / video.videoWidth);
            canvas.width = Math.round(video.videoWidth * scale);
            canvas.height = Math.round(video.videoHeight * scale);
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            text = jsQR(
              context.getImageData(0, 0, canvas.width, canvas.height).data,
              canvas.width,
              canvas.height,
            )?.data;
          }
          if (text) {
            const card = idCardFromQr(text);
            if (!card) {
              setMessage("Ese código no es el de una cédula. Busca el QR del reverso.");
            } else if (reader === null) {
              // * Sin lector de nombres: basta con el RUT.
              return finish(card);
            } else {
              fromQr = card;
              setQrCard(card);
              if (reader) {
                waitFrom = Date.now();
                readingName(card);
              } else {
                setMessage(
                  `RUT ${formatRut(card.rut)} leído. Preparando el lector de nombres (la primera vez tarda un poco)…`,
                );
              }
            }
          }
        }
        if (fromQr && waitFrom !== null && Date.now() - waitFrom > NAME_WAIT_MS) return finish(fromQr);
        readMrz(video);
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
  }, [open, onScan]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setMessage(START_MESSAGE);
          setQrCard(null);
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
        {qrCard && (
          <button
            type="button"
            onClick={() => {
              onScan(qrCard);
              setOpen(false);
            }}
            className="mt-3 min-h-11 w-full rounded-full border border-border px-4 text-sm font-semibold transition hover:bg-surface"
          >
            Usar solo el RUT
          </button>
        )}
      </dialog>
    </>
  );
}
