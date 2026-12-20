import { hasTurnServer, readIceServers } from "../multiplayer/ice-servers";

const cloudflareApi = "https://rtc.live.cloudflare.com/v1/turn/keys";
const credentialLifetimeSeconds = 7200;
const providerTimeoutMs = 2500;

const noStore = {
  "Cache-Control": "private, no-store",
  "CDN-Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

export async function issueIceConfig(
  request: Request,
  env: Record<string, string | undefined> = process.env,
  fetchCredentials = fetch,
) {
  const site = request.headers.get("sec-fetch-site");
  if (request.headers.get("x-unalive-ice") !== "1" || (site && site !== "same-origin")) {
    return Response.json({ error: "Request must come from the game." }, { status: 403, headers: noStore });
  }

  const keyId = env.CLOUDFLARE_TURN_KEY_ID?.trim();
  const secret = env.CLOUDFLARE_TURN_KEY_SECRET?.trim();
  if (!keyId || !secret) {
    return Response.json({ error: "Managed relay is unavailable." }, { status: 503, headers: noStore });
  }

  try {
    const response = await fetchCredentials(`${cloudflareApi}/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: credentialLifetimeSeconds }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(providerTimeoutMs)]),
    });

    if (response.ok) {
      const iceServers = readIceServers(await response.json());
      if (iceServers && hasTurnServer(iceServers)) {
        const browserServers = iceServers.map(({ urls, username, credential }) => ({ urls, username, credential }));
        return Response.json({ iceServers: browserServers }, { headers: noStore });
      }
      console.warn("TURN provider did not return usable ICE servers.");
    } else {
      console.warn("TURN provider refused credential issuance.", response.status);
    }
  } catch {
    if (!request.signal.aborted) console.warn("Could not reach the TURN credential provider.");
  }

  return Response.json({ error: "Managed relay is temporarily unavailable." }, { status: 502, headers: noStore });
}
