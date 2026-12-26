import { getConciergeRoster, getEnabledFeatures } from "@/lib/data";
import { CONCIERGE_FINGERPRINT_HREF } from "@/lib/navigation";
import { PRIVACY_NOTICE_PATH, PRIVACY_NOTICE_VERSION } from "@/lib/privacy";

/**
 * * A dónde sigue un conserje que se acaba de identificar: al aviso de privacidad, si no leyó el vigente (su primer
 * * turno); con la huella encendida y sin registrar, a la pantalla que se la ofrece (puede decir "Ahora no"); y si no,
 * * al inicio. Va directo, sin pasar por el inicio, que lo llevaría después al aviso.
 */
export async function afterShiftStart(conciergeId?: string): Promise<string> {
  // * Sin id es un reemplazo que se acaba de registrar: no ha leído nada ni tiene huella.
  const entry = conciergeId ? (await getConciergeRoster()).find((item) => item.id === conciergeId) : undefined;
  if (entry?.privacyNoticeRead !== PRIVACY_NOTICE_VERSION) return PRIVACY_NOTICE_PATH;
  return afterPrivacyNotice(entry.hasPasskey);
}

/** Lo que sigue al aviso: registrar la huella, si está encendida y aún no la tiene. */
export async function afterPrivacyNotice(hasPasskey: boolean): Promise<string> {
  return !hasPasskey && (await getEnabledFeatures()).conciergeFingerprint ? CONCIERGE_FINGERPRINT_HREF : "/";
}
