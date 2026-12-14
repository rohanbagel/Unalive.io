const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const codeLength = 8;
const codePattern = new RegExp(`^[${alphabet}]{${codeLength}}$`);

export function createRoomCode(bytes = crypto.getRandomValues(new Uint8Array(codeLength))) {
  return Array.from(bytes.slice(0, codeLength), value => alphabet[value % alphabet.length]).join("");
}

export function readRoomCode(value: string) {
  let code = value.trim();
  if (/^https?:\/\//i.test(code)) {
    try {
      code = new URL(code).searchParams.get("room") ?? "";
    } catch {
      return null;
    }
  }
  code = code.toUpperCase().replace(/[\s-]/g, "");
  return codePattern.test(code) ? code : null;
}

export function roomPeerId(code: string) {
  return `unalive-room-v1-${code}`;
}

export function inviteUrl(origin: string, code: string) {
  const url = new URL("/", origin);
  url.searchParams.set("room", code);
  return url.toString();
}
