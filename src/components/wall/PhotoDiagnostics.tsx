"use client";

import { useMemo, useState } from "react";
import { compressPhoto, type CompressedPhoto } from "@/lib/image-compress";
import { formatBytes } from "@/lib/photos";
import type { PhotoRules } from "@/types/site";

type Props = { rules: PhotoRules };

type Row = {
  name: string;
  originalBytes: number;
  photo?: CompressedPhoto;
  /** Pausa más larga entre dos cuadros de la pantalla mientras comprimía: si pasa de ~50 ms, se nota. */
  longestFrameMs: number;
  error?: string;
};

/** Mide la pausa más larga entre cuadros (requestAnimationFrame) mientras corre `work`. */
async function measureFrames<T>(work: () => Promise<T>): Promise<{ result: T; longestFrameMs: number }> {
  let longest = 0;
  let last = performance.now();
  let running = true;
  const tick = (now: number) => {
    longest = Math.max(longest, now - last);
    last = now;
    if (running) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  try {
    return { result: await work(), longestFrameMs: Math.round(longest) };
  } finally {
    running = false;
  }
}

function Preview({ blob, label }: { blob: Blob; label: string }) {
  // * No se revoca: es una página de diagnóstico con pocas fotos, y en desarrollo el doble efecto la rompería.
  const url = useMemo(() => URL.createObjectURL(blob), [blob]);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:), sin el optimizador de Next
    <img src={url} alt={label} className="max-h-64 w-auto rounded-lg border border-border bg-surface" />
  );
}

/**
 * Diagnóstico de la compresión de fotos (solo en modo demo): para probar en celulares reales qué codificador
 * usa el navegador, cuánto pesan la foto y su miniatura, cuánto demora y si la pantalla se traba.
 */
export function PhotoDiagnostics({ rules }: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [useWorker, setUseWorker] = useState(true);
  const [working, setWorking] = useState(false);

  async function compress(files: File[]) {
    setWorking(true);
    for (const file of files) {
      try {
        const { result, longestFrameMs } = await measureFrames(() => compressPhoto(file, rules, { useWorker }));
        setRows((current) => [
          ...current,
          { name: file.name, originalBytes: file.size, photo: result, longestFrameMs },
        ]);
      } catch (error) {
        const message = error instanceof Error ? error.message : "No se pudo comprimir.";
        setRows((current) => [
          ...current,
          { name: file.name, originalBytes: file.size, longestFrameMs: 0, error: message },
        ]);
      }
    }
    setWorking(false);
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3 rounded-2xl border border-border bg-surface p-4">
        <label className="flex items-center gap-2 font-medium">
          <input type="checkbox" checked={useWorker} onChange={(event) => setUseWorker(event.target.checked)} />
          Comprimir en el Web Worker
        </label>
        <label className="block space-y-1">
          <span className="font-medium">Fotos para probar</span>
          <input
            type="file"
            accept="image/*"
            multiple
            disabled={working}
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = "";
              if (files.length) void compress(files);
            }}
            className="block w-full"
          />
        </label>
        <p className="text-sm text-muted" aria-live="polite">
          {working
            ? "Comprimiendo…"
            : `Límites: foto ${rules.maxPhotoDimension} px y ${formatBytes(rules.maxPhotoBytes)}; miniatura ${rules.thumbDimension} px y ${formatBytes(rules.thumbMaxBytes)}.`}
        </p>
      </div>

      <ul aria-label="Resultados" className="space-y-4">
        {rows.map((row, index) => (
          <li
            key={index}
            data-error={row.error ? "true" : undefined}
            data-encoder={row.photo?.encoder}
            data-where={row.photo?.where}
            data-main-bytes={row.photo?.main.blob.size}
            data-main-type={row.photo?.main.blob.type}
            data-main-dimension={row.photo && Math.max(row.photo.main.width, row.photo.main.height)}
            data-thumb-bytes={row.photo?.thumb.blob.size}
            data-thumb-dimension={row.photo && Math.max(row.photo.thumb.width, row.photo.thumb.height)}
            className="space-y-3 rounded-2xl border border-border p-4"
          >
            <p className="font-semibold break-all">{row.name}</p>
            {row.error ? (
              <p className="text-danger">{row.error}</p>
            ) : (
              row.photo && (
                <>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
                    <dt className="text-muted">Original</dt>
                    <dd>{formatBytes(row.originalBytes)}</dd>
                    <dt className="text-muted">Foto</dt>
                    <dd>
                      {formatBytes(row.photo.main.blob.size)} · {row.photo.main.width}×{row.photo.main.height} ·{" "}
                      {row.photo.main.blob.type}
                    </dd>
                    <dt className="text-muted">Miniatura</dt>
                    <dd>
                      {formatBytes(row.photo.thumb.blob.size)} · {row.photo.thumb.width}×{row.photo.thumb.height}
                    </dd>
                    <dt className="text-muted">Ahorro</dt>
                    <dd>{Math.round((1 - row.photo.main.blob.size / row.originalBytes) * 100)} %</dd>
                    <dt className="text-muted">Codificador</dt>
                    <dd>{row.photo.encoder}</dd>
                    <dt className="text-muted">Dónde</dt>
                    <dd>{row.photo.where === "worker" ? "Web Worker" : "Página"}</dd>
                    <dt className="text-muted">Tiempo</dt>
                    <dd>{row.photo.ms} ms</dd>
                    <dt className="text-muted">Pausa máxima de la pantalla</dt>
                    <dd>{row.longestFrameMs} ms</dd>
                  </dl>
                  <div className="flex flex-wrap items-start gap-3">
                    <Preview blob={row.photo.main.blob} label={`Foto comprimida: ${row.name}`} />
                    <Preview blob={row.photo.thumb.blob} label={`Miniatura: ${row.name}`} />
                  </div>
                </>
              )
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
