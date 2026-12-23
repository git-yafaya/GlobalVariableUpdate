// 配乐合成：读时间表的和弦、段落和画面动作，用代码合成多种乐器与界面音效，输出 public/promo.wav、public/tutorial.wav 和 public/features.wav。
// 120 BPM，一拍 0.5 秒 = 15 帧；所有音符和音效都从拍算起，镜头切换和点击都落在拍点上。
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { BEAT, BPM, FPS, PROMO, TUTORIAL, frameOf } from '../src/timeline.js';
import tutorialCapture from '../src/capture/tutorial.json' with { type: 'json' };
import featuresCapture from '../src/capture/features.json' with { type: 'json' };
import { playCount } from '../src/lib/screen.js';
import { FEATURES } from '../src/timeline-features.js';

const SR = 44100;
const SPB = 60 / BPM;
assert.equal(frameOf(1) / FPS, SPB, '一拍的帧数与秒数对不上');
assert.equal(BEAT, 15);

const sec = beats => beats * SPB;
const hz = midi => 440 * 2 ** ((midi - 69) / 12);
const TAU = Math.PI * 2;

// ───────── 基础：随机数、滤波器、振荡器 ─────────

/** 可复现的随机数，每次生成结果一致。 */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = rng(20261206);
const noise = () => random() * 2 - 1;

/** 状态变量滤波器（TPT）：返回逐样本处理函数，cutoff 可逐样本变化。 */
function svf(type, q = 0.707) {
  let ic1 = 0;
  let ic2 = 0;
  const k = 1 / q;
  return (x, cutoff) => {
    const g = Math.tan((Math.PI * Math.min(cutoff, SR * 0.45)) / SR);
    const a1 = 1 / (1 + g * (g + k));
    const a2 = g * a1;
    const a3 = g * a2;
    const v3 = x - ic2;
    const v1 = a1 * ic1 + a2 * v3;
    const v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1;
    ic2 = 2 * v2 - ic2;
    if (type === 'lp') return v2;
    if (type === 'bp') return v1;
    return x - k * v1 - v2;
  };
}

/** 带限锯齿波（polyBLEP），phase 为 0–1。 */
function saw(phase, dt) {
  let v = 2 * phase - 1;
  if (phase < dt) {
    const t = phase / dt;
    v -= t + t - t * t - 1;
  } else if (phase > 1 - dt) {
    const t = (phase - 1) / dt;
    v -= t * t + t + t + 1;
  }
  return v;
}

/** 生成一段 dur 秒的单声道样本，fn(t, i) 返回每个样本。 */
function synth(dur, fn) {
  const out = new Float32Array(Math.ceil(dur * SR));
  for (let i = 0; i < out.length; i++) out[i] = fn(i / SR, i);
  return out;
}

/** 起音、衰减与释放：到 hold 秒后开始按 release 秒释放。 */
const release = (t, hold, rel) => (t < hold ? 1 : Math.max(0, 1 - (t - hold) / rel));
const attack = (t, a) => Math.min(1, t / a);

// ───────── 乐器 ─────────

