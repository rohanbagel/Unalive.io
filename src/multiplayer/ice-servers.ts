const turnScheme = /^turns?:/;

function isIceServer(value: unknown): value is RTCIceServer {
  if (typeof value !== "object" || value === null || !("urls" in value)) return false;

  const urls: unknown = typeof value.urls === "string" ? [value.urls] : value.urls;
  if (!Array.isArray(urls) || urls.length === 0 || !urls.every(url => typeof url === "string" && /^(stuns?|turns?):\S+$/.test(url))) return false;
  if ("username" in value && typeof value.username !== "string") return false;
  if ("credential" in value && typeof value.credential !== "string") return false;

  const requiresCredential = urls.some(url => turnScheme.test(url));
  return !requiresCredential || ("username" in value && Boolean(value.username) && "credential" in value && Boolean(value.credential));
}

export function readIceServers(value: unknown): RTCIceServer[] | undefined {
  if (typeof value !== "object" || value === null || !("iceServers" in value)) return undefined;
  const { iceServers } = value;
  if (!Array.isArray(iceServers) || iceServers.length === 0 || !iceServers.every(isIceServer)) return undefined;
  return iceServers;
}

export function hasTurnServer(servers: RTCIceServer[]) {
  return servers.some(({ urls }) => typeof urls === "string" ? turnScheme.test(urls) : urls.some(url => turnScheme.test(url)));
}
