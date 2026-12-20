import type { Page } from "@playwright/test";
import type { ClientMessage, HostMessage } from "../../src/multiplayer/protocol";

type AddressedFrame = { viewer: number | null; message: Extract<HostMessage, { type: "frame" }> };
type InstrumentedWindow = Window & { roomMessages?: (ClientMessage | HostMessage)[]; addressedFrames?: AddressedFrame[] };

export async function captureMessages(page: Page) {
  await page.addInitScript(() => {
    const messages: (ClientMessage | HostMessage)[] = [];
    const frames: AddressedFrame[] = [];
    const viewers = new WeakMap<RTCDataChannel, number | null>();
    (window as InstrumentedWindow).roomMessages = messages;
    (window as InstrumentedWindow).addressedFrames = frames;
    const send = RTCDataChannel.prototype.send;
    RTCDataChannel.prototype.send = function(this: RTCDataChannel, payload: unknown) {
      if (this.label === "unalive-room-v1" && typeof payload === "string") {
        const message: ClientMessage | HostMessage = JSON.parse(payload);
        messages.push(message);
        if (message.type === "welcome") viewers.set(this, message.playerId);
        const viewer = viewers.get(this);
        if (viewer !== undefined && message.type === "frame") frames.push({ viewer, message });
      }
      Reflect.apply(send, this, [payload]);
    };
  });
}

export async function roomMessages(page: Page) {
  return page.evaluate(() => (window as InstrumentedWindow).roomMessages ?? []);
}

export async function addressedFrames(page: Page) {
  return page.evaluate(() => (window as InstrumentedWindow).addressedFrames ?? []);
}
