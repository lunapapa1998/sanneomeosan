import type { AmbienceScene } from "./types";

/**
 * 환경음. 음원 파일 없이 브라우저에서 직접 합성한다.
 * 실제 남산에서 녹음한 소리가 아니며, 화면에서도 그렇게 안내한다.
 * 녹음 음원으로 바꿀 때는 이 파일만 교체하면 된다(이용허락과 출처를 README에 기록할 것).
 */

type AudioContextCtor = typeof AudioContext;

interface SceneRecipe {
  wind: number;
  /** 나뭇잎이 스치는 소리의 세기. */
  leaves: number;
  /** 낮은 웅웅거림(도시, 실내)의 세기. */
  hum: number;
  /** 소리 사건 사이의 간격(초). */
  gap: [number, number];
  /** 사건 종류별 비중. */
  events: Partial<Record<EventName, number>>;
}

type EventName = "chirp" | "trill" | "cuckoo" | "tit" | "dove" | "page" | "cricket" | "pass";

const SCENES: Record<AmbienceScene, SceneRecipe> = {
  forest: { wind: 0.055, leaves: 0.05, hum: 0, gap: [0.5, 2.6], events: { chirp: 5, trill: 2.5, tit: 3, dove: 1, cuckoo: 0.8 } },
  library: { wind: 0.012, leaves: 0, hum: 0.012, gap: [5, 14], events: { page: 3, chirp: 1 } },
  dusk: { wind: 0.085, leaves: 0.03, hum: 0.01, gap: [2.5, 7], events: { chirp: 2, dove: 1.5, tit: 1 } },
  night: { wind: 0.04, leaves: 0.012, hum: 0.03, gap: [0.6, 2.2], events: { cricket: 6, pass: 0.6 } },
  street: { wind: 0.03, leaves: 0, hum: 0.04, gap: [2.5, 6], events: { pass: 3, chirp: 1.5 } },
  silent: { wind: 0, leaves: 0, hum: 0, gap: [10, 20], events: {} },
};

/**
 * 18차 후속(18h 4): 서울로 프롤로그 동안의 소리. 새소리와 도시의 웅웅거림은 멈추고 미세한 숲바람만 잔잔히 남긴다.
 * 발자국은 walk()가 따로 더한다. 모두 합성음이며 남산의 현장 녹음이 아니다.
 */
const HUSH: Pick<SceneRecipe, "wind" | "leaves" | "hum"> = { wind: 0.035, leaves: 0.012, hum: 0 };