const INSTRUMENTS = {
  kick: () => {
    let phase = 0;
    return synth(0.42, t => {
      phase += (TAU * (48 + 120 * Math.exp(-t * 32))) / SR;
      return Math.sin(phase) * Math.exp(-t * 8) + noise() * Math.exp(-t * 320) * 0.25;
    });
  },
  softKick: () => {
    let phase = 0;
    return synth(0.35, t => {
      phase += (TAU * (52 + 70 * Math.exp(-t * 28))) / SR;
      return Math.sin(phase) * Math.exp(-t * 10) * 0.9;
    });
  },
  snare: () => {
    const hp = svf('hp');
    return synth(0.25, t => Math.sin(TAU * 185 * t) * Math.exp(-t * 28) * 0.45 + hp(noise(), 1800) * Math.exp(-t * 17) * 0.75);
  },
  rim: () => {
    const bp = svf('bp', 4);
    return synth(0.08, t => bp(noise(), 1700) * Math.exp(-t * 70) * 1.6 + Math.sin(TAU * 820 * t) * Math.exp(-t * 90) * 0.3);
  },
  clap: () => {
    const bp = svf('bp', 1.1);
    return synth(0.3, t => {
      const bursts = [0, 0.011, 0.023].reduce((sum, start) => sum + (t >= start ? Math.exp(-(t - start) * 90) : 0), 0);
      return bp(noise(), 1250) * (bursts * 0.7 + Math.exp(-t * 13) * 0.45);
    });
  },
  hat: (open = false) => {
    const hp = svf('hp', 0.9);
    const freqs = [205.3, 304.4, 369.6, 522.7, 540, 800].map(f => f * 1.7);
    return synth(open ? 0.32 : 0.07, t => {
      const metal = freqs.reduce((sum, f) => sum + (Math.sin(TAU * f * t) > 0 ? 1 : -1), 0) / 6;
      return hp(metal * 0.6 + noise() * 0.5, 7200) * Math.exp(-t * (open ? 11 : 60));
    });
  },
  shaker: () => {
    const hp = svf('hp');
    return synth(0.09, t => hp(noise(), 5200) * attack(t, 0.012) * Math.exp(-t * 40) * 0.6);
  },
  bass: (midi, dur) => {
    const f = hz(midi);
    const lp = svf('lp', 1.3);
    let phase = 0;
    return synth(dur + 0.06, t => {
      phase = (phase + f / SR) % 1;
      const body = saw(phase, f / SR) * 0.55 + Math.sin(TAU * phase) * 0.7;
      return lp(body, 220 + 900 * Math.exp(-t * 9)) * attack(t, 0.004) * release(t, dur, 0.06);
    });
  },
  pad: (midis, dur) => {
    const voices = midis.flatMap(m => [-0.11, 0, 0.12].map(d => ({ f: hz(m + d), phase: random() })));
    const lp = svf('lp', 0.8);
    return synth(dur + 0.5, t => {
      let sum = 0;
      for (const v of voices) {
        v.phase = (v.phase + v.f / SR) % 1;
        sum += saw(v.phase, v.f / SR);
      }
      return (lp(sum / voices.length, 1500 + 500 * Math.sin(t * 1.3)) * attack(t, 0.35) * release(t, dur, 0.5)) * 0.9;
    });
  },
  ep: (midi, dur) => {
    const f = hz(midi);
    return synth(dur + 0.4, t => {
      const index = 1.6 * Math.exp(-t * 3.5);
      const tine = Math.sin(TAU * f * 14 * t) * 0.35 * Math.exp(-t * 40);
      return (Math.sin(TAU * f * t + index * Math.sin(TAU * f * t)) + tine) * Math.exp(-t * 1.4) * release(t, dur, 0.35) * 0.5;
    });
  },
  pluck: midi => {
    const f = hz(midi);
    const lp = svf('lp', 2);
    let phase = 0;
    return synth(0.32, t => {
      phase = (phase + f / SR) % 1;
      const pulse = phase < 0.28 ? 1 : -1;
      return lp(pulse * 0.6 + saw(phase, f / SR) * 0.4, 500 + 3800 * Math.exp(-t * 11)) * Math.exp(-t * 9) * 0.5;
    });
  },
  bell: midi => {
    const f = hz(midi);
    return synth(1.6, t => Math.sin(TAU * f * t + 2.4 * Math.exp(-t * 4) * Math.sin(TAU * f * 3.5 * t)) * Math.exp(-t * 2.4) * attack(t, 0.002) * 0.5);
  },
  kalimba: midi => {
    const f = hz(midi);
    return synth(1.1, t => (Math.sin(TAU * f * t) + Math.sin(TAU * f * 5.4 * t) * 0.22 * Math.exp(-t * 25)) * Math.exp(-t * 5) * attack(t, 0.002) * 0.6);
  },
  marimba: midi => {
    const f = hz(midi);
    return synth(0.6, t => (Math.sin(TAU * f * t) + Math.sin(TAU * f * 4 * t) * 0.3 * Math.exp(-t * 30)) * Math.exp(-t * 9) * 0.6);
  },
  boing: midi => {
    const f = hz(midi);
    let phase = 0;
    return synth(0.35, t => {
      phase += (TAU * f * (0.75 + 0.5 * Math.min(1, t / 0.12))) / SR;
      return Math.sin(phase) * Math.exp(-t * 9) * 0.6;
    });
  },
  // 音效
  riser: dur => {
    const bp = svf('bp', 2);
    let phase = 0;
    return synth(dur, t => {
      const p = t / dur;
      phase += (TAU * (200 + 900 * p * p)) / SR;
      return (bp(noise(), 300 * 30 ** p) * 0.8 + Math.sin(phase) * 0.15) * p * p;
    });
  },
  impact: () => {
    const lp = svf('lp');
    let phase = 0;
    return synth(1.8, t => {
      phase += (TAU * (40 + 30 * Math.exp(-t * 6))) / SR;
      return Math.sin(phase) * Math.exp(-t * 2.6) + lp(noise(), 900) * Math.exp(-t * 7) * 0.6;
    });
  },
  whoosh: (dur, up = true) => {
    const bp = svf('bp', 1.4);
    return synth(dur, t => {
      const p = t / dur;
      return bp(noise(), up ? 400 * 8 ** p : 3200 / 8 ** p) * Math.sin(Math.PI * p) * 0.7;
    });
  },
  click: () => synth(0.03, t => Math.sin(TAU * 2300 * t) * Math.exp(-t * 260) * 0.5 + noise() * Math.exp(-t * 900) * 0.25),
  tick: () => {
    const bp = svf('bp', 3);
    const f = 2600 + random() * 1400;
    return synth(0.025, t => bp(noise(), f) * Math.exp(-t * 300) * 1.4);
  },
  pop: () => {
    let phase = 0;
    return synth(0.12, t => {
      phase += (TAU * (520 + 900 * Math.min(1, t / 0.04))) / SR;
      return Math.sin(phase) * Math.exp(-t * 32) * 0.6;
    });
  },
  blip: midi => {
    const f = hz(midi);
    return synth(0.07, t => ((t * f) % 1 < 0.5 ? 1 : -1) * Math.exp(-t * 45) * 0.22);
  },
  thud: () => synth(0.25, t => Math.sin(TAU * (90 + 60 * Math.exp(-t * 30)) * t) * Math.exp(-t * 16) * 0.8),
};

