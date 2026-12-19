import { describe, expect, it } from "vitest";
import { completar, variablesDesconocidas } from "@/lib/plantilla";
import { normalizarTelefono, mostrarTelefono } from "@/lib/telefono";
import { dentroDeHorario } from "@/lib/horario";
import { claveDeInstalacionCorrecta, crearSesion, sesionValida } from "@/lib/sesion";
import { validarCliente } from "@/lib/pedidos";
import { validarResena, nombrePublico } from "@/lib/resenas";

describe("plantillas", () => {
  it("completa las variables y deja las desconocidas a la vista", () => {
    expect(completar("Hola {nombre}, mirá {link} {otra}", { nombre: "Ana", link: "https://x" })).toBe("Hola Ana, mirá https://x {otra}");
    expect(variablesDesconocidas("{nombre} {link} {nombr}")).toEqual(["nombr"]);
  });
});

describe("teléfonos", () => {
  it.each([
    ["099 123 456", "59899123456"],
    ["99123456", "59899123456"],
    ["+598 99 123 456", "59899123456"],
    ["0059899123456", "59899123456"],
    ["+54 9 11 2345 6789", "5491123456789"],
  ])("%s → %s", (e, s) => expect(normalizarTelefono(e)).toBe(s));
  it.each(["2202 5656", "", "abc", "+598 2202 5656", null])("%s no sirve para WhatsApp", (e) => expect(normalizarTelefono(e)).toBeNull());
  it("se muestra en formato local", () => expect(mostrarTelefono("59899123456")).toBe("099 123 456"));
});

describe("horario (Montevideo, UTC-3)", () => {
  it("respeta el inicio incluido y el fin excluido", () => {
    expect(dentroDeHorario(new Date("2026-12-08T12:00:00Z"), 9, 20)).toBe(true); // 9:00
    expect(dentroDeHorario(new Date("2026-12-08T11:59:00Z"), 9, 20)).toBe(false); // 8:59
    expect(dentroDeHorario(new Date("2026-12-08T23:00:00Z"), 9, 20)).toBe(false); // 20:00
  });
});

describe("sesión", () => {
  it("guarda usuario y versión, acepta su firma y rechaza una alterada, cambiada o vencida", async () => {
    const t0 = Date.now();
    const s = await crearSesion({ uid: "usr1", ver: 3 }, t0);
    expect(await sesionValida(s.valor, t0)).toEqual({ uid: "usr1", ver: 3, inicio: t0 });
    expect(await sesionValida(s.valor.replace(/.$/, (c) => (c === "0" ? "1" : "0")), t0)).toBeNull();
    expect(await sesionValida(s.valor.replace(/^usr1/, "usr2"), t0)).toBeNull(); // no se puede cambiar de usuario
    expect(await sesionValida(s.valor.replace(/^usr1\.3\./, "usr1.2."), t0)).toBeNull(); // ni volver a una versión vieja
    const [u, v, ini, , firma] = s.valor.split(".");
    expect(await sesionValida(`${u}.${v}.${ini}.${t0 + 1e6}.${firma}`, t0)).toBeNull(); // ni estirar el vencimiento
    expect(await sesionValida(s.valor, t0 + 29 * 60e3)).not.toBeNull();
    expect(await sesionValida(s.valor, t0 + 31 * 60e3)).toBeNull(); // 30 min sin uso
    expect(await sesionValida(undefined)).toBeNull();
    expect(await sesionValida("usr1.1234.abcd")).toBeNull(); // formato viejo
  });
  it("renovándola sin parar, igual vence a las 12 horas de haber entrado", async () => {
    const t0 = Date.now();
    let s = await crearSesion({ uid: "usr1", ver: 0 }, t0);
    for (let t = t0 + 20 * 60e3; t < t0 + 11.9 * 3600e3; t += 20 * 60e3) {
      const d = await sesionValida(s.valor, t);
      expect(d).not.toBeNull();
      s = await crearSesion(d!, t); // lo que hace el middleware en cada visita
    }
    expect(await sesionValida(s.valor, t0 + 12 * 3600e3 + 1000)).toBeNull();
  });
  it("compara la clave de instalación", () => {
    expect(claveDeInstalacionCorrecta(process.env.ADMIN_PASSWORD!)).toBe(true);
    expect(claveDeInstalacionCorrecta("otra")).toBe(false);
  });
});

describe("validaciones", () => {
  it("cliente", () => {
    expect(validarCliente({ nombre: "", apellido: "P", aceptaWhatsapp: false })).toHaveLength(2);
    expect(validarCliente({ nombre: "A", apellido: "P", telefono: "2202 5656", aceptaWhatsapp: true })[0]).toMatch(/celular/);
    expect(validarCliente({ nombre: "A", apellido: "P", telefono: "2202 5656", email: "a@x.com", aceptaWhatsapp: true })[0]).toMatch(/fijo/); // un fijo no se carga como celular
  });
  it("reseña", () => {
    expect(validarResena({ anonimo: false, estrellas: 0 })).toBeTruthy();
    expect(validarResena({ anonimo: false, estrellas: 2.5 })).toBeTruthy();
    expect(validarResena({ anonimo: false, estrellas: 5, comentario: "x".repeat(1001) })).toBeTruthy();
    expect(validarResena({ anonimo: true, estrellas: 4 })).toBeNull();
    expect(nombrePublico("Ana", "pérez")).toBe("Ana P.");
  });
});

describe("redirección después de entrar", () => {
  it("acepta solo rutas internas", async () => {
    const { destinoSeguro } = await import("@/lib/destino");
    expect(destinoSeguro("/panel/clientes")).toBe("/panel/clientes");
    expect(destinoSeguro("/panel?x=1&y=%20")).toBe("/panel?x=1&y=%20");
    for (const malo of ["//evil.example", "/\\evil.example", "/\\/evil.example", "https://evil.example", "/panel\nx", " /panel", "javascript:alert(1)", ""])
      expect(destinoSeguro(malo)).toBe("/panel");
  });
});

describe("avisos firmados", () => {
  it("muestra solo avisos que firmó la app", async () => {
    const { conAviso, avisoValido } = await import("@/lib/aviso");
    const url = new URL("http://x" + conAviso("/panel", "error", "Ese cliente no existe."));
    expect(avisoValido("error", url.searchParams.get("error")!, url.searchParams.get("f")!)).toBe("Ese cliente no existe.");
    expect(avisoValido("error", "Llamá al 099 000 000", url.searchParams.get("f")!)).toBeNull(); // texto cambiado
    expect(avisoValido("ok", url.searchParams.get("error")!, url.searchParams.get("f")!)).toBeNull(); // otro tipo
    expect(avisoValido("error", "Llamá al 099 000 000", undefined)).toBeNull(); // sin firma
  });
});