class Ambience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private wet: GainNode | null = null;
  private windGain: GainNode | null = null;
  private leavesGain: GainNode | null = null;
  private humGain: GainNode | null = null;
  private wanted = false;
  private volume = 0.8;
  private scene: AmbienceScene = "forest";
  /** 창문 너머처럼 소리를 먹먹하게. */
  private muffled = false;
  /** 프롤로그 동안: 숲바람과 발자국만(18h 4). */
  private hushed = false;
  private stepTimer: number | null = null;

  /** 반드시 사용자의 클릭·터치 안에서 처음 호출한다(브라우저 자동재생 정책). */
  setEnabled(on: boolean): void {
    this.wanted = on;
    if (on) this.start();
    else this.fade(0);
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.wanted) this.fade(this.volume);
  }

  setScene(scene: AmbienceScene): void {
    this.scene = scene;
    this.muffled = scene === "library";
    this.applyScene();
  }

  /**
   * 프롤로그의 소리(18h 4). 켜면 숲바람만 잔잔히 남기고 흙길의 발자국을 가끔 더하며, 끄면 공간의 소리로 돌아간다.
   * 소리 설정이 꺼져 있으면(wanted=false) 아무 소리도 내지 않는다. 브라우저가 소리를 막은 경우에도 조용히 넘어간다.
   */
  setHush(on: boolean): void {
    if (this.hushed === on) return;
    this.hushed = on;
    this.applyScene();
    if (this.stepTimer) window.clearTimeout(this.stepTimer);
    this.stepTimer = null;
    if (on) this.walk();
  }

  /** 타이머가 끝났을 때 울리는 맑은 종소리. */
  bell(): void {
    if (!this.ctx || !this.master || !this.wanted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.05;
    for (const [freq, gain, len] of [
      [528, 0.11, 4.5],
      [1056, 0.045, 3.2],
      [1584, 0.02, 2.2],
    ] as const) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.connect(g);
      g.connect(this.master);
      if (this.wet) g.connect(this.wet);
      osc.start(t);
      osc.stop(t + len + 0.1);
    }
  }

  private start(): void {
    try {
      if (!this.ctx) {
        const Ctor: AudioContextCtor | undefined =
          window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0;
        this.master.connect(this.ctx.destination);
        this.buildReverb();
        this.buildBeds();
        this.applyScene();
        this.schedule();
        document.addEventListener("visibilitychange", () => {
          if (!this.ctx) return;
          if (document.hidden) void this.ctx.suspend();
          else if (this.wanted) void this.ctx.resume();
        });
      }
      void this.ctx.resume();
      this.fade(this.volume);
    } catch {
      // 소리를 낼 수 없는 환경이면 조용히 넘어간다.
    }
  }

  private fade(to: number): void {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(to, now, 0.5);
  }

  private noiseBuffer(seconds: number, brown: boolean): AudioBuffer {
    const ctx = this.ctx!;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      if (brown) {
        last = (last + white * 0.02) / 1.02;
        data[i] = last * 3.2;
      } else {
        data[i] = white;
      }
    }
    return buffer;
  }

  /** 숲의 깊이감을 위한 짧은 잔향. 잡음을 서서히 줄여 만든 가짜 공간. */
  private buildReverb(): void {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * 1.6);
    const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.5;
    const out = ctx.createGain();
    out.gain.value = 0.5;
    this.wet.connect(convolver);
    convolver.connect(out);
    out.connect(this.master!);
  }

  private loop(buffer: AudioBuffer, type: BiquadFilterType, freq: number, q: number): GainNode {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master!);
    src.start();
    return gain;
  }

  private sway(target: AudioParam, rate: number, depth: number): void {
    const ctx = this.ctx!;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = rate;
    const amount = ctx.createGain();
    amount.gain.value = depth;
    lfo.connect(amount);
    amount.connect(target);
    lfo.start();
  }

  private buildBeds(): void {
    const brown = this.noiseBuffer(5, true);
    const white = this.noiseBuffer(3, false);
    this.windGain = this.loop(brown, "lowpass", 480, 0.4);
    this.leavesGain = this.loop(white, "bandpass", 5200, 0.7);
    this.humGain = this.loop(brown, "lowpass", 140, 0.6);
    this.sway(this.windGain.gain, 0.07, 0.02);
    this.sway(this.leavesGain.gain, 0.11, 0.022);
    this.sway(this.leavesGain.gain, 0.37, 0.012);
  }

  private applyScene(): void {
    if (!this.ctx || !this.windGain || !this.leavesGain || !this.humGain) return;
    const r = this.hushed ? HUSH : SCENES[this.scene];
    const now = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(r.wind, now, 1.2);
    this.leavesGain.gain.setTargetAtTime(r.leaves, now, 1.2);
    this.humGain.gain.setTargetAtTime(r.hum, now, 1.2);
  }

  private voice(loud: number): { osc: OscillatorNode; out: GainNode; ctx: AudioContext } {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    const out = ctx.createGain();
    out.gain.value = 0;
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.random() * 1.7 - 0.85;
    // 멀리 있는 새는 작고 잔향이 많다.
    const far = Math.random();
    const dry = ctx.createGain();
    dry.gain.value = (this.muffled ? 0.25 : 1) * (1 - far * 0.6) * loud;
    const send = ctx.createGain();
    send.gain.value = (0.35 + far * 0.9) * loud;
    osc.connect(out);
    out.connect(panner);
    panner.connect(dry);
    panner.connect(send);
    if (this.muffled) {
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 1800;
      dry.connect(lp);
      lp.connect(this.master!);
    } else {
      dry.connect(this.master!);
    }
    if (this.wet) send.connect(this.wet);
    return { osc, out, ctx };
  }

  private note(v: { osc: OscillatorNode; out: GainNode }, t: number, from: number, to: number, len: number, loud: number): void {
    v.osc.frequency.setValueAtTime(from, t);
    v.osc.frequency.exponentialRampToValueAtTime(to, t + len);
    v.out.gain.setValueAtTime(0, t);
    v.out.gain.linearRampToValueAtTime(loud, t + Math.min(0.015, len * 0.3));
    v.out.gain.linearRampToValueAtTime(0, t + len);
  }

  private play(name: EventName): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime + 0.05;
    if (name === "chirp") {
      const v = this.voice(1);
      const base = 2600 + Math.random() * 2400;
      let t = now;
      v.osc.start(t);
      const notes = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < notes; i++) {
        const len = 0.05 + Math.random() * 0.07;
        const from = base * (0.9 + Math.random() * 0.25);
        this.note(v, t, from, from * (Math.random() < 0.5 ? 1.22 : 0.8), len, 0.035);
        t += len + 0.05 + Math.random() * 0.09;
      }
      v.osc.stop(t + 0.05);
    } else if (name === "tit") {
      // 높낮이가 번갈아 나오는 박새류의 노래.
      const v = this.voice(1);
      const hi = 3900 + Math.random() * 700;
      const lo = hi * 0.78;
      let t = now;
      v.osc.start(t);
      const pairs = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < pairs; i++) {
        this.note(v, t, hi, hi * 0.99, 0.11, 0.03);
        t += 0.15;
        this.note(v, t, lo, lo * 0.99, 0.13, 0.03);
        t += 0.2;
      }
      v.osc.stop(t + 0.05);
    } else if (name === "trill") {
      const v = this.voice(1);
      v.osc.frequency.value = 3400 + Math.random() * 1400;
      const mod = ctx.createOscillator();
      mod.frequency.value = 22 + Math.random() * 14;
      const depth = ctx.createGain();
      depth.gain.value = 420;
      mod.connect(depth);
      depth.connect(v.osc.frequency);
      const len = 0.35 + Math.random() * 0.45;
      v.out.gain.setValueAtTime(0, now);
      v.out.gain.linearRampToValueAtTime(0.026, now + 0.05);
      v.out.gain.linearRampToValueAtTime(0, now + len);
      v.osc.start(now);
      mod.start(now);
      v.osc.stop(now + len + 0.05);
      mod.stop(now + len + 0.05);
    } else if (name === "cuckoo" || name === "dove") {
      const v = this.voice(1);
      let t = now;
      v.osc.start(t);
      const pattern: readonly (readonly [number, number])[] =
        name === "cuckoo"
          ? [
              [670, 0.2],
              [540, 0.3],
            ]
          : [
              [430, 0.28],
              [470, 0.22],
              [430, 0.4],
            ];
      const calls = name === "cuckoo" ? 2 + Math.floor(Math.random() * 2) : 2;
      for (let i = 0; i < calls; i++) {
        for (const [freq, len] of pattern) {
          v.osc.frequency.setValueAtTime(freq, t);
          v.out.gain.setValueAtTime(0, t);
          v.out.gain.linearRampToValueAtTime(0.034, t + 0.05);
          v.out.gain.setValueAtTime(0.034, t + len - 0.07);
          v.out.gain.linearRampToValueAtTime(0, t + len);
          t += len + 0.09;
        }
        t += 0.7;
      }
      v.osc.stop(t + 0.1);
    } else if (name === "cricket") {
      const v = this.voice(0.8);
      const freq = 4300 + Math.random() * 500;
      let t = now;
      v.osc.start(t);
      const pulses = 3 + Math.floor(Math.random() * 4);
      for (let i = 0; i < pulses; i++) {
        this.note(v, t, freq, freq, 0.035, 0.02);
        t += 0.06;
      }
      v.osc.stop(t + 0.05);
    } else if (name === "page" || name === "pass") {
      // 책장 넘기는 소리 / 멀리 지나가는 차 소리: 걸러 낸 잡음을 짧게 부풀렸다 줄인다.
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer(name === "page" ? 0.5 : 4, name === "pass");
      const filter = ctx.createBiquadFilter();
      filter.type = name === "page" ? "highpass" : "lowpass";
      filter.frequency.value = name === "page" ? 2600 : 520;
      const g = ctx.createGain();
      const len = name === "page" ? 0.32 : 3.6;
      const peak = name === "page" ? 0.02 : 0.05;
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(peak, now + len * 0.4);
      g.gain.linearRampToValueAtTime(0, now + len);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.master!);
      src.start(now);
      src.stop(now + len + 0.05);
    }
  }

  private schedule(): void {
    const tick = () => {
      const recipe = SCENES[this.scene];
      // 프롤로그 동안에는 새소리 같은 사건을 울리지 않는다(숲바람과 발자국만).
      if (this.ctx && this.wanted && !this.hushed && this.ctx.state === "running") {
        const entries = Object.entries(recipe.events) as [EventName, number][];
        const total = entries.reduce((sum, [, w]) => sum + w, 0);
        let roll = Math.random() * total;
        for (const [name, weight] of entries) {
          roll -= weight;
          if (roll <= 0) {
            try {
              this.play(name);
            } catch {
              // 한 번의 소리가 실패해도 다음 소리는 이어 간다.
            }
            break;
          }
        }
      }
      const [min, max] = recipe.gap;
      window.setTimeout(tick, (min + Math.random() * (max - min)) * 1000);
    };
    window.setTimeout(tick, 900);
  }

  /** 프롤로그의 발자국: 너덧 걸음 걷고 잠깐 멈추기를 되풀이한다. 왼발과 오른발을 아주 조금 좌우로 나눈다. */
  private walk(): void {
    let count = 0;
    const tick = () => {
      if (!this.hushed) return;
      if (this.ctx && this.master && this.wanted && this.ctx.state === "running") {
        try {
          this.footstep(count % 2 === 0 ? -0.15 : 0.15);
        } catch {
          // 한 걸음이 실패해도 다음 걸음은 이어 간다.
        }
      }
      count += 1;
      this.stepTimer = window.setTimeout(tick, count % 5 === 0 ? 1800 + Math.random() * 1600 : 560 + Math.random() * 90);
    };
    this.stepTimer = window.setTimeout(tick, 800);
  }

  /** 흙길을 밟는 낮고 부드러운 소리와, 잔돌이 스치는 아주 작은 소리를 겹친다(걸러 낸 잡음을 짧게). */
  private footstep(pan: number): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime + 0.02;
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(this.master!);
    for (const [brown, type, freq, peak, len] of [
      [true, "lowpass", 620, 0.06, 0.16],
      [false, "bandpass", 2600, 0.01, 0.07],
    ] as const) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer(len + 0.05, brown);
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + len);
      src.connect(filter);
      filter.connect(g);
      g.connect(panner);
      src.start(now);
      src.stop(now + len + 0.05);
    }
  }
}

export const ambience = new Ambience();
