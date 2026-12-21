'use strict';

// 48 kHz mono. Every pluck, tap and page turn is generated here, with no samples.
const SR = 48000, TAU = 2 * Math.PI;
const ticks = t => Math.round(t * SR);
const clamp = x => Math.min(1, Math.max(0, x));
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

function score(put, duration) {
  const beat = 60 / 106;
  // Root, then four notes for the felt keys. An eight-bar question and answer.
  const chords = [
    [38, 53, 57, 60, 64], [34, 53, 57, 62, 65],
    [36, 52, 55, 62, 64], [33, 52, 55, 58, 61],
    [31, 53, 57, 58, 62], [29, 52, 57, 60, 65],
    [34, 53, 57, 62, 65], [33, 52, 55, 59, 61],
  ];
  const cache = new Map();
  function note(at, midi, level, kind = 'key') {
    const id = midi + kind;
    if (!cache.has(id)) {
      const bass = kind === 'bass', wood = kind === 'wood';
      const len = wood ? .092 : bass ? .71 : 1.5;
      const w = TAU * hz(midi), out = new Float32Array(ticks(len));
      for (let i = 0; i < out.length; i++) {
        const t = i / SR, a = w * t;
        const attack = clamp(t / (wood ? .0017 : bass ? .006 : .009));
        const shape = attack * clamp((len - t) / .025);
        // Slight inharmonicity in the wood and a faster decay for upper partials.
        out[i] = shape * (wood
          ? Math.exp(-56 * t) * (Math.sin(a) + .42 * Math.sin(2.61 * a))
          : Math.exp(-(bass ? 5.2 : 3.8) * t) *
            (Math.sin(a + .08 * Math.sin(a)) + .18 * Math.sin(a * 1.002)
            + Math.exp(-11 * t) * ((bass ? .55 : .32) * Math.sin(a * 2.003)
            + .17 * Math.sin(a * 3.01))));
      }
      cache.set(id, out);
    }
    const tone = cache.get(id);
    put(at, tone.length, i => level * tone[i]);
  }
  const last = Math.max(0, duration - 1.18);
  for (let bar = 0; bar * 4 * beat < last; bar++) {
    const c = chords[bar % 8], b = bar * 4 * beat;
    const play = (offset, midi, level, kind) => {
      const t = b + beat * offset;
      if (t < last - .16) note(t, midi, level, kind);
    };
    play(0, c[0], .087, 'bass');
    play(1.74, c[0] + 12, .039, 'bass');
    if (bar % 4 !== 3) play(2.53, c[0] + 7, .049, 'bass');
    const pattern = [[1, 3, 4, 2], [2, 4, 3, 1], [1, 2, 4, 3], [3, 2, 1, 4]][bar % 4];
    for (let i = 0; i < 4; i++) {
      if ((bar % 4 === 3 && i > 1) || (bar % 8 === 6 && i === 1)) continue;
      const t = [.03, .78, 2.02, 3.24][i];
      const m = c[pattern[i]] + (bar % 8 === 5 && i === 1 ? 12 : 0);
      play(t, m, [.041, .026, .035, .022][i]);
      play(t + .375, m, .006);
    }
    play(1.01, 67, .027, 'wood');
    play(3.008, 62, .033, 'wood');
    if (bar % 2 === 0) play(3.52, 71, .015, 'wood');
  }
  note(last, 38, .061, 'bass');
  [53, 57, 64, 69].forEach((m, j) => note(last + .059 * j, m, .029));
}

function paper(put, scenes) {
  let seed = 0x39725c;
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
  function swipe(at, length) {
    let a = 0, b = 0, flutter = 0;
    const n = ticks(length);
    put(at - length * .59, n, i => {
      const x = i / n, v = noise();
      a += .26 * (v - a);
      b += .055 * (a - b);
      flutter += .012 * (noise() - flutter);
      const envelope = Math.sin(Math.PI * x) ** 2;
      return .064 * envelope * (.72 + 3.4 * Math.abs(flutter)) * (a - b);
    });
  }
  function impact(at, weight) {
    let low = 0;
    put(at, ticks(.21), i => {
      const t = i / SR;
      low += .32 * (noise() - low);
      const thud = Math.sin(TAU * (102 * t + 2.6 * (1 - Math.exp(-39 * t))));
      const clack = .53 * Math.sin(TAU * 468 * t) + 1.42 * low;
      return weight * clamp(t / .0018) * clamp((.21 - t) / .015) *
        (thud * Math.exp(-25 * t) + clack * Math.exp(-89 * t));
    });
  }
  let previous = -Infinity;
  for (const scene of scenes) {
    if (!Number.isFinite(scene.start)) continue;
    if (scene.start > .14 && scene.start - previous > .48) {
      if (scene.layout === 'quote') {
        impact(scene.start + .035, .066);
        impact(scene.start + .115, .034);
      } else if (scene.layout === 'duel') {
        impact(scene.start + .045, .087);
      } else {
        swipe(scene.start, (scene.layout === 'document' ? .31 : .205) + noise() * .04);
      }
      previous = scene.start;
    }
    if (scene.object === 'typewriter') {
      for (const t of [.18, .28, .53, .69]) impact(scene.start + t, .043);
    }
    if (scene.stamp) impact(scene.start + (scene.hit ?? .55), .175);
    else if (scene.layout === 'cover' || scene.layout === 'end') impact(scene.start + .11, .069);
  }
}

module.exports = function mix({pcm, scenes = [], music = false, foley = false}) {
  if (!pcm.length || (!music && !foley)) return pcm;
  const extra = new Float32Array(pcm.length);
  const put = (t, n, wave) => {
    const start = ticks(t);
    const end = Math.min(n, pcm.length - start);
    for (let i = Math.max(0, -start); i < end; i++) extra[start + i] += wave(i);
  };
  if (music) score(put, pcm.length / SR);
  if (foley) paper(put, scenes);
  // 20 ms voice lookahead, fast ducking, slow release. Keep narration intact
  // through the musical tail; only de-click its very last 8 ms.
  let gain = 1;
  const win = ticks(.02);
  for (let b = 0; b < pcm.length; b += win) {
    let energy = 0;
    const end = Math.min(pcm.length, b + win);
    for (let j = b; j < Math.min(pcm.length, b + 2 * win); j++) energy += pcm[j] ** 2;
    const target = 1 - .34 * clamp(Math.sqrt(energy / (2 * win)) / .064);
    const step = (target - gain) * (target < gain ? .57 : .064) / win;
    for (let i = b; i < end; i++) {
      gain += step;
      const tail = pcm.length - 1 - i;
      const bed = extra[i] * gain * clamp(i / 720) * clamp(tail / 29000);
      const s = (pcm[i] * 1.12 + bed * 1.24) * clamp(i / 120) * clamp(tail / 384);
      pcm[i] = Math.abs(s) < .84 ? s : Math.sign(s) *
        (.84 + .12 * Math.tanh((Math.abs(s) - .84) / .12));
    }
  }
  return pcm;
};
