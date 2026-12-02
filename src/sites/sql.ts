/**
 * Piezas comunes del SQL que generan el seed y los scripts de carga (`npm run db:*`).
 * ! Sin alias (`@/`) ni imports sin extensión: los scripts los corre Node directamente.
 */

export function quote(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

export function optional(value: string | undefined | null): string {
  return value ? quote(value) : "null";
}

/**
 * Detiene la carga si el condominio no existe: en el remoto no lo crea el seed (ver
 * `private/<id>/community.sql`), y así no termina en un error de clave foránea poco claro.
 */
export function communityGuardSql(communityId: string): string {
  return [
    "do $guard$",
    "begin",
    `  if not exists (select 1 from public.communities where id = ${quote(communityId)}) then`,
    `    raise exception 'Primero crea el condominio ${communityId} en public.communities y public.community_settings.';`,
    "  end if;",
    "end;",
    "$guard$;",
  ].join("\n");
}
