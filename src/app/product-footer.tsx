import { cacheLife } from "next/cache";
import { localDate } from "@/lib/datetime";
import { PRODUCT_NAME, productYear } from "@/lib/product";
import { site } from "@/lib/site";
import { ProductCopyright } from "@/components/brand/ProductCopyright";

/**
 * * El año del pie, en la zona del condominio. Con "use cache" la página sigue prerenderizada: el año se
 * * recalcula una vez al día y cambia solo con el año nuevo, sin generar la página en cada visita.
 */
async function currentYear(): Promise<number> {
  "use cache";
  cacheLife("days");
  return productYear(localDate(new Date(), site.timeZone));
}

/** "© 2027 Comunitara": el pie de las páginas sin menú (el ingreso y el aviso de privacidad). */
export async function ProductFooter() {
  return <ProductCopyright name={PRODUCT_NAME} year={await currentYear()} />;
}
