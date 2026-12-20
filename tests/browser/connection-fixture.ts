import type { Page } from "@playwright/test";
import { roomChannel } from "../../src/multiplayer/protocol";

type ConnectionLab = {
  peers: RTCPeerConnection[];
  silence: boolean;
  dropped: number;
};

type LabWindow = Window & { connectionLab?: ConnectionLab };

export async function observeConnections(page: Page, relay?: { servers?: RTCIceServer[] }) {
  await page.addInitScript(({ relay, roomChannel }) => {
    const lab: ConnectionLab = { peers: [], silence: false, dropped: 0 };
    (window as LabWindow).connectionLab = lab;
    const PeerConnection = window.RTCPeerConnection;
    window.RTCPeerConnection = new Proxy(PeerConnection, {
      construct(NativePeerConnection, args) {
        const config: RTCConfiguration | undefined = args[0];
        const connection = new NativePeerConnection(relay ? {
          ...config,
          iceTransportPolicy: "relay",
          iceServers: relay.servers ?? config?.iceServers,
        } : config);
        lab.peers.push(connection);
        return connection;
      },
    });

    const send = window.RTCDataChannel.prototype.send;
    window.RTCDataChannel.prototype.send = function(this: RTCDataChannel, data: unknown) {
      if (lab.silence && this.label === roomChannel) {
        lab.dropped++;
        return;
      }
      Reflect.apply(send, this, [data]);
    };
  }, { relay, roomChannel });
}

export async function selectedPaths(page: Page) {
  return page.evaluate(async () => {
    const paths: { local: string; remote: string; relayProtocol: string | null }[] = [];
    const peers = (window as LabWindow).connectionLab?.peers ?? [];
    for (const peer of peers) {
      const reports = await peer.getStats();
      for (const report of reports.values()) {
        if (report.type !== "transport" || !report.selectedCandidatePairId) continue;
        const pair = reports.get(report.selectedCandidatePairId);
        const local = pair && reports.get(pair.localCandidateId);
        const remote = pair && reports.get(pair.remoteCandidateId);
        if (!local?.candidateType || !remote?.candidateType) continue;
        paths.push({ local: local.candidateType, remote: remote.candidateType, relayProtocol: local.relayProtocol ?? null });
      }
    }
    return paths;
  });
}

export async function silenceGameTraffic(page: Page, silence: boolean) {
  await page.evaluate(silence => {
    const lab = (window as LabWindow).connectionLab;
    if (!lab) throw new Error("Connection diagnostics were not installed.");
    lab.silence = silence;
  }, silence);
}

export async function droppedGameMessages(page: Page) {
  return page.evaluate(() => (window as LabWindow).connectionLab?.dropped ?? 0);
}

export function isSignalingSocket(url: URL) {
  return url.pathname.endsWith("/peerjs") && url.searchParams.has("key") && url.searchParams.has("id");
}