// ───────── 混音 ─────────

/** 一次混音：各轨道两声道缓冲、混响发送，以及踩在底鼓上的侧链压缩。 */
function createMix(beats) {
  const length = Math.ceil(sec(beats) * SR);
  const bus = () => ({ L: new Float32Array(length), R: new Float32Array(length) });
  const mix = { length, buses: { drums: bus(), duck: bus(), keys: bus(), fx: bus() }, verb: new Float32Array(length), kicks: [] };
  /** 在某拍放一段样本：bus 为轨道，pan 为 -1（左）到 1（右），send 为混响发送量。 */
  mix.put = (samples, beat, { bus: name = 'keys', gain = 1, pan = 0, send = 0 } = {}) => {
    const target = mix.buses[name];
    const l = gain * Math.cos(((pan + 1) * Math.PI) / 4);
    const r = gain * Math.sin(((pan + 1) * Math.PI) / 4);
    const start = Math.round(sec(beat) * SR);
    for (let i = 0; i < samples.length; i++) {
      const j = start + i;
      if (j < 0 || j >= length) continue;
      target.L[j] += samples[i] * l;
      target.R[j] += samples[i] * r;
      if (send) mix.verb[j] += samples[i] * gain * send;
    }
  };
  mix.play = (name, beat, args = [], options = {}) => mix.put(INSTRUMENTS[name](...args), beat, options);
  return mix;
}

/** 简化的 Freeverb：四组梳状滤波加两级全通，左右声道延时略错开。 */
function reverb(input) {
  const out = { L: new Float32Array(input.length), R: new Float32Array(input.length) };
  for (const [channel, spread] of [['L', 0], ['R', 23]]) {
    const combs = [1116, 1188, 1277, 1356].map(d => ({ buf: new Float32Array(d + spread), i: 0, store: 0 }));
    const passes = [556, 441].map(d => ({ buf: new Float32Array(d + spread), i: 0 }));
    for (let n = 0; n < input.length; n++) {
      let sum = 0;
      for (const c of combs) {
        const y = c.buf[c.i];
        c.store = y * 0.78 + c.store * 0.22;
        c.buf[c.i] = input[n] * 0.4 + c.store * 0.84;
        c.i = (c.i + 1) % c.buf.length;
        sum += y;
      }
      for (const a of passes) {
        const y = a.buf[a.i];
        a.buf[a.i] = sum + y * 0.5;
        a.i = (a.i + 1) % a.buf.length;
        sum = y - sum;
      }
      out[channel][n] = sum * 0.25;
    }
  }
  return out;
}

/** 总线：侧链、混响、轻度饱和，峰值压到 -1 dBFS，结尾 0.4 秒淡出防止爆音。 */
function master(mix, levels) {
  const { length, buses, kicks } = mix;
  const wet = reverb(mix.verb);
  const L = new Float32Array(length);
  const R = new Float32Array(length);
  const sorted = [...kicks].sort((a, b) => a - b).map(b => sec(b));
  let k = -1;
  for (let i = 0; i < length; i++) {
    const t = i / SR;
    while (k + 1 < sorted.length && sorted[k + 1] <= t) k++;
    const duck = k >= 0 ? 1 - 0.55 * Math.exp(-(t - sorted[k]) / 0.12) : 1;
    for (const [out, ch] of [[L, 'L'], [R, 'R']]) {
      const v = buses.drums[ch][i] * levels.drums + buses.duck[ch][i] * levels.duck * duck + buses.keys[ch][i] * levels.keys + buses.fx[ch][i] * levels.fx + wet[ch][i] * levels.verb;
      out[i] = Math.tanh(v * 1.15);
    }
  }
  let peak = 0;
  for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const gain = 0.89 / peak;
  const fade = Math.round(0.4 * SR);
  for (let i = 0; i < length; i++) {
    const g = gain * Math.min(1, (length - i) / fade);
    L[i] *= g;
    R[i] *= g;
  }
  return { L, R };
}

function writeWav(path, { L, R }) {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 4, 40);
  const clip = v => Math.max(-1, Math.min(1, v));
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(clip(L[i]) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(clip(R[i]) * 32767), 46 + i * 4);
  }
  writeFileSync(path, buf);
}

