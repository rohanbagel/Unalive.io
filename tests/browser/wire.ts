import type { Page } from "@playwright/test";
import type { ClientMessage, HostMessage } from "../../src/multiplayer/protocol";

type InstrumentedWindow = Window & { roomMessages?: (ClientMessage | HostMessage)[] };

export async function captureMessages(page: Page) {
  await page.addInitScript(() => {
    const messages: (ClientMessage | HostMessage)[] = [];
    (window as InstrumentedWindow).roomMessages = messages;
    const send = RTCDataChannel.prototype.send;
    RTCDataChannel.prototype.send = function(this: RTCDataChannel, payload: unknown) {
      if (this.label === "unalive-room-v1" && typeof payload === "string") messages.push(JSON.parse(payload));
      Reflect.apply(send, this, [payload]);
    };
  });
}

export async function roomMessages(page: Page) {
  return page.evaluate(() => (window as InstrumentedWindow).roomMessages ?? []);
}
