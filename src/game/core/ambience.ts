/**
 * 임시 환경음. 음원 파일 없이 브라우저에서 직접 소리를 합성한다.
 * (바람 + 작은 새 지저귐 + 가끔 들리는 뻐꾸기)
 * 저작권이 걸린 에셋이 없고, 실제 녹음으로 바꿀 때는 이 파일만 교체하면 된다.
 */

type AudioContextCtor = typeof AudioContext;

class Ambience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer: number | null = null;
  private wanted = false;

  /** 반드시 사용자의 클릭·터치 안에서 호출한다(브라우저 자동재생 정책). */
  setEnabled(on: boolean): void {
    this.wanted = on;
    if (on) this.start();
    else this.fade(0);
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
        this.buildWind();
        this.schedule();
        document.addEventListener("visibilitychange", () => {
          if (!this.ctx) return;
          if (document.hidden) void this.ctx.suspend();
          else if (this.wanted) void this.ctx.resume();
        });
      }
      void this.ctx.resume();
      this.fade(0.9);
    } catch {
      // 소리를 낼 수 없는 환경이면 조용히 넘어간다.
    }
  }

  private fade(to: number): void {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(to, now, 0.6);
  }

  private buildWind(): void {
    const ctx = this.ctx!;
    const seconds = 4;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      // 갈색 잡음: 낮고 부드러운 바람 소리의 재료.
      last = (last + (Math.random() * 2 - 1) * 0.02) / 1.02;
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 520;
    const gain = ctx.createGain();
    gain.gain.value = 0.07;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const depth = ctx.createGain();
    depth.gain.value = 0.035;
    lfo.connect(depth).connect(gain.gain);
    src.connect(filter).connect(gain).connect(this.master!);
    src.start();
    lfo.start();
  }

  private voice(pan: number): { out: GainNode; ctx: AudioContext } {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.value = 0;
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    out.connect(panner).connect(this.master!);
    return { out, ctx };
  }

  /** 짧게 여러 번 우는 작은 새. */
  private chirp(): void {
    const { out, ctx } = this.voice(Math.random() * 1.6 - 0.8);
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.connect(out);
    const base = 2600 + Math.random() * 2400;
    const notes = 2 + Math.floor(Math.random() * 4);
    const loud = 0.018 + Math.random() * 0.03;
    let t = ctx.currentTime + 0.05;
    osc.start(t);
    for (let i = 0; i < notes; i++) {
      const len = 0.06 + Math.random() * 0.07;
      const from = base * (0.9 + Math.random() * 0.25);
      const to = from * (Math.random() < 0.5 ? 1.22 : 0.8);
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + len);
      out.gain.setValueAtTime(0, t);
      out.gain.linearRampToValueAtTime(loud, t + 0.012);
      out.gain.linearRampToValueAtTime(0, t + len);
      t += len + 0.05 + Math.random() * 0.09;
    }
    osc.stop(t + 0.05);
  }

  /** 빠르게 떠는 울음. */
  private trill(): void {
    const { out, ctx } = this.voice(Math.random() * 1.6 - 0.8);
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 3400 + Math.random() * 1400;
    const mod = ctx.createOscillator();
    mod.frequency.value = 22 + Math.random() * 14;
    const depth = ctx.createGain();
    depth.gain.value = 420;
    mod.connect(depth).connect(osc.frequency);
    osc.connect(out);
    const t = ctx.currentTime + 0.05;
    const len = 0.35 + Math.random() * 0.4;
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.022, t + 0.05);
    out.gain.linearRampToValueAtTime(0, t + len);
    osc.start(t);
    mod.start(t);
    osc.stop(t + len + 0.05);
    mod.stop(t + len + 0.05);
  }

  /** 멀리서 들리는 뻐꾸기 두 음. */
  private cuckoo(): void {
    const { out, ctx } = this.voice(Math.random() * 1.2 - 0.6);
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.connect(out);
    let t = ctx.currentTime + 0.1;
    osc.start(t);
    const calls = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < calls; i++) {
      for (const [freq, len] of [
        [670, 0.2],
        [540, 0.3],
      ] as const) {
        osc.frequency.setValueAtTime(freq, t);
        out.gain.setValueAtTime(0, t);
        out.gain.linearRampToValueAtTime(0.03, t + 0.04);
        out.gain.setValueAtTime(0.03, t + len - 0.06);
        out.gain.linearRampToValueAtTime(0, t + len);
        t += len + 0.09;
      }
      t += 0.75;
    }
    osc.stop(t + 0.1);
  }

  private schedule(): void {
    const tick = () => {
      if (this.ctx && this.wanted && this.ctx.state === "running") {
        const r = Math.random();
        if (r < 0.62) this.chirp();
        else if (r < 0.9) this.trill();
        else this.cuckoo();
      }
      this.timer = window.setTimeout(tick, 900 + Math.random() * 3600);
    };
    this.timer = window.setTimeout(tick, 1200);
  }
}

export const ambience = new Ambience();
