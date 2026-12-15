import { randomBytes, randomInt, randomUUID } from "node:crypto";

// No 0/O or 1/I, so codes are easy to read aloud and type.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Unpredictable 6-character room code (crypto RNG, ~1 billion options). */
export function generateRoomCode(isTaken: (code: string) => boolean): string {
  for (;;) {
    let code = "";
    for (let i = 0; i < 6; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    if (!isTaken(code)) return code;
  }
}

export const newId = () => randomUUID();

/** Secret that proves a reconnecting client owns its player seat. */
export const newToken = () => randomBytes(24).toString("base64url");

export const pickRandom = <T>(items: readonly T[]): T => items[randomInt(items.length)];
