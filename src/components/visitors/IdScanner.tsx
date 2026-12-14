"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { idCardFromCode, idCardFromMrz, sameIdCard, type IdCardData } from "@/lib/id-card";
import { formatRut } from "@/lib/rut";
import { passIdFromCode } from "@/lib/visitor-passes";
import { AlertCircleIcon, CameraIcon, CloseIcon } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/Spinner";
import { createMrzReader, GUIDE, guideBox, looksLikeMrz, type MrzReader } from "./mrz-reader";
import { buttonClass } from "@/components/ui/button-styles";

type Props = {
  onScan: (card: IdCardData) => void;
  /**
   * Nombre de una visita que ya vino con ese RUT, o null. Con la cédula antigua (su QR no trae el nombre)
   * evita esperar la MRZ: se busca mientras se lee; con la licencia, que no trae el nombre, es la única fuente.
   * Debe ser estable (useCallback): reinicia la cámara.
   */
  knownName?: (rut: string) => Promise<{ firstName: string; lastName: string } | null>;
  /** Lee también el QR de una visita autorizada y entrega su id. Debe ser estable (useCallback). */
  onPass?: (id: string) => void;
  /** `false`: solo el QR de una visita autorizada, sin documentos (no descarga el lector de la MRZ). */
  documents?: boolean;
};

type DetectorLike = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/**
 * Cuánto se sigue buscando el nombre en la MRZ después de leer el QR, antes de seguir solo con el RUT.
 * * Cuenta desde que el lector está listo: la primera vez, el celular descarga el modelo (~15 MB con el motor).
 */
const NAME_WAIT_MS = 10_000;

/**
 * Cuánto se muestra "Cédula leída" (o "Licencia leída") antes de completar el formulario: aunque la lectura sea instantánea,
 * conserjería alcanza a ver que se leyó, sin que la espera se note (menos de un segundo).
 */
const DONE_MS = 400;

/** Ancho máximo del cuadro para buscar el QR con jsqr: con la cámara en alta resolución sería lento. */
const QR_FRAME_WIDTH = 960;

/** Cuánto se muestra el aviso "solo leímos el RUT": hay que alcanzar a leerlo. */
const RUT_ONLY_MS = 1_500;

const DOCUMENT_MESSAGE =
  "Muestra a la cámara el reverso de la cédula dentro del recuadro, con las 3 líneas de abajo en la franja marcada, o el QR del frente de la licencia de conducir. Mantenla quieta y con buena luz.";

const PASS_MESSAGE =
  "Muestra a la cámara el QR que trae la visita en su celular, completo dentro del cuadro y con el brillo alto.";
const BOTH_MESSAGE =
  "Muestra a la cámara el QR de la visita, el reverso de su cédula (con las 3 líneas de abajo en la franja marcada) o el QR del frente de la licencia. Quieto y con buena luz.";

const documentNames = { "id-card": "Cédula", license: "Licencia" } as const;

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
const guide = guideBox();

