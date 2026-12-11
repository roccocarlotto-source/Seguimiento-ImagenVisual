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
  it("guarda el usuario, acepta su firma y rechaza una alterada, cambiada de usuario o vencida", async () => {
    const s = await crearSesion("usr1");
    expect(await sesionValida(s.valor)).toBe("usr1");
    expect(await sesionValida(s.valor.replace(/.$/, (c) => (c === "0" ? "1" : "0")))).toBeNull();
    expect(await sesionValida(s.valor.replace(/^usr1/, "usr2"))).toBeNull(); // no se puede cambiar de usuario
    const [u, , firma] = s.valor.split(".");
    expect(await sesionValida(`${u}.${Date.now() + 1e6}.${firma}`)).toBeNull(); // ni estirar el vencimiento
    expect(await sesionValida(s.valor, Date.now() + 29 * 60e3)).toBe("usr1");
    expect(await sesionValida(s.valor, Date.now() + 31 * 60e3)).toBeNull(); // 30 min sin uso
    expect(await sesionValida(undefined)).toBeNull();
    expect(await sesionValida("1234.abcd")).toBeNull(); // formato viejo, sin usuario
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
