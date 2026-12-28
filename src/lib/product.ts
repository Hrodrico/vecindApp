/** El producto (la app), aparte de cada comunidad que la usa: su nombre no va en la config del condominio. */
export const PRODUCT_NAME = "Comunitara";

/** El año del "© 2027 Comunitara": el de la primera edición publicada y, desde ahí, el año en curso. */
export const productYear = (today: string) => Math.max(2027, Number(today.slice(0, 4)));