// ───────── 编曲 ─────────

const CHORDS = {
  F: { root: 41, tones: [53, 57, 60, 64] },
  G: { root: 43, tones: [55, 59, 62, 64] },
  Em: { root: 40, tones: [52, 55, 59, 62] },
  Am: { root: 45, tones: [57, 60, 64, 67] },
  C: { root: 36, tones: [60, 64, 67, 71, 74] },
  // 教程用的降 B 大调
  Bb: { root: 46, tones: [58, 62, 65, 69] },
  Gm: { root: 43, tones: [55, 58, 62, 65] },
  Eb: { root: 39, tones: [51, 55, 58, 62] },
  F6: { root: 41, tones: [53, 57, 60, 62] },
  Dm: { root: 38, tones: [50, 53, 57, 60] },
  Bb9: { root: 34, tones: [58, 62, 65, 69, 72] },
  // 全功能讲解用的 G 大调
  Am9: { root: 45, tones: [57, 60, 64, 67, 71] },
  D9: { root: 38, tones: [54, 60, 64, 66] },
  Gmaj7: { root: 43, tones: [55, 59, 62, 66] },
  Em9: { root: 40, tones: [55, 59, 62, 66] },
  Cmaj7: { root: 36, tones: [55, 59, 60, 64] },
  Bm7: { root: 47, tones: [54, 57, 59, 62] },
  Gmaj9: { root: 31, tones: [59, 62, 66, 69, 74] },
};
// 教程的主旋律：四小节一轮，降 B 五声音阶；“短短长、短长”取自 Glo-bal-Var-Up-date 的音节，[拍, 音高]
const HOOK = [
  [0, 74], [0.5, 77], [1, 79], [2.5, 77], [3, 82],
  [4, 79], [4.5, 77], [5, 74], [6.5, 72], [7, 70],
  [8, 74], [8.5, 77], [9, 79], [10.5, 82], [11, 84],
  [12, 82], [12.5, 79], [13, 77], [14.5, 74], [15, 72],
];
// 全功能讲解的主旋律：四小节一轮，G 大调；三个音一组对应 G-V-U，每组从后半拍切进来，[拍, 音高]
const FEATURES_HOOK = [
  [0.5, 79], [1, 83], [1.5, 86], [3, 83],
  [4.5, 78], [5, 81], [5.5, 84], [7, 81],
  [8.5, 79], [9, 83], [9.5, 86], [10.5, 88], [11.5, 86],
  [12.5, 83], [13, 81], [13.5, 79], [15, 76],
];
const PENTA = [72, 74, 76, 79, 81, 84, 86, 88];

/** 段落风格按小节取：小节第一拍落在哪段就用哪段，换段总在小节线上。 */
const styleOf = (sections, beat) => {
  const barStart = Math.floor(beat / 4) * 4;
  return sections.find(s => barStart >= s.from && barStart < s.to)?.style ?? sections.at(-1).style;
};
const chordOf = (chords, beat) => CHORDS[chords[Math.min(chords.length - 1, Math.floor(beat / 4))]];
const inWindows = (windows, beat) => windows.some(([from, to]) => beat >= from && beat < to);

/** 按段落风格铺鼓、贝斯、和声和主旋律；每拍判断一次。 */
function arrangeBed(mix, video, styles, hook = HOOK) {
  const { chords, sections, streams } = video.music;
  for (let beat = 0; beat < video.beats; beat++) {
    const style = styles[styleOf(sections, beat)];
    const chord = chordOf(chords, beat);
    const inBar = beat % 4;
    if (style.kick) for (const off of style.kick(inBar)) {
      mix.play(style.softKick ? 'softKick' : 'kick', beat + off, [], { bus: 'drums', gain: style.kickGain ?? 1 });
      mix.kicks.push(beat + off);
    }
    if (style.clap && (inBar === 1 || inBar === 3)) mix.play(style.clap, beat, [], { bus: 'drums', gain: style.clapGain ?? 0.55, send: 0.15 });
    if (style.hats) for (const [off, open] of style.hats) mix.play('hat', beat + off, [open], { bus: 'drums', gain: (open ? 0.22 : 0.16) * (style.hatGain ?? 1), pan: 0.25 });
    if (style.shaker) for (const off of [0, 0.25, 0.5, 0.75]) mix.play('shaker', beat + off + (off % 0.5 ? 0.03 : 0), [], { bus: 'drums', gain: off % 0.5 ? 0.1 : 0.06, pan: -0.3 });
    if (style.bass) style.bass(mix, beat, inBar, chord);
    if (inBar === 0 && style.pad) mix.play('pad', beat, [chord.tones, sec(4)], { bus: 'duck', gain: style.pad, send: 0.35 });
    if (style.ep) for (const [off, len] of style.ep(inBar)) chord.tones.forEach((m, i) => mix.play('ep', beat + off + i * 0.012, [m, sec(len)], { bus: 'keys', gain: 0.16, pan: (i - 1.5) * 0.2, send: 0.25 }));
    if (style.hook) for (const [b, m] of hook) if (Math.floor(b) === beat % 16) mix.play(style.hook, beat + (b - Math.floor(b)), [m], { bus: 'keys', gain: style.hookGain, send: 0.35 });
    if (style.strum) chord.tones.forEach((m, i) => mix.play('pluck', beat + 0.5 + i * 0.02, [m + 12], { bus: 'keys', gain: style.strum, pan: (i - 1.5) * 0.25, send: 0.2 }));
    if (style.sparkle) for (const off of [0, 0.25, 0.5, 0.75]) mix.play('bell', beat + off, [chord.tones[(beat * 4 + off * 4) % chord.tones.length] + 24], { bus: 'keys', gain: 0.07, pan: off < 0.5 ? -0.5 : 0.5, send: 0.3 });
    // 回复逐字出现时的琶音，停了就收
    if (inWindows(streams, beat)) for (const off of [0, 0.25, 0.5, 0.75]) {
      const m = chord.tones[(beat * 4 + off * 4) % chord.tones.length] + 12;
      mix.play('pluck', beat + off, [m], { bus: 'keys', gain: 0.2, pan: off % 0.5 ? 0.4 : -0.4, send: 0.15 });
      mix.play('pluck', beat + off + 0.75, [m], { bus: 'keys', gain: 0.07, pan: off % 0.5 ? -0.5 : 0.5 });
    }
  }
}

