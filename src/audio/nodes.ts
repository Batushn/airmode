// The synthesizers as audio nodes. Normally AudioWorklets whose module is assembled from the functions themselves: no extra file, so it works
// under every base path. Without worklets (plain http in the local network, very old browsers) the same code runs in a ScriptProcessorNode.
import { AMBIENCES, makeAmbienceSynth, type AmbienceSynth } from './ambience-dsp';
import { makeRotorSynth, ROTOR_DEFAULTS, ROTOR_PARAMS, type RotorSpec, type RotorSynth } from './rotor-dsp';

export interface SynthNodes {
  motors: AudioNode;
  wind: AudioNode;
  ambience: AudioNode;
  limiter: AudioNode;
  worklet: boolean;
  /** Values in the order of ROTOR_PARAMS. */
  setRotor(values: Float32Array): void;
  setSpec(s: RotorSpec): void;
  setAmbience(levels: number[]): void;
}

declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor { readonly port: MessagePort }

/** Body of the worklet module. Becomes source code, see workletSource(): only its arguments and the worklet globals exist in there. */
function register(rotor: typeof makeRotorSynth, ambience: typeof makeAmbienceSynth, params: readonly { name: string; defaultValue: number }[]): void {
  registerProcessor('airmode-rotor', class extends AudioWorkletProcessor {
    static get parameterDescriptors(): object[] { return params.map((p) => ({ ...p, automationRate: 'k-rate' })); }
    synth = rotor(sampleRate, 7);
    names = params.map((p) => p.name);
    constructor() { super(); this.port.onmessage = (e: MessageEvent<RotorSpec>) => this.synth.setSpec(e.data); }
    process(_in: unknown, out: Float32Array[][], p: Record<string, Float32Array>): boolean {
      const t = this.synth.target;
      for (let i = 0; i < t.length; i++) t[i] = p[this.names[i]][0];
      this.synth.process(out[0][0], out[0][1], out[1][0], out[1][1], out[0][0].length);
      return true;
    }
  });
  registerProcessor('airmode-ambience', class extends AudioWorkletProcessor {
    synth = ambience(sampleRate, 1 + Math.floor(Math.random() * 1e6));
    constructor() { super(); this.port.onmessage = (e: MessageEvent<number[]>) => this.synth.setLevels(e.data); }
    process(_in: unknown, out: Float32Array[][]): boolean { this.synth.process(out[0][0], out[0][1], out[0][0].length); return true; }
  });
  // Peak limiter with 2 ms look-ahead: the gain is already down when the peak arrives, so nothing clips and nothing pumps audibly.
  registerProcessor('airmode-limiter', class extends AudioWorkletProcessor {
    size = Math.round(sampleRate * 0.002);
    line = [new Float32Array(this.size), new Float32Array(this.size)];
    pos = 0; gain = 1; hold = 0; want = 1;
    process(input: Float32Array[][], out: Float32Array[][]): boolean {
      const [l, r] = out[0], a = input[0]?.[0], b = input[0]?.[1] ?? a, [la, lb] = this.line;
      const attack = 1 - Math.exp(-5 / this.size), release = 1 - Math.exp(-1 / (sampleRate * 0.16)), top = 0.93;
      for (let i = 0; i < l.length; i++) {
        const x = a ? a[i] : 0, y = b ? b[i] : 0, m = Math.max(Math.abs(x), Math.abs(y));
        const need = m > top ? top / m : 1;
        if (need <= this.want) { this.want = need; this.hold = this.size; } else if (this.hold > 0) this.hold--; else this.want = Math.min(1, this.want + (need - this.want) * 0.02);
        this.gain += (this.want - this.gain) * (this.want < this.gain ? attack : release);
        // The smoothed gain may be a hair late on a step, the clamp catches that.
        l[i] = Math.max(-1, Math.min(1, la[this.pos] * this.gain));
        r[i] = Math.max(-1, Math.min(1, lb[this.pos] * this.gain));
        la[this.pos] = x; lb[this.pos] = y;
        this.pos = (this.pos + 1) % this.size;
      }
      return true;
    }
  });
}

export function workletSource(): string {
  const params = ROTOR_PARAMS.map((name) => ({ name, defaultValue: ROTOR_DEFAULTS[name] }));
  return `(${register.toString()})(${makeRotorSynth.toString()},${makeAmbienceSynth.toString()},${JSON.stringify(params)});`;
}

async function worklets(ctx: BaseAudioContext): Promise<SynthNodes> {
  const url = URL.createObjectURL(new Blob([workletSource()], { type: 'text/javascript' }));
  try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
  const rotor = new AudioWorkletNode(ctx, 'airmode-rotor', { numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [2, 2] });
  const ambience = new AudioWorkletNode(ctx, 'airmode-ambience', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
  const limiter = new AudioWorkletNode(ctx, 'airmode-limiter', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' });
  const params = ROTOR_PARAMS.map((n) => (rotor.parameters as unknown as Map<string, AudioParam>).get(n)!);
  const motors = ctx.createGain(), wind = ctx.createGain();
  rotor.connect(motors, 0);
  rotor.connect(wind, 1);
  return {
    motors, wind, ambience, limiter, worklet: true,
    setRotor: (v) => { for (let i = 0; i < params.length; i++) if (params[i].value !== v[i]) params[i].value = v[i]; },
    setSpec: (s) => rotor.port.postMessage(s),
    setAmbience: (l) => ambience.port.postMessage(l),
  };
}

function scripts(ctx: BaseAudioContext): SynthNodes {
  const rotor: RotorSynth = makeRotorSynth(ctx.sampleRate, 7), amb: AmbienceSynth = makeAmbienceSynth(ctx.sampleRate, 1 + Math.floor(Math.random() * 1e6));
  const node = ctx.createScriptProcessor(1024, 0, 6);
  node.onaudioprocess = (e) => {
    const o = e.outputBuffer, ch = (i: number): Float32Array => o.getChannelData(i);
    rotor.process(ch(0), ch(1), ch(2), ch(3), o.length);
    amb.process(ch(4), ch(5), o.length);
  };
  const split = ctx.createChannelSplitter(6);
  node.connect(split);
  const pair = (i: number): AudioNode => { const m = ctx.createChannelMerger(2); split.connect(m, i, 0); split.connect(m, i + 1, 1); return m; };
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -4; limiter.knee.value = 2; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.15;
  return {
    motors: pair(0), wind: pair(2), ambience: pair(4), limiter, worklet: false,
    setRotor: (v) => rotor.target.set(v), setSpec: (s) => rotor.setSpec(s), setAmbience: (l) => amb.setLevels(l),
  };
}

export async function createNodes(ctx: BaseAudioContext): Promise<SynthNodes> {
  if (!ctx.audioWorklet) return scripts(ctx);
  try { return await worklets(ctx); } catch (e) {
    console.warn('AudioWorklet is not available, using the slower fallback', e);
    return scripts(ctx);
  }
}
export { AMBIENCES };
