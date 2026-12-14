export const maxPlayers = 8;
export const maxNameLength = 20;

export function limitPlayerName(value: string) {
  return Array.from(value).slice(0, maxNameLength).join("");
}

export function playerName(value: string) {
  const cleaned = value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, "").trim();
  return limitPlayerName(cleaned).trimEnd() || "Player";
}