const bassRoot = gain => (mix, beat, inBar, chord) => {
  if (inBar === 0 || inBar === 2) mix.play('bass', beat, [chord.root + (inBar === 2 ? 7 : 0), sec(1.8)], { bus: 'duck', gain });
};
const bassEighths = gain => (mix, beat, inBar, chord) => {
  for (const off of [0, 0.5]) mix.play('bass', beat + off, [chord.root + (off ? 12 : 0), sec(0.42)], { bus: 'duck', gain });
};
/** 切分的跳跃贝斯：根音、八度和经过音，每小节一轮。 */
const bassFunk = gain => (mix, beat, inBar, chord) => {
  const steps = [[[0, 0, 0.4], [0.75, 12, 0.2]], [[0.5, 0, 0.35]], [[0, 7, 0.4], [0.75, 12, 0.2]], [[0.5, 10, 0.2], [0.75, 11, 0.2]]][inBar];
  for (const [off, up, len] of steps) mix.play('bass', beat + off, [chord.root + up, sec(len)], { bus: 'duck', gain });
};
const fourOnFloor = () => [0];
const halfTime = inBar => (inBar === 0 || inBar === 2 ? [0] : []);
const offbeatHats = [[0.5, false]];
const busyHats = [[0.5, false], [0.25, false], [0.75, false]];
const epHalf = inBar => (inBar === 0 || inBar === 2 ? [[0, 1.8]] : []);

const PROMO_STYLES = {
  intro: { ep: epHalf, pad: 0.22, shaker: true },
  build: { ep: epHalf, pad: 0.26, kick: halfTime, hats: offbeatHats, bass: bassRoot(0.5) },
  drop: { kick: fourOnFloor, clap: 'clap', hats: busyHats, bass: bassEighths(0.55), pad: 0.3, ep: epHalf },
  peak: { kick: fourOnFloor, clap: 'clap', hats: [[0.5, true], [0.25, false], [0.75, false]], bass: bassEighths(0.6), pad: 0.32, sparkle: true },
  end: {},
};

// 教程：木质原声编制——沙锤、反拍拨弦、马林巴和卡林巴轮流奏主旋律
const TUTORIAL_STYLES = {
  intro: { pad: 0.22, strum: 0.09, shaker: true },
  walk: { kick: halfTime, softKick: true, kickGain: 0.7, clap: 'rim', clapGain: 0.32, shaker: true, strum: 0.11, bass: bassRoot(0.42), pad: 0.12 },
  walk2: { kick: halfTime, softKick: true, kickGain: 0.75, clap: 'rim', clapGain: 0.34, shaker: true, strum: 0.11, bass: bassRoot(0.44), pad: 0.12, hook: 'marimba', hookGain: 0.17 },
  breeze: { kick: inBar => (inBar === 0 ? [0] : []), softKick: true, kickGain: 0.6, shaker: true, strum: 0.1, bass: bassRoot(0.38), pad: 0.18, hook: 'kalimba', hookGain: 0.2 },
  finale: { kick: fourOnFloor, softKick: true, clap: 'clap', clapGain: 0.36, shaker: true, strum: 0.13, bass: bassEighths(0.42), pad: 0.24, hook: 'bell', hookGain: 0.2 },
  end: {},
};

