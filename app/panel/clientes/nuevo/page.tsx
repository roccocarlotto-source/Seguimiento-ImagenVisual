import { FormNuevo } from "./FormNuevo";

export default function Nuevo() {
  return (
    <>
      <h1>Nuevo cliente</h1>
      <p className="sub">Cargá sus datos. Después, en su ficha, le pedís la reseña por mail o WhatsApp con un botón.</p>
      <FormNuevo />
    </>
  );
}
