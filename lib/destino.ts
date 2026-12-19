// Adónde volver después de entrar: solo rutas internas simples. Se rechaza "//",
// la barra invertida ("/\\otro-sitio" los navegadores lo leen como otro sitio) y
// cualquier carácter raro.
export const destinoSeguro = (v: string) => (/^\/(?![\/\\])[A-Za-z0-9\-._~\/?=&%]*$/.test(v) ? v : "/panel");
