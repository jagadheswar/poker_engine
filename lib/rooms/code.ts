/**
 * Short, human-friendly room codes. The alphabet drops 0/O and 1/I so codes
 * are easy to read aloud and type. Uses Web Crypto, so it runs in browsers,
 * Node and edge runtimes alike.
 */

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;
const CODE_PATTERN = new RegExp(`^[${ALPHABET}]{${CODE_LENGTH}}$`);

export function generateRoomCode(): string {
  const bytes = new Uint8Array(CODE_LENGTH);
  crypto.getRandomValues(bytes);
  let code = "";
  for (const byte of bytes) code += ALPHABET[byte % ALPHABET.length];
  return code;
}

export function isValidRoomCode(code: string): boolean {
  return typeof code === "string" && CODE_PATTERN.test(code);
}
