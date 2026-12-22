import { cacheLife } from "next/cache";
import { localDate } from "@/lib/datetime";
import { PRODUCT_NAME } from "@/lib/product";
import { site } from "@/lib/site";
import { LeafDecoration } from "@/components/auth/LeafDecoration";
import { ProductCopyright } from "@/components/brand/ProductCopyright";

/**
 * * El año del pie, en la zona del condominio. Con "use cache" la página sigue prerenderizada: el año se
 * * recalcula una vez al día y cambia solo con el año nuevo, sin generar la página en cada visita.
 */
async function currentYear(): Promise<number> {
  "use cache";
  cacheLife("days");
  return Number(localDate(new Date(), site.timeZone).slice(0, 4));
}

/** Las pantallas de ingreso: las hojas de fondo, el contenido centrado y, al final, el derecho de autor del producto. */
export default async function LoginLayout({ children }: LayoutProps<"/ingresar">) {
  return (
    <>
      <LeafDecoration />
      {children}
      <ProductCopyright name={PRODUCT_NAME} year={await currentYear()} />
    </>
  );
}