export function IdScanner({ onScan, knownName, onPass, documents = true }: Props) {
  const startMessage = !onPass ? DOCUMENT_MESSAGE : documents ? BOTH_MESSAGE : PASS_MESSAGE;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  // * El lector de la MRZ se prepara una vez y sirve para cada escaneo mientras el formulario esté abierto.
  const readerRef = useRef<Promise<MrzReader | null> | null>(null);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState(startMessage);
  const [qrCard, setQrCard] = useState<IdCardData | null>(null);
  // * Avance de la espera del nombre (0 a 1), "preparing" mientras el lector se descarga, o null.
  const [progress, setProgress] = useState<number | "preparing" | null>(null);
  // * "name": se leyó todo; "rut-only": solo el RUT (el nombre y los apellidos se escriben a mano).
  const [done, setDone] = useState<false | "name" | "rut-only">(false);
  const doneTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  /** Muestra "Cédula leída" (o "Licencia leída") un momento y luego completa el formulario y cierra. */
  const complete = useCallback(
    (card: IdCardData) => {
      const withName = Boolean(card.firstName);
      setDone(withName ? "name" : "rut-only");
      setMessage(
        withName
          ? `${documentNames[card.document]} leída. Completando los datos…`
          : card.document === "license"
            ? `La licencia trae solo el RUT ${formatRut(card.rut)}. Escribe el nombre y los apellidos.`
            : `Solo leímos el RUT ${formatRut(card.rut)}: no se pudo leer el nombre. Escribe el nombre y los apellidos.`,
      );
      clearTimeout(doneTimer.current);
      doneTimer.current = setTimeout(
        () => {
          /**
           * * Se cierra antes de completar: al cerrarse, el diálogo devuelve el foco al botón que lo abrió, y el
           * * formulario lo deja en el nombre cuando falta escribirlo.
           */
          dialogRef.current?.close();
          setOpen(false);
          onScan(card);
        },
        withName ? DONE_MS : RUT_ONLY_MS,
      );
    },
    [onScan],
  );

  /** Como `complete`, con el QR de una visita autorizada. */
  const completePass = useCallback(
    (id: string) => {
      setDone("name");
      setMessage("QR leído. Completando los datos…");
      clearTimeout(doneTimer.current);
      doneTimer.current = setTimeout(() => {
        dialogRef.current?.close();
        setOpen(false);
        onPass?.(id);
      }, DONE_MS);
    },
    [onPass],
  );

  useEffect(() => () => clearTimeout(doneTimer.current), []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!documents) return;
    // * Si el OCR no carga (sin conexión la primera vez), el escáner sigue con el QR.
    readerRef.current ??= createMrzReader().catch(() => null);
    return () => {
      readerRef.current?.then((reader) => reader?.terminate());
    };
  }, [documents]);

  useEffect(() => {
    // * Al terminar la lectura se apaga la cámara (también con "Usar solo el RUT").
    if (!open || done) return;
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

    // * Se cerró el escáner (o terminó): una búsqueda que responde después ya no completa nada.
    let cancelled = false;

    const finish = (card: IdCardData) => {
      if (stopped) return;
      stopped = true;
      // * La cámara se apaga de inmediato; el formulario se completa después de mostrar que se leyó.
      stream?.getTracks().forEach((track) => track.stop());
      complete(card);
    };

    /** La licencia no trae el nombre ni tiene MRZ: se busca en el historial y, si no vino antes, solo el RUT. */
    const finishLicense = async (card: IdCardData) => {
      if (stopped) return;
      stopped = true;
      stream?.getTracks().forEach((track) => track.stop());
      setProgress("preparing");
      setMessage(`RUT ${formatRut(card.rut)} leído de la licencia. Buscando si la visita ya vino…`);
      const name = await knownName?.(card.rut).catch(() => null);
      if (cancelled) return;
      setProgress(null);
      complete(name ? { ...card, ...name, source: "history" } : card);
    };

    const readingName = (card: IdCardData) =>
      setMessage(
        `RUT ${formatRut(card.rut)} leído. Aún falta el nombre y los apellidos: deja las 3 líneas de abajo (con <<<) en la franja marcada.`,
      );

    if (documents) readerRef.current ??= createMrzReader().catch(() => null);
    let reader: MrzReader | null | undefined;
    readerRef.current?.then((ready) => {
      reader = ready;
      if (!fromQr) return;
      if (!ready) return finish(fromQr);
      waitFrom = Date.now();
      setProgress(0);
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
          if (!card && looksLikeMrz(lines) && !stopped) {
            // * Se ven las líneas pero no pasan los dígitos de control: casi siempre, foco, reflejo o distancia.
            setMessage(
              `${fromQr ? `RUT ${formatRut(fromQr.rut)} leído. ` : ""}Vemos las 3 líneas, pero aún no se leen bien: acerca un poco la cédula, quieta y sin reflejos.`,
            );
          }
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
            const passId = onPass ? passIdFromCode(text) : null;
            if (passId) {
              stopped = true;
              stream?.getTracks().forEach((track) => track.stop());
              return completePass(passId);
            }
            const card = documents ? idCardFromCode(text) : null;
            if (!card) {
              setMessage(
                !documents
                  ? "Ese código no es el QR de una visita autorizada. Pídele que abra la imagen que le enviaron."
                  : `Ese código no es ${onPass ? "el QR de una visita autorizada ni " : ""}de una cédula ni de una licencia. Busca el QR del reverso de la cédula o del frente de la licencia.`,
              );
            } else if (card.document === "license") {
              return finishLicense(card);
            } else if (card.firstName || reader === null) {
              // * Cédula nueva (el QR trae el nombre) o sin lector de nombres: basta con el QR.
              return finish(card);
            } else {
              fromQr = card;
              setQrCard(card);
              // * Visita frecuente con cédula antigua: su nombre ya está en el historial.
              knownName?.(card.rut)
                .then((name) => {
                  if (name) finish({ ...card, ...name, source: "history" });
                })
                .catch(() => {});
              if (reader) {
                waitFrom = Date.now();
                setProgress(0);
                readingName(card);
              } else {
                setProgress("preparing");
                setMessage(
                  `RUT ${formatRut(card.rut)} leído. Preparando el lector de nombres (la primera vez tarda un poco)…`,
                );
              }
            }
          }
        }
        if (fromQr && waitFrom !== null) {
          const elapsed = Date.now() - waitFrom;
          if (elapsed > NAME_WAIT_MS) return finish(fromQr);
          // * De a 5 %: no hace falta volver a pintar en cada cuadro del video.
          setProgress(Math.floor((elapsed / NAME_WAIT_MS) * 20) / 20);
        }
        readMrz(video);
        frame = requestAnimationFrame(scan);
      };
      frame = requestAnimationFrame(scan);
    }

    start();
    return () => {
      stopped = true;
      cancelled = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [open, done, complete, completePass, knownName, onPass, documents]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setMessage(startMessage);
          setQrCard(null);
          setProgress(null);
          setDone(false);
          setOpen(true);
        }}
        // * Botón principal: es lo más rápido para registrar una visita y, con borde, pasaba inadvertido.
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none sm:w-auto"
      >
        <CameraIcon aria-hidden className="h-5 w-5" />
        {!onPass ? "Escanear documento" : documents ? "Escanear QR o documento" : "Escanear QR"}
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby="id-scanner-title"
        onClose={() => {
          clearTimeout(doneTimer.current);
          setOpen(false);
        }}
        className="m-auto w-[min(100%-2rem,28rem)] rounded-3xl bg-background p-4 text-foreground backdrop:bg-foreground/60"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id="id-scanner-title" className="font-semibold">
            {!onPass ? "Escanear cédula o licencia" : documents ? "Escanear QR, cédula o licencia" : "Escanear QR"}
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
        {open && !done && (
          <div className="relative overflow-hidden rounded-2xl">
            {/* * aspect-[4/3]: debe coincidir con VIEW_ASPECT de mrz-reader.ts (el OCR lee la franja marcada). */}
            <video ref={videoRef} muted playsInline className="block aspect-[4/3] w-full bg-foreground object-cover" />
            {documents && (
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
            )}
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
        {!done && typeof progress === "number" && (
          <div
            role="progressbar"
            aria-label="Leyendo el nombre"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface"
          >
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        )}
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
