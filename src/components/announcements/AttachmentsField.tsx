import { useRef } from "react";
import { documentSize } from "@/lib/announcements";
import type { AnnouncementKind } from "@/types/content";
import type { AnnouncementRules } from "@/types/site";
import { Alert } from "@/components/ui/Alert";
import { FieldError } from "@/components/ui/FormField";
import { CloseIcon, FileTextIcon } from "@/components/ui/icons";
import { moveFocusIfLost } from "@/components/ui/keep-focus";
import { PhotoPicker } from "@/components/ui/PhotoPicker";

type Props = {
  kind: AnnouncementKind;
  files: File[];
  onFilesChange: (files: File[]) => void;
  pdf: File | null;
  onPickPdf: (file: File) => void;
  onRemovePdf: () => void;
  /** Ej: pesa más de lo permitido. */
  pdfError?: string;
  /** Se eligieron más fotos de las permitidas. */
  onOverflow: (message: string) => void;
  rules: AnnouncementRules;
  disabled: boolean;
};

/** Las fotos del aviso y, en un comunicado, también un PDF. */
export function AttachmentsField({
  kind,
  files,
  onFilesChange,
  pdf,
  onPickPdf,
  onRemovePdf,
  pdfError,
  onOverflow,
  rules,
  disabled,
}: Props) {
  const fieldRef = useRef<HTMLFieldSetElement>(null);
  return (
    <fieldset ref={fieldRef} className="space-y-2">
      <legend className="mb-1 text-sm font-semibold">
        {kind === "notice" ? "Imágenes o PDF" : "Fotos"}{" "}
        <span className="font-normal text-muted">
          {kind === "notice"
            ? `(opcional; hasta ${rules.maxPhotos} imágenes y un PDF)`
            : `(opcional; ${files.length} de ${rules.maxPhotos})`}
        </span>
      </legend>
      {kind === "lost_found" && (
        <Alert severity="warning">
          <span className="font-semibold">¿Es un documento, tarjeta o pase escolar?</span> Tapa el nombre completo, el
          RUT y la cara antes de sacar la foto: la verá todo el condominio.
        </Alert>
      )}
      <PhotoPicker
        files={files}
        onChange={onFilesChange}
        max={rules.maxPhotos}
        onOverflow={() =>
          onOverflow(`Puedes subir hasta ${rules.maxPhotos} ${kind === "notice" ? "imágenes" : "fotos"}.`)
        }
        label={kind !== "notice" ? "Agregar fotos" : pdf ? "Agregar imágenes" : "Agregar imagen o PDF"}
        onPdf={kind === "notice" && !pdf ? onPickPdf : undefined}
        disabled={disabled}
      />
      {pdf && kind === "notice" && (
        <p className="flex min-h-14 items-center gap-3 rounded-2xl border border-border pr-1.5 pl-4 text-sm">
          <FileTextIcon aria-hidden className="h-5 w-5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 truncate font-semibold">{pdf.name}</span>
          <span className="shrink-0 text-muted">{documentSize(pdf.size)}</span>
          <button
            type="button"
            onClick={() => {
              moveFocusIfLost(() => fieldRef.current?.querySelector<HTMLElement>('input[type="file"]'));
              onRemovePdf();
            }}
            disabled={disabled}
            aria-label="Quitar el PDF"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-surface hover:text-foreground"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </p>
      )}
      {pdfError && <FieldError>{pdfError}</FieldError>}
    </fieldset>
  );
}
