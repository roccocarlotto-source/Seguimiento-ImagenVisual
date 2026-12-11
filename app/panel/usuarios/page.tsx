import { db } from "@/lib/db";
import { requerirUsuario } from "@/lib/usuarios";
import { activarUsuarioAccion, cambiarClaveAccion, crearUsuarioAccion, editarUsuarioAccion, rolUsuarioAccion } from "../acciones";
import { env } from "@/lib/env";
import { Aviso } from "../ui";
import { Boton } from "@/app/Boton";

export default async function Usuarios({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const [sp, yo] = await Promise.all([searchParams, requerirUsuario()]);
  const usuarios = yo.esAdmin
    ? await db.usuario.findMany({ orderBy: [{ activo: "desc" }, { nombre: "asc" }], include: { _count: { select: { envios: true } } } })
    : [];

  const dominio = env.mailDominioUsuarios;
  const saleDeSuCasilla = (email: string) => email.toLowerCase().endsWith("@" + dominio);
  return (
    <>
      <h1>Usuarios</h1>
      <p className="sub">Cada persona entra con su usuario. Así en el historial queda quién mandó cada pedido de reseña.</p>
      <Aviso sp={sp} />

      <section className="caja">
        <h2>Tu contraseña</h2>
        <p className="ayuda" style={{ marginTop: 0 }}>Entrás como <b>{yo.usuario}</b>{yo.esAdmin ? " (administrador)" : ""}. Tus pedidos de reseña por mail salen desde <b>{yo.email}</b>{saleDeSuCasilla(yo.email) ? "" : " (como respuesta: el mail sale desde la dirección general)"}.</p>
        <form action={cambiarClaveAccion} className="grid2" style={{ alignItems: "end" }}>
          <label>Contraseña actual<input type="password" name="actual" required autoComplete="current-password" /></label>
          <label>Contraseña nueva (mínimo 8)<input type="password" name="clave" required minLength={8} autoComplete="new-password" /></label>
          <div><Boton>Cambiar contraseña</Boton></div>
        </form>
      </section>

      {yo.esAdmin && (
        <>
          <section className="caja">
            <h2>Crear usuario</h2>
            <form action={crearUsuarioAccion} style={{ display: "grid", gap: 14 }}>
              <div className="grid2">
                <label>Nombre<input type="text" name="nombre" required placeholder="Mariana" /></label>
                <label>Usuario (para entrar)<input type="text" name="usuario" required placeholder="mariana" autoComplete="off" autoCapitalize="none" /></label>
                <label>Mail<input type="email" name="email" required placeholder={`mariana@${dominio}`} autoComplete="off" />
                  <span className="ayuda">Sus pedidos de reseña salen desde esta casilla. Tiene que ser @{dominio}; si es de otro lado, salen desde la dirección general y las respuestas le llegan a esta.</span></label>
                <label>Contraseña inicial (mínimo 8)<input type="text" name="clave" required minLength={8} autoComplete="off" />
                  <span className="ayuda">Pasásela a esa persona; después la puede cambiar acá mismo.</span></label>
                <fieldset>
                  <legend>¿Administrador?</legend>
                  <div className="fila">
                    <label className="op"><input type="radio" name="esAdmin" value="no" defaultChecked />No</label>
                    <label className="op"><input type="radio" name="esAdmin" value="si" />Sí</label>
                  </div>
                  <p className="ayuda" style={{ margin: "4px 0 0" }}>Un administrador además puede crear y desactivar usuarios.</p>
                </fieldset>
              </div>
              <div><Boton className="btn pri" espera="Creando…">Crear usuario</Boton></div>
            </form>
          </section>

          <section className="caja">
            <h2>Todos los usuarios</h2>
            <div className="tabla"><table className="usuarios">
              <thead><tr><th>Nombre</th><th>Usuario</th><th>Mail</th><th>Rol</th><th>Pedidos mandados</th><th></th></tr></thead>
              <tbody>{usuarios.map((u) => (
                <tr key={u.id} style={u.activo ? undefined : { opacity: 0.55 }}>
                  <td>{u.nombre}{u.id === yo.id && <span className="ayuda"> (vos)</span>}</td>
                  <td>{u.usuario}</td>
                  <td>{u.email}{!saleDeSuCasilla(u.email) && <><br /><span className="ayuda">sale desde la dirección general</span></>}</td>
                  <td>{!u.activo ? <span className="chip">Desactivado</span> : u.esAdmin ? <span className="chip rojo">Administrador</span> : "Usuario"}</td>
                  <td>{u._count.envios}</td>
                  <td>
                    <details>
                      <summary>Opciones</summary>
                      <div style={{ display: "grid", gap: 10, marginTop: 10, minWidth: 240 }}>
                        <form action={editarUsuarioAccion} style={{ display: "grid", gap: 6 }}>
                          <input type="hidden" name="id" value={u.id} />
                          <label>Nombre<input type="text" name="nombre" required defaultValue={u.nombre} /></label>
                          <label>Mail<input type="email" name="email" required defaultValue={u.email} /></label>
                          <div><Boton className="btn chico">Guardar</Boton></div>
                        </form>
                        {u.id !== yo.id && (<>
                          <form action={cambiarClaveAccion} style={{ display: "grid", gap: 6 }}>
                            <input type="hidden" name="id" value={u.id} />
                            <label>Contraseña nueva<input type="text" name="clave" required minLength={8} autoComplete="off" /></label>
                            <div><Boton className="btn chico">Cambiar</Boton></div>
                          </form>
                          {u.activo && (
                            <form action={rolUsuarioAccion}>
                              <input type="hidden" name="id" value={u.id} /><input type="hidden" name="esAdmin" value={u.esAdmin ? "no" : "si"} />
                              <Boton className="btn chico" espera="…">{u.esAdmin ? "Sacar administrador" : "Hacer administrador"}</Boton>
                            </form>
                          )}
                          <form action={activarUsuarioAccion}>
                            <input type="hidden" name="id" value={u.id} /><input type="hidden" name="activo" value={u.activo ? "no" : "si"} />
                            <Boton className={u.activo ? "btn chico peligro" : "btn chico"} espera="…">{u.activo ? "Desactivar" : "Reactivar"}</Boton>
                          </form>
                        </>)}
                      </div>
                    </details>
                  </td>
                </tr>
              ))}</tbody>
            </table></div>
            <p className="ayuda" style={{ marginBottom: 0 }}>Los usuarios no se borran: se desactivan, así el historial sigue diciendo quién mandó cada cosa.</p>
          </section>
        </>
      )}
    </>
  );
}
