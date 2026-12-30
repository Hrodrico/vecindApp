/** Etiqueta de un campo que se puede dejar vacío. */
export const optional = (text: string) => (
  <>
    {text} <span className="font-normal text-muted">(opcional)</span>
  </>
);
