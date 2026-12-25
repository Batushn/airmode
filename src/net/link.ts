// A direct connection between two browsers: one channel where everything arrives in order, one for flight data where a late packet is worth nothing.
export interface Link {
  send(message: object): void;
  sendFast(data: Uint8Array<ArrayBuffer>): void;
  onMessage: (message: unknown) => void;
  onFast: (data: Uint8Array) => void;
  /** Called once, whoever closed it. */
  onClose: () => void;
  close(): void;
  /** Bytes that wait to be sent. */
  readonly waiting: number;
  /** From here on messages are delivered, also those that came before. */
  listen(): void;
}

/** They only tell a browser its own address on the internet. Without a relay for the traffic itself (TURN) some mobile networks stay out of reach. */
const ICE: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
/** Longest wait for the own addresses, ms. Network cards that lead nowhere would hold it up for much longer. */
const GATHER = 2500;
const MAX_MESSAGE = 65_536;
const MAX_FAST = 1200;

export class RtcLink implements Link {
  private readonly pc = new RTCPeerConnection({ iceServers: ICE });
  private readonly steady = this.pc.createDataChannel('steady', { negotiated: true, id: 0 });
  private readonly fast = this.pc.createDataChannel('fast', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
  /** Resolves when messages can flow, rejects when the two cannot reach each other. */
  readonly ready: Promise<void>;
  onMessage: (message: unknown) => void = () => {};
  onFast: (data: Uint8Array) => void = () => {};
  onClose: () => void = () => {};
  private done = false;
  private up = false;
  private fail: (e: Error) => void = () => {};
  /** Said before anybody listened. */
  private early: unknown[] | null = [];

  constructor() {
    this.fast.binaryType = 'arraybuffer';
    this.ready = new Promise((resolve, reject) => {
      this.fail = reject;
      this.steady.onopen = () => { this.up = true; resolve(); };
    });
    this.ready.catch(() => {});
    this.steady.onmessage = (e) => {
      if (typeof e.data !== 'string' || e.data.length > MAX_MESSAGE) return;
      let m: unknown;
      try { m = JSON.parse(e.data); } catch { return; }
      if (this.early) this.early.push(m); else this.onMessage(m);
    };
    this.fast.onmessage = (e) => { if (e.data instanceof ArrayBuffer && e.data.byteLength <= MAX_FAST) this.onFast(new Uint8Array(e.data)); };
    this.steady.onclose = () => this.close();
    this.pc.onconnectionstatechange = () => { const s = this.pc.connectionState; if (s === 'failed' || s === 'closed') this.close(); };
  }
  listen(): void { const { early } = this; this.early = null; for (const m of early ?? []) this.onMessage(m); }

  private async own(): Promise<string> {
    const { pc } = this;
    if (pc.iceGatheringState !== 'complete') await new Promise<void>((r) => {
      const t = setTimeout(r, GATHER);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } });
    });
    return pc.localDescription!.sdp;
  }
  async offer(): Promise<string> { await this.pc.setLocalDescription(await this.pc.createOffer()); return this.own(); }
  async answer(offer: string): Promise<string> {
    await this.pc.setRemoteDescription({ type: 'offer', sdp: offer });
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    return this.own();
  }
  async accept(answer: string): Promise<void> { await this.pc.setRemoteDescription({ type: 'answer', sdp: answer }); }

  get waiting(): number { return this.steady.bufferedAmount; }
  send(message: object): void { if (this.steady.readyState === 'open') try { this.steady.send(JSON.stringify(message)); } catch (e) { console.warn('message lost', e); } }
  sendFast(data: Uint8Array<ArrayBuffer>): void { if (this.fast.readyState === 'open' && this.fast.bufferedAmount < 16_384) try { this.fast.send(data); } catch { /* the next one is on its way */ } }
  close(): void {
    if (this.done) return;
    this.done = true;
    this.pc.close();
    if (this.up) this.onClose(); else this.fail(new Error('no direct connection'));
  }
}
