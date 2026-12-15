// Copia a public/emoji los datos de los emojis en español (nombres y palabras para buscarlos) que usa el selector
// del texto con formato, para servirlos desde la propia app y no desde una CDN (la CSP solo permite el propio
// dominio). Se ejecuta antes de `dev` y `build`; el resultado no se versiona: sale de node_modules.
import { copyFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const data = dirname(require.resolve("emojibase-data/package.json"));
const output = join(process.cwd(), "public", "emoji", "es");
const files = ["data.json", "messages.json"];

await mkdir(output, { recursive: true });
await Promise.all(files.map((name) => copyFile(join(data, "es", name), join(output, name))));
console.log(`Emojis: ${files.length} archivos copiados a public/emoji/es.`);