// 全功能讲解：city pop——电钢切分和弦、跳跃贝斯、拍手；每章换主奏乐器，章节卡处抽掉鼓
const epStabs = inBar => [[[0, 0.7]], [[0.5, 0.35]], [[0.5, 0.7]], [[0.75, 0.3]]][inBar];
const popKick = inBar => [[0], [], [0, 0.75], []][inBar];
const pop = { kick: popKick, kickGain: 0.8, clap: 'clap', clapGain: 0.3, hats: busyHats, hatGain: 0.8, bass: bassFunk(0.42), ep: epStabs, pad: 0.1 };
const FEATURES_STYLES = {
  intro: { ep: epHalf, pad: 0.2, hats: offbeatHats, hatGain: 0.7 },
  // 章节卡：只留和弦长音，下一小节鼓再进
  card: { ep: inBar => (inBar === 0 ? [[0, 3.6]] : []), pad: 0.24 },
  groove: { ...pop },
  vibes: { ...pop, hook: 'bell', hookGain: 0.13 },
  kalimba: { ...pop, clap: 'rim', hook: 'kalimba', hookGain: 0.18 },
  pluck: { ...pop, hats: [[0.5, true], [0.25, false], [0.75, false]], hatGain: 0.6, hook: 'pluck', hookGain: 0.16 },
  easy: { kick: halfTime, softKick: true, kickGain: 0.7, clap: 'rim', clapGain: 0.28, shaker: true, bass: bassRoot(0.38), ep: epStabs, pad: 0.14 },
  finale: { ...pop, kick: fourOnFloor, clapGain: 0.36, pad: 0.2, hook: 'bell', hookGain: 0.17, sparkle: true },
  end: {},
};

/** 结尾的和弦：一记底鼓加冲击，主和弦长音。 */
function finalChord(mix, beat, { root, tones }) {
  mix.play('impact', beat, [], { bus: 'fx', gain: 0.6, send: 0.4 });
  mix.play('kick', beat, [], { bus: 'drums' });
  mix.play('pad', beat, [tones, sec(3.5)], { bus: 'keys', gain: 0.3, send: 0.5 });
  tones.forEach((m, i) => mix.play('ep', beat + i * 0.03, [m, sec(3)], { bus: 'keys', gain: 0.2, send: 0.4 }));
  mix.play('bass', beat, [root + 12, sec(3)], { bus: 'keys', gain: 0.4 });
}

const chime = (mix, beat, notes, gain = 0.26, step = 0.12) => notes.forEach((m, i) => mix.play('bell', beat + i * step, [m], { bus: 'fx', gain, pan: (i - (notes.length - 1) / 2) * 0.3, send: 0.4 }));

