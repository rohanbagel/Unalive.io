import { readIceServers } from "./ice-servers";

const requestTimeoutMs = 4000;

export async function loadIceServers(signal: AbortSignal): Promise<RTCIceServer[] | undefined> {
  if (signal.aborted) return undefined;
  const externalEndpoint = process.env.NEXT_PUBLIC_ICE_CONFIG_URL;
  if (!externalEndpoint && process.env.NODE_ENV !== "production") return undefined;

  const controller = new AbortController();
  const cancel = () => controller.abort();
  const timeout = setTimeout(cancel, requestTimeoutMs);
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const response = await fetch(externalEndpoint || "/api/ice-config", {
      ...(externalEndpoint ? {} : { method: "POST", headers: { "X-Unalive-ICE": "1" }, credentials: "same-origin", redirect: "error" }),
      cache: "no-store",
      signal: controller.signal,
    });
    return response.ok ? readIceServers(await response.json()) : undefined;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", cancel);
  }
}
