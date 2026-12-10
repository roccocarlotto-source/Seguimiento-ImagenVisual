// Esqueleto que aparece al instante al cambiar de sección del panel,
// mientras el servidor trae los datos.
export default function Cargando() {
  return (
    <div aria-busy="true" aria-label="Cargando">
      <p className="cargando-txt"><span className="rueda oscura" aria-hidden="true" />Cargando…</p>
      <div className="esq esq-titulo" />
      <div className="esq esq-linea" style={{ width: "40%" }} />
      <div className="cifras" style={{ marginTop: 22 }}>
        {[0, 1, 2, 3].map((i) => <div key={i} className="esq esq-cifra" />)}
      </div>
      {[0, 1].map((i) => (
        <div key={i} className="caja">
          <div className="esq esq-linea" style={{ width: "30%", height: 18 }} />
          <div className="esq esq-linea" />
          <div className="esq esq-linea" style={{ width: "85%" }} />
          <div className="esq esq-linea" style={{ width: "70%" }} />
        </div>
      ))}
    </div>
  );
}
