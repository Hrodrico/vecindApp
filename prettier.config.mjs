/**
 * Formato del código (Prettier): lo aplica `npm run format`, lo revisa el CI (`npm run format:check`)
 * y el editor al guardar. El resto de las opciones son las por defecto (comillas dobles, punto y coma,
 * comas al final), que ya son el estilo del proyecto.
 *
 * @type {import("prettier").Config & import("prettier-plugin-tailwindcss").PluginOptions}
 */
const config = {
  // * 120: calza con casi todo el código y deja legibles las clases de Tailwind.
  printWidth: 120,
  // * Ordena las clases de Tailwind en el orden oficial. Con Tailwind 4 lee los tokens del tema desde el CSS.
  plugins: ["prettier-plugin-tailwindcss"],
  tailwindStylesheet: "./src/app/globals.css",
};

export default config;
