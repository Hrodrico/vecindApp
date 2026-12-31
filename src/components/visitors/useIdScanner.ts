"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { idCardFromCode, idCardFromMrz, sameIdCard, type IdCardData } from "@/lib/id-card";
import { formatRut } from "@/lib/rut";
import { passIdFromCode } from "@/lib/visitor-passes";
import { createMrzReader, looksLikeMrz, type MrzReader } from "./mrz-reader";
import { createQrReader } from "./qr-reader";

export type IdScannerProps = {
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
 * La lectura del escáner (ver `IdScanner`): abre la cámara, busca el QR y la MRZ, y avisa cuando termina. Entrega lo
 * que la ventana muestra en cada momento.
 */
export function useIdScanner({ onScan, knownName, onPass, documents = true }: IdScannerProps) {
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

      const readQr = await createQrReader();

      const scan = async () => {
        if (stopped) return;
        if (!video.videoWidth) {
          frame = requestAnimationFrame(scan);
          return;
        }
        if (!fromQr) {
          const text = await readQr(video);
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

  /** Abre la ventana desde cero. */
  const start = () => {
    setMessage(startMessage);
    setQrCard(null);
    setProgress(null);
    setDone(false);
    setOpen(true);
  };
  /** La ventana se cerró (con la X, con Esc o al terminar). */
  const onClose = () => {
    clearTimeout(doneTimer.current);
    setOpen(false);
  };

  return {
    dialogRef,
    videoRef,
    open,
    message,
    qrCard,
    progress,
    done,
    start,
    close: () => setOpen(false),
    onClose,
    complete,
  };
}
