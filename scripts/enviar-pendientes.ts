// Manda los mails programados que ya vencieron. Alternativa al cron por HTTP:
// npm run enviar
import { procesarMails } from "../lib/pedidos";
import { db } from "../lib/db";

procesarMails()
  .then((r) => console.log(r))
  .finally(() => db.$disconnect());
