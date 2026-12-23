/**
 * * `npm run dev:local`: la app en desarrollo contra Supabase local, con las claves que entrega `supabase status` en
 * * cada arranque (ningún archivo las guarda). `npm run dev` sigue en modo demo.
 */
import { spawn } from "node:child_process";
import { localAppEnv } from "./supabase-local.mjs";

let env;
try {
  env = localAppEnv();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  console.error("¿Está corriendo Supabase local? Inicia con: supabase start");
  process.exit(1);
}
console.log("App contra Supabase local. Los códigos de ingreso llegan a Mailpit: http://127.0.0.1:54324");
const next = spawn("node_modules/.bin/next", ["dev", ...process.argv.slice(2)], {
  env: { ...process.env, ...env },
  stdio: "inherit",
});
next.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => next.kill(signal));
