import type { EnemyState } from './constants';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private monsterPanner: PannerNode | null = null;
  private music: { calm: GainNode | null; tense: GainNode | null; chase: GainNode | null } = {
    calm: null,
    tense: null,
    chase: null,
  };
  muted = false;
  volume = 0.7;
  private started = false;
  private lastStepAt = 0;
  private lastMonsterStepAt = 0;
  private lastBreathAt = 0;
  private lastHeartAt = 0;
  private lastAmbientAt = 0;

  init(): void {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(this.ctx.destination);

    const sr = this.ctx.sampleRate;
    this.noiseBuf = this.ctx.createBuffer(1, sr * 2, sr);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    this.monsterPanner = this.ctx.createPanner();
    this.monsterPanner.panningModel = 'HRTF';
    this.monsterPanner.distanceModel = 'inverse';
    this.monsterPanner.refDistance = 3.2;
    this.monsterPanner.maxDistance = 42;
    this.monsterPanner.rolloffFactor = 1.25;
    this.monsterPanner.connect(this.master);

    this.buildDroneAndMusic();
    this.started = true;
  }

  dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.started = false;
    }
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  private buildDroneAndMusic(): void {
    const ctx = this.ctx!;
    const master = this.master!;
    const now = ctx.currentTime;

    const calmGain = ctx.createGain();
    calmGain.gain.value = 0.22;
    const calmFilter = ctx.createBiquadFilter();
    calmFilter.type = 'lowpass';
    calmFilter.frequency.value = 280;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain).connect(calmFilter.frequency);
    lfo.start(now);

    [55, 82.41, 130.81].forEach((freq, i) => {
      const o = ctx.createOscillator();
      o.type = i === 0 ? 'sawtooth' : 'triangle';
      o.frequency.value = freq;
      o.detune.value = (i - 1) * 6;
      o.connect(calmFilter);
      o.start(now);
    });
    calmFilter.connect(calmGain).connect(master);
    this.music.calm = calmGain;

    const tenseGain = ctx.createGain();
    tenseGain.gain.value = 0;
    const tenseFilter = ctx.createBiquadFilter();
    tenseFilter.type = 'bandpass';
    tenseFilter.frequency.value = 180;
    tenseFilter.Q.value = 1.8;
    const tlfo = ctx.createOscillator();
    const tlfoGain = ctx.createGain();
    tlfo.frequency.value = 1.6;
    tlfoGain.gain.value = 0.35;
    const tAmp = ctx.createGain();
    tAmp.gain.value = 0.55;
    tlfo.connect(tlfoGain).connect(tAmp.gain);
    tlfo.start(now);

    [61.74, 87.31].forEach((freq) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      o.connect(tenseFilter);
      o.start(now);
    });
    tenseFilter.connect(tAmp).connect(tenseGain).connect(master);
    this.music.tense = tenseGain;

    const chaseGain = ctx.createGain();
    chaseGain.gain.value = 0;
    const chaseFilter = ctx.createBiquadFilter();
    chaseFilter.type = 'lowpass';
    chaseFilter.frequency.value = 520;
    const clfo = ctx.createOscillator();
    const clfoGain = ctx.createGain();
    clfo.type = 'square';
    clfo.frequency.value = 3.8;
    clfoGain.gain.value = 260;
    clfo.connect(clfoGain).connect(chaseFilter.frequency);
    clfo.start(now);

    [73.42, 77.78, 110].forEach((freq) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      o.connect(chaseFilter);
      o.start(now);
    });
    chaseFilter.connect(chaseGain).connect(master);
    this.music.chase = chaseGain;
  }

  updateListener(px: number, py: number, pz: number, yaw: number, pitch: number): void {
    if (!this.started || !this.ctx) return;
    const l = this.ctx.listener;
    const fx = -Math.sin(yaw) * Math.cos(pitch);
    const fy = Math.sin(pitch);
    const fz = -Math.cos(yaw) * Math.cos(pitch);
    if (l.positionX) {
      l.positionX.value = px;
      l.positionY.value = py;
      l.positionZ.value = pz;
      l.forwardX.value = fx;
      l.forwardY.value = fy;
      l.forwardZ.value = fz;
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    }
  }

  updateDynamicLayers(
    enemyState: EnemyState,
    dist: number,
    nowSec: number,
    isPlaying: boolean
  ): void {
    if (!this.started || !this.ctx || !this.music.calm || !this.music.tense || !this.music.chase)
      return;
    const t = this.ctx.currentTime;
    if (!isPlaying) {
      this.music.calm.gain.setTargetAtTime(0.14, t, 0.3);
      this.music.tense.gain.setTargetAtTime(0, t, 0.3);
      this.music.chase.gain.setTargetAtTime(0, t, 0.3);
      return;
    }
    const prox = Math.max(0, Math.min(1, 1 - dist / 22));
    const chaseTarget = enemyState === 'CHASE' ? 0.24 : 0;
    const tenseTarget =
      enemyState === 'CHASE'
        ? 0.16
        : enemyState === 'INVESTIGATE' || enemyState === 'SEARCH' || prox > 0.35
          ? 0.18 + prox * 0.14
          : prox * 0.12;
    const calmTarget = enemyState === 'CHASE' ? 0.05 : 0.2 * (1 - prox * 0.5);

    this.music.calm.gain.setTargetAtTime(calmTarget, t, 0.28);
    this.music.tense.gain.setTargetAtTime(tenseTarget, t, 0.25);
    this.music.chase.gain.setTargetAtTime(chaseTarget, t, 0.18);

    if (prox > 0.28 || enemyState === 'CHASE') {
      const intensity = Math.max(prox, enemyState === 'CHASE' ? 0.65 : 0);
      const interval = 0.92 - intensity * 0.54;
      if (nowSec - this.lastHeartAt >= interval) {
        this.lastHeartAt = nowSec;
        this.playHeartbeat(0.18 + intensity * 0.48);
      }
    }

    if (nowSec - this.lastAmbientAt > 5.5 + Math.random() * 6.5) {
      this.lastAmbientAt = nowSec;
      if (Math.random() < 0.55) this.playDrip();
      else this.playCreak();
    }
  }

  updateMonsterPosition(mx: number, my: number, mz: number): void {
    if (!this.started || !this.monsterPanner) return;
    if (this.monsterPanner.positionX) {
      this.monsterPanner.positionX.value = mx;
      this.monsterPanner.positionY.value = my;
      this.monsterPanner.positionZ.value = mz;
    }
  }

  playPlayerStep(isSprinting: boolean, nowSec: number): void {
    if (!this.started || !this.ctx || !this.noiseBuf || !this.master) return;
    const interval = isSprinting ? 0.29 : 0.47;
    if (nowSec - this.lastStepAt < interval) return;
    this.lastStepAt = nowSec;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isSprinting ? 290 + Math.random() * 80 : 190 + Math.random() * 50;
    filter.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(isSprinting ? 0.26 : 0.11, t + 0.014);
    g.gain.exponentialRampToValueAtTime(0.001, t + (isSprinting ? 0.11 : 0.09));
    src.connect(filter).connect(g).connect(this.master);
    src.start(t, Math.random() * 1.2, 0.13);
  }

  playMonsterStep(speed: number, nowSec: number): void {
    if (!this.started || !this.ctx || !this.noiseBuf || !this.monsterPanner) return;
    const interval = Math.max(0.28, 0.68 - speed * 0.085);
    if (nowSec - this.lastMonsterStepAt < interval) return;
    this.lastMonsterStepAt = nowSec;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(76, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.18);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.65, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g).connect(this.monsterPanner);
    osc.start(t);
    osc.stop(t + 0.26);

    const ns = this.ctx.createBufferSource();
    ns.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 380;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.2, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    ns.connect(f).connect(ng).connect(this.monsterPanner);
    ns.start(t, Math.random(), 0.16);
  }

  playMonsterBreath(dist: number, nowSec: number): void {
    if (!this.started || !this.ctx || !this.noiseBuf || !this.monsterPanner || dist > 11) return;
    if (nowSec - this.lastBreathAt < 1.9) return;
    this.lastBreathAt = nowSec;
    const t = this.ctx.currentTime;
    const ns = this.ctx.createBufferSource();
    ns.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(420, t);
    f.frequency.linearRampToValueAtTime(260, t + 0.75);
    f.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.28);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
    ns.connect(f).connect(g).connect(this.monsterPanner);
    ns.start(t, Math.random() * 0.8, 0.9);
  }

  playGrowl(): void {
    if (!this.started || !this.ctx || !this.monsterPanner) return;
    const t = this.ctx.currentTime;
    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'square';
    o1.frequency.setValueAtTime(98, t);
    o1.frequency.exponentialRampToValueAtTime(42, t + 0.85);
    o2.frequency.setValueAtTime(104, t);
    o2.frequency.exponentialRampToValueAtTime(45, t + 0.85);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(460, t);
    f.frequency.exponentialRampToValueAtTime(140, t + 0.9);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.65, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.95);
    o1.connect(f);
    o2.connect(f);
    f.connect(g).connect(this.monsterPanner);
    o1.start(t);
    o2.start(t);
    o1.stop(t + 1.0);
    o2.stop(t + 1.0);
  }

  private playHeartbeat(amp = 0.4): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const beat = (offset: number, freq: number, gain: number) => {
      const o = this.ctx!.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, t + offset);
      o.frequency.exponentialRampToValueAtTime(30, t + offset + 0.14);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, t + offset);
      g.gain.exponentialRampToValueAtTime(gain * amp, t + offset + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.16);
      o.connect(g).connect(this.master!);
      o.start(t + offset);
      o.stop(t + offset + 0.18);
    };
    beat(0, 68, 1.0);
    beat(0.18, 56, 0.7);
  }

  private playDrip(): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    const base = 780 + Math.random() * 620;
    o.frequency.setValueAtTime(base, t);
    o.frequency.exponentialRampToValueAtTime(base * 1.45, t + 0.06);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.08, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.16);
  }

  private playCreak(): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sawtooth';
    const startF = 120 + Math.random() * 90;
    o.frequency.setValueAtTime(startF, t);
    o.frequency.linearRampToValueAtTime(startF * 0.65, t + 0.65);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 340;
    f.Q.value = 8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.07, t + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
    o.connect(f).connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.75);
  }

  playKeyPickup(): void {
    if (!this.started || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const o = this.ctx!.createOscillator();
      o.type = 'triangle';
      o.frequency.value = freq;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.22, t + i * 0.07 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.07 + 0.55);
      o.connect(g).connect(this.master!);
      o.start(t + i * 0.07);
      o.stop(t + i * 0.07 + 0.58);
    });
  }

  playBatteryPickup(): void {
    if (!this.started || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(320, t);
    o.frequency.exponentialRampToValueAtTime(640, t + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.22);
  }

  playFragmentPickup(): void {
    if (!this.started || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    [440, 587.33, 880].forEach((f, i) => {
      const o = this.ctx!.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.18, t + i * 0.09 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.65);
      o.connect(g).connect(this.master!);
      o.start(t + i * 0.09);
      o.stop(t + i * 0.09 + 0.7);
    });
  }

  playDoorUnlock(): void {
    if (!this.started || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(55, t + 0.22);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 420;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    o.connect(f).connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.3);
  }

  playLockerCreak(entering: boolean): void {
    if (!this.started || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(entering ? 210 : 140, t);
    o.frequency.linearRampToValueAtTime(entering ? 130 : 220, t + 0.24);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 620;
    f.Q.value = 7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    o.connect(f).connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.3);
  }

  playWallBump(): void {
    if (!this.started || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(36, t + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.18);
  }

  playDecoyClatter(dx: number, dy: number, dz: number): void {
    if (!this.started || !this.ctx || !this.master) return;
    const pan = this.ctx.createPanner();
    pan.distanceModel = 'inverse';
    pan.refDistance = 3;
    pan.maxDistance = 40;
    if (pan.positionX) {
      pan.positionX.value = dx;
      pan.positionY.value = dy;
      pan.positionZ.value = dz;
    }
    pan.connect(this.master);
    const t = this.ctx.currentTime;
    [0, 0.11, 0.22, 0.38].forEach((off, idx) => {
      const o = this.ctx!.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(920 + Math.random() * 520, t + off);
      o.frequency.exponentialRampToValueAtTime(360, t + off + 0.08);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(Math.max(0.08, 0.36 - idx * 0.07), t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.12);
      o.connect(g).connect(pan);
      o.start(t + off);
      o.stop(t + off + 0.14);
    });
  }

  playMazeShiftRumble(dur = 2.6): void {
    if (!this.started || !this.ctx || !this.noiseBuf || !this.master) return;
    const t = this.ctx.currentTime;
    const ns = this.ctx.createBufferSource();
    ns.buffer = this.noiseBuf;
    ns.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 115;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.55, t + 0.5);
    g.gain.linearRampToValueAtTime(0.45, t + dur - 0.6);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    ns.connect(f).connect(g).connect(this.master);
    ns.start(t);
    ns.stop(t + dur + 0.1);
  }

  playFlashlightClick(on: boolean): void {
    if (!this.started || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = on ? 1150 : 780;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.04);
  }

  playJumpScare(): void {
    if (!this.started || !this.ctx || !this.noiseBuf || !this.master) return;
    const t = this.ctx.currentTime;
    [185, 212, 311, 466].forEach((freq) => {
      const o = this.ctx!.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(freq, t);
      o.frequency.exponentialRampToValueAtTime(freq * 0.55, t + 0.85);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      o.connect(g).connect(this.master!);
      o.start(t);
      o.stop(t + 0.92);
    });
    const ns = this.ctx.createBufferSource();
    ns.buffer = this.noiseBuf;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.45, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    ns.connect(ng).connect(this.master);
    ns.start(t);
    ns.stop(t + 0.68);
  }

  playVictory(): void {
    if (!this.started || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    [261.63, 329.63, 392.0, 523.25].forEach((freq, i) => {
      const o = this.ctx!.createOscillator();
      o.type = 'triangle';
      o.frequency.value = freq;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.11);
      g.gain.exponentialRampToValueAtTime(0.2, t + i * 0.11 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.11 + 1.4);
      o.connect(g).connect(this.master!);
      o.start(t + i * 0.11);
      o.stop(t + i * 0.11 + 1.5);
    });
  }
}