function promoMusic() {
  const { at } = PROMO;
  const mix = createMix(PROMO.beats);
  arrangeBed(mix, PROMO, PROMO_STYLES);
  // 走路的脚步：每半拍一个木琴音
  for (let b = 0; b < 4; b += 0.5) mix.play('marimba', b, [b % 1 ? 67 : 72], { bus: 'fx', gain: 0.18, pan: -0.6 + b * 0.3 });
  chime(mix, at.titleIn, [72, 76, 79, 84]);
  for (const b of at.titleHops) mix.play('boing', b - 0.5, [72], { bus: 'fx', gain: 0.35 });
  // 跳向角色卡的四跳：音阶上行，同时卡上的 stat_data 闪一下
  PROMO.clawd.filter(key => key[3] === 'hop').forEach((key, i) => mix.play('marimba', key[0], [[72, 76, 79, 84][i]], { bus: 'fx', gain: 0.35, send: 0.2 }));
  for (const b of at.mvuFlash) mix.play('blip', b, [88], { bus: 'fx', gain: 0.5 });
  mix.play('pop', at.question, [], { bus: 'fx', gain: 0.5 });
  for (let i = 0; i < 6; i++) mix.play('bell', at.bookGlow + i * 0.125, [PENTA[i + 2] + 12], { bus: 'fx', gain: 0.12, pan: i % 2 ? 0.5 : -0.5, send: 0.5 });
  mix.play('riser', at.drop - 4, [sec(4)], { bus: 'fx', gain: 0.45, send: 0.2 });
  for (let b = at.drop - 2; b < at.drop; b += 0.25) mix.play('snare', b, [], { bus: 'drums', gain: 0.2 + (b - at.drop + 2) * 0.2 });
  mix.play('impact', at.drop, [], { bus: 'fx', gain: 0.75, send: 0.4 });
  mix.play('hat', at.drop, [true], { bus: 'drums', gain: 0.45, send: 0.3 });
  // 更新块逐行露出：数码短音；收起时向下的风声，状态栏更新时的钟声
  const lines = 7;
  for (let i = 0; i < lines; i++) mix.play('blip', at.blockFrom + (i * (at.blockTo - at.blockFrom)) / lines, [84 + (i % 3) * 3], { bus: 'fx', gain: 0.6, pan: (i % 2 ? 0.3 : -0.3) });
  mix.play('whoosh', at.blockHide - 0.5, [sec(0.7), false], { bus: 'fx', gain: 0.45 });
  chime(mix, at.blockHide, [76, 79, 84, 88], 0.3, 0.1);
  mix.play('pop', at.bagPop, [], { bus: 'fx', gain: 0.5 });
  for (const b of at.rootRows) mix.play('marimba', b, [79], { bus: 'fx', gain: 0.25 });
  // 两个根同时写入：左右各一声钟
  mix.play('bell', at.bothWrite, [84], { bus: 'fx', gain: 0.35, pan: -0.6, send: 0.4 });
  mix.play('bell', at.bothWrite, [88], { bus: 'fx', gain: 0.35, pan: 0.6, send: 0.4 });
  mix.play('whoosh', at.bothWrite + 3.5, [sec(1), true], { bus: 'fx', gain: 0.35 });
  at.beams.forEach((b, i) => mix.play('bell', b, [[84, 88, 91][i]], { bus: 'fx', gain: 0.32, pan: [-0.6, 0, 0.6][i], send: 0.45 }));
  at.shareHops.forEach((b, i) => mix.play('boing', b - 0.5, [[72, 74, 76, 79][i]], { bus: 'fx', gain: 0.3 }));
  for (let b = at.themes[0][0] - 1; b < at.themes[0][0]; b += 0.25) mix.play('snare', b, [], { bus: 'drums', gain: 0.35 });
  mix.play('whoosh', at.themes[0][0] - 1, [sec(1), true], { bus: 'fx', gain: 0.4 });
  for (const [b] of at.themes) {
    mix.play('hat', b, [true], { bus: 'drums', gain: 0.4, send: 0.3 });
    mix.play('whoosh', b - 0.25, [sec(0.4), true], { bus: 'fx', gain: 0.25 });
  }
  finalChord(mix, at.finalChord, CHORDS.C);
  at.waves.forEach((b, i) => mix.play('kalimba', b, [[84, 79, 84][i]], { bus: 'fx', gain: 0.3, send: 0.3 }));
  return master(mix, { drums: 0.95, duck: 0.8, keys: 0.8, fx: 0.85, verb: 1 });
}

function tutorialMusic() {
  const { at, taps, plays, shots } = TUTORIAL;
  const when = Object.fromEntries(taps.map(([beat, id]) => [id, beat]));
  const mix = createMix(TUTORIAL.beats);
  arrangeBed(mix, TUTORIAL, TUTORIAL_STYLES);
  chime(mix, at.titleIn, [70, 74, 77, 82], 0.22);
  // 每进入新的一步：两声上行
  shots.filter((shot, i) => shot.step && shot.step !== shots[i - 1]?.step).forEach(shot => chime(mix, shot.from, [77, 82], 0.2, 0.15));
  for (const [beat] of taps) mix.play('click', beat, [], { bus: 'fx', gain: 0.55 });
  // 包文件：出现、拖起、放下
  const [grab, release] = at.drag;
  for (const b of [at.fileShow, grab]) mix.play('pop', b, [], { bus: 'fx', gain: 0.27 });
  mix.play('whoosh', grab, [sec(release - grab), true], { bus: 'fx', gain: 0.18 });
  mix.play('thud', release, [], { bus: 'fx', gain: 0.4 });
  // 打字：每个字一声
  for (const [from, to, id, kind] of plays) {
    if (kind !== 'typing') continue;
    const count = playCount(tutorialCapture.frames, id);
    for (let k = 0; k < count; k++) mix.play('tick', from + ((to - from) * k) / count, [], { bus: 'fx', gain: 0.4, pan: (random() - 0.5) * 0.4 });
  }
  mix.play('pop', at.paste, [], { bus: 'fx', gain: 0.4 });
  // 抽屉、弹窗、面板的开合
  for (const id of ['extOpen', 'addScript', 'wiOpen', 'panelOpen', 'panelOpen2', 'rawOpen']) mix.play('whoosh', when[id], [sec(0.35), true], { bus: 'fx', gain: 0.16 });
  for (const id of ['extClose', 'editorOk', 'wiClose', 'panelClose', 'panelClose2', 'rawClose']) mix.play('whoosh', when[id], [sec(0.3), false], { bus: 'fx', gain: 0.12 });
  for (const id of ['swipeTo2', 'swipeTo1']) mix.play('whoosh', when[id], [sec(0.4), id === 'swipeTo2'], { bus: 'fx', gain: 0.22 });
  for (const id of ['wandOpen', 'wiPick']) mix.play('pop', when[id], [], { bus: 'fx', gain: 0.27 });
  // 每次有结果：启用、导入完成、状态栏刷新、保存
  chime(mix, when.enable, [82, 86], 0.2, 0.1);
  chime(mix, when.importClick + 0.5, [70, 74, 77, 82], 0.24);
  chime(mix, at.status, [74, 77, 82, 86], 0.24, 0.1);
  chime(mix, at.status2, [74, 77, 82], 0.2, 0.1);
  chime(mix, when.save + 0.5, [77, 82, 86], 0.24, 0.1);
  at.checklist.forEach((b, i) => mix.play('bell', b, [[82, 84, 86, 89, 94][i]], { bus: 'fx', gain: 0.3, send: 0.35 }));
  chime(mix, at.finale, [70, 74, 77, 82, 86], 0.22, 0.08);
  finalChord(mix, TUTORIAL.beats - 4, CHORDS.Bb9);
  return master(mix, { drums: 0.75, duck: 0.7, keys: 0.66, fx: 1, verb: 0.9 });
}

