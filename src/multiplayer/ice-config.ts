function isIceServer(value: unknown): value is RTCIceServer {
  if (typeof value !== "object" || value === null || !("urls" in value)) return false;

  const urls: unknown = typeof value.urls === "string" ? [value.urls] : value.urls;
  if (!Array.isArray(urls) || urls.length === 0 || !urls.every(url => typeof url === "string" && /^(stuns?|turns?):\S+$/.test(url))) return false;
  if ("username" in value && typeof value.username !== "string") return false;
  if ("credential" in value && typeof value.credential !== "string") return false;

  const requiresCredential = urls.some(url => /^turns?:/.test(url));
  return !requiresCredential || ("username" in value && Boolean(value.username) && "credential" in value && Boolean(value.credential));
}

export function readIceServers(value: unknown): RTCIceServer[] | undefined {
  if (typeof value !== "object" || value === null || !("iceServers" in value)) return undefined;
  const { iceServers } = value;
  return Array.isArray(iceServers) && iceServers.length && iceServers.every(isIceServer) ? iceServers : undefined;
}

export async function loadIceServers(signal: AbortSignal): Promise<RTCIceServer[] | undefined> {
  const endpoint = process.env.NEXT_PUBLIC_ICE_CONFIG_URL;
  if (!endpoint || signal.aborted) return undefined;

  try {
    const response = await fetch(endpoint, {
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
    });
    return response.ok ? readIceServers(await response.json()) : undefined;
  } catch {
    return undefined;
  }
}
