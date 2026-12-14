/**
 * Qué hace la caseta cuando la app no puede avisar: usar el citófono o, si el condominio no lo tiene (sección
 * `intercom`, parte apagada), pedir a la administración el dato que falta.
 */
export function noPhoneText(intercom: boolean): string {
  return intercom ? "avísale por citófono" : "pide a la administración que lo agregue";
}

/** Lo mismo cuando en esa casa nadie usa la app. */
export function noResidentsText(intercom: boolean): string {
  return intercom ? "avísale por citófono" : "pide a la administración que los registre";
}
