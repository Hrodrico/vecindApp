/**
 * * Archivos (fotos y PDF): lo que la app necesita de un almacenamiento, sin saber cuál es. `bucket` es el espacio de
 * * cada módulo y `path`, la ruta dentro de él.
 */
export type FileResult = { ok: true } | { ok: false; message: string };

/** Con la sesión de quien pide: el proveedor aplica los mismos permisos que a los datos. */
export type UserFiles = {
  /** Nunca reemplaza un archivo que ya existe. */
  upload(bucket: string, path: string, bytes: Uint8Array, contentType: string): Promise<FileResult>;
  /** null si no existe o quien pide no lo puede ver. */
  download(bucket: string, path: string): Promise<Uint8Array | null>;
  /** Uno que ya no está no es un error. */
  remove(bucket: string, paths: string[]): Promise<FileResult>;
};

/** ! Del sistema, sin sesión y con todos los permisos: solo borrar. Subir y ver siempre es con la sesión. */
export type SystemFiles = Pick<UserFiles, "remove">;