function featuresMusic() {
  const { at, taps, plays, shows, beats } = FEATURES;
  const mix = createMix(beats);
  arrangeBed(mix, FEATURES, FEATURES_STYLES, FEATURES_HOOK);
  chime(mix, at.titleIn, [67, 71, 74, 78], 0.22);
  // 章节卡：风声带出，G-V-U 三个音
  for (const b of at.cards) {
    mix.play('whoosh', b - 0.5, [sec(0.8), true], { bus: 'fx', gain: 0.22 });
    chime(mix, b + 0.5, [79, 83, 86], 0.2, 0.25);
  }
  for (const [beat, id] of taps) {
    mix.play('click', beat, [], { bus: 'fx', gain: 0.5 });
    if (/^(panelOpen|importPick)/.test(id)) mix.play('whoosh', beat, [sec(0.35), true], { bus: 'fx', gain: 0.16 });
    if (/^panelClose/.test(id)) mix.play('whoosh', beat, [sec(0.3), false], { bus: 'fx', gain: 0.12 });
    if (/^swipe/.test(id)) mix.play('whoosh', beat, [sec(0.4), id === 'swipeTo2'], { bus: 'fx', gain: 0.22 });
    if (/^(menuOpen|move\d|addOpen|moreOpen|modelOpen|newCategory)/.test(id)) mix.play('pop', beat, [], { bus: 'fx', gain: 0.22 });
    if (/^(save|categorySave|schemaSave|replayOk|clearOk|packExport|update|report)$/.test(id)) chime(mix, beat + 0.5, [74, 79, 83], 0.22, 0.1);
  }
  // 换主题：每换一套，音阶往上走一级
  taps.filter(([, id]) => id.startsWith('theme.')).forEach(([beat], i) => mix.play('kalimba', beat, [[79, 81, 83, 86, 88, 91][i]], { bus: 'fx', gain: 0.3, send: 0.35 }));
  // 打字：每个字一声
  for (const [from, to, id, kind] of plays) {
    if (kind !== 'typing') continue;
    const count = playCount(featuresCapture.frames, id);
    for (let k = 0; k < count; k++) mix.play('tick', from + ((to - from) * k) / count, [], { bus: 'fx', gain: 0.4, pan: (random() - 0.5) * 0.4 });
  }
  for (const [beat, id] of shows) {
    if (/^(status|parsedAgain)/.test(id)) chime(mix, beat, [71, 74, 79, 83], 0.22, 0.1);
    if (id === 'parsing') mix.play('pop', beat, [], { bus: 'fx', gain: 0.22 });
  }
  at.phones.forEach((b, i) => mix.play('marimba', b, [[74, 79, 83][i]], { bus: 'fx', gain: 0.32, pan: (i - 1) * 0.5, send: 0.3 }));
  at.checklist.forEach((b, i) => mix.play('bell', b, [[74, 76, 79, 81, 83, 86, 88, 91, 95][i]], { bus: 'fx', gain: 0.26, send: 0.35 }));
  chime(mix, at.finale, [67, 71, 74, 79, 83], 0.22, 0.08);
  finalChord(mix, beats - 4, CHORDS.Gmaj9);
  return master(mix, { drums: 0.75, duck: 0.72, keys: 0.66, fx: 1, verb: 0.9 });
}

mkdirSync(new URL('../public/', import.meta.url), { recursive: true });
// 可以只生成一支：npm run music -- features
const MUSIC = { promo: promoMusic, tutorial: tutorialMusic, features: featuresMusic };
const only = process.argv[2];
assert.ok(!only || MUSIC[only], `没有名为 ${only} 的配乐`);
for (const [name, make] of Object.entries(MUSIC).filter(([name]) => !only || name === only)) {
  const started = Date.now();
  const audio = make();
  writeWav(new URL(`../public/${name}.wav`, import.meta.url), audio);
  console.log(`${name}.wav  ${(audio.L.length / SR).toFixed(2)} 秒  用时 ${((Date.now() - started) / 1000).toFixed(1)} 秒`);
}
