import { LeafDecoration } from "@/components/brand/LeafDecoration";
import { ProductFooter } from "../product-footer";

/** Las pantallas de ingreso: las hojas de fondo, el contenido centrado y, al final, el derecho de autor del producto. */
export default function LoginLayout({ children }: LayoutProps<"/ingresar">) {
  return (
    <>
      <LeafDecoration />
      {children}
      <ProductFooter />
    </>
  );
}
