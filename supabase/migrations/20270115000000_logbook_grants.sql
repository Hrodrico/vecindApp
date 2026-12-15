/**
 * ! Las políticas de `logbook_phrases` y `logbook_photos` llaman a `logbook_enabled()` y `shift_end_after()` con el
 * ! perfil `authenticated`, pero la migración del libro solo les quitó el permiso a `public` y `anon`. En local,
 * ! Supabase da `execute` a `authenticated` por defecto; en un proyecto nuevo del remoto no, así que leer las frases
 * ! fallaba ("permission denied for function") y `/libro` no cargaba. Toda función que use una política necesita su
 * ! `grant execute … to authenticated` explícito.
 */
grant execute on function public.logbook_enabled, public.shift_end_after to authenticated;
