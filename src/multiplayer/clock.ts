type Sample = { rtt: number; offset: number };

export class RoomClock {
  private samples: Sample[] = [];
  private offset: number | undefined;

  sample(sent: number, received: number, host: number) {
    const rtt = received - sent;
    if (rtt < 0 || rtt > 2000) return;
    this.samples.push({ rtt, offset: host - (sent + rtt / 2) });
    if (this.samples.length > 7) this.samples.shift();

    const best = this.samples.reduce((best, candidate) => candidate.rtt < best.rtt ? candidate : best);
    this.offset = this.offset === undefined ? best.offset : this.offset * 0.7 + best.offset * 0.3;
  }

  transit(hostSentAt: number, receivedAt: number) {
    return this.offset === undefined ? 0 : Math.max(0, Math.min(receivedAt + this.offset - hostSentAt, 1000));
  }
}
