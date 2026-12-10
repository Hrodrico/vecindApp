/**
 * * Resuelve el alias `@/` (src/) en los scripts que corren con Node: así reutilizan las reglas de `src/lib` tal
 * * cual las usa la app. Uso: `node --import ./scripts/alias.mjs scripts/<script>.ts`.
 */
import { existsSync } from "node:fs";
import { register } from "node:module";
import { fileURLToPath } from "node:url";
import { isMainThread } from "node:worker_threads";

const src = new URL("../src/", import.meta.url);

export async function resolve(specifier, context, nextResolve) {
  if (!specifier.startsWith("@/")) return nextResolve(specifier, context);
  const base = new URL(specifier.slice(2), src);
  const candidates = [`${base.href}.ts`, `${base.href}.tsx`, `${base.href}/index.ts`, base.href];
  const found = candidates.find((href) => existsSync(fileURLToPath(href)));
  return nextResolve(found ?? base.href, context);
}

// * Los hooks corren en su propio hilo, que vuelve a cargar este archivo: se registran solo desde el principal.
if (isMainThread) register(import.meta.url);
