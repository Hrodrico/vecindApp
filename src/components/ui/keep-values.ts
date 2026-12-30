import type { FormEvent } from "react";

/**
 * Para el `onReset` de un formulario con campos controlados. React lo reinicia al terminar su acción, también si falla:
 * las casillas y opciones marcadas se verían vacías aunque el estado las tenga, y habría que elegir todo de nuevo.
 */
export const keepValues = (event: FormEvent<HTMLFormElement>) => event.preventDefault();
