import { randomBytes } from "node:crypto";

// 24 bytes aleatorios en base64url: 32 caracteres, imposible de adivinar.
export function tokenAleatorio(): string {
  return randomBytes(24).toString("base64url");
}
