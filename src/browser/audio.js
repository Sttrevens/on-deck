import { readAudio } from './resources.js';

// Build a synthetic club/room impulse response so headphone muffling & backstage
// isolation sound like real physical acoustic enclosure instead of a dry lowpass cut.
function buildRoomImpulse(context, durationSec = 1.15, decay = 2.6) {
  const rate = context.sampleRate;
  const length = Math.ceil(rate * durationSec);
  const impulse = context.createBuffer(2, length, rate);
  let seed = 918273645;
  const rnd = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return (seed / 2147483648) - 1;
  };
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay) * (1 - Math.exp(-i / (rate * 0.012)));
      // Smooth low-passed tail mimicking warm wood/club walls
      lp = lp * 0.72 + rnd() * 0.28;
      data[i] = lp * env;
    }
  }
  return impulse;
}

export function createAudioDriver(context) {
  const buffers = new Map(), voices = new Map();
  let generation = 1, disposed = false, accentSerial = 0;

  // Master bus with soft peak limiter so layered pads/reverb never clip.
  const master = context.createGain();
  master.gain.value = 0.7;
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 12;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.18;
  master.connect(limiter);
  limiter.connect(context.destination);

  // Dual-stage cascaded lowpass (24dB/oct) + low-shelf chest-bass boost + room convolver send.
  const roomFilterA = context.createBiquadFilter();
  const roomFilterB = context.createBiquadFilter();
  const muffleFilterA = context.createBiquadFilter();
  const muffleFilterB = context.createBiquadFilter();
  const bassBody = context.createBiquadFilter();
  const music = context.createGain();
  const roomGain = context.createGain();
  const dryBus = context.createGain();
  const wetBus = context.createGain();
  const convolver = context.createConvolver();
  convolver.buffer = buildRoomImpulse(context);

  for (const f of [roomFilterA, roomFilterB, muffleFilterA, muffleFilterB]) {
    f.type = 'lowpass';
    f.frequency.value = 20000;
    f.Q.value = 0.85;
  }
  bassBody.type = 'lowshelf';
  bassBody.frequency.value = 125;
  bassBody.gain.value = 0;

  dryBus.gain.value = 0.96;
  wetBus.gain.value = 0.04;

  // Signal path: source -> roomFilterA -> roomFilterB -> muffleFilterA -> muffleFilterB -> bassBody -> music -> roomGain -> (dry + wet reverb) -> master
  roomFilterA.connect(roomFilterB);
  roomFilterB.connect(muffleFilterA);
  muffleFilterA.connect(muffleFilterB);
  muffleFilterB.connect(bassBody);
  bassBody.connect(music);
  music.connect(roomGain);
  roomGain.connect(dryBus);
  roomGain.connect(convolver);
  convolver.connect(wetBus);
  dryBus.connect(master);
  wetBus.connect(master);

  // Dedicated subtle reverb send for the 9 DJ performance pads so jamming feels live in the club.
  const padDry = context.createGain();
  const padWet = context.createGain();
  padDry.gain.value = 0.88;
  padWet.gain.value = 0.22;
  padDry.connect(master);
  padWet.connect(convolver);

  let lastOpenness = -1;
  let lastMuffle = 0;

  function updateRoomBlend(at, ramp = 0.14) {
    const isolation = Math.max(1 - (lastOpenness < 0 ? 1 : lastOpenness), lastMuffle);
    // Boost warm low-end chest thump & room reverb tail as sound becomes muffled (headphone-off or backstage).
    const bassBoost = isolation * 6.2;
    const wet = 0.04 + isolation * 0.40;
    const dry = 0.96 - isolation * 0.26;
    bassBody.gain.setTargetAtTime(bassBoost, at, Math.max(0.03, ramp * 0.5));
    wetBus.gain.setTargetAtTime(wet, at, Math.max(0.03, ramp * 0.5));
    dryBus.gain.setTargetAtTime(dry, at, Math.max(0.03, ramp * 0.5));
  }

  function stopGeneration(id) {
    for (const [key, v] of voices) {
      if (v.generation === id) {
        try { v.source.stop(); } catch {}
        try { v.source.disconnect(); } catch {}
        voices.delete(key);
      }
    }
  }

  function reset(next) {
    for (const v of [...voices.values()]) stopGeneration(v.generation);
    generation = next;
    const t = context.currentTime;
    for (const p of [music.gain, muffleFilterA.frequency, muffleFilterB.frequency]) {
      p.cancelScheduledValues(t);
    }
    lastMuffle = 0;
    updateRoomBlend(t, 0.05);
  }

  function track(source, id, gen) {
    const key = `${gen}:${id}`, record = { source, generation: gen };
    voices.set(key, record);
    source.onended = () => {
      try { source.disconnect(); } catch {}
      if (voices.get(key) === record) voices.delete(key);
    };
    return key;
  }

  function noiseBurst(lengthSec, filterType, freq, q, gainPeak, at, outNode = master, seedInit = 1337) {
    const samples = Math.ceil(lengthSec * context.sampleRate);
    const buf = context.createBuffer(1, samples, context.sampleRate);
    const data = buf.getChannelData(0);
    let s = seedInit >>> 0;
    for (let i = 0; i < samples; i++) {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      const p = i / samples;
      data[i] = ((s / 2147483648) - 1) * Math.exp(-p * 6.5);
    }
    const src = context.createBufferSource();
    src.buffer = buf;
    const flt = context.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.value = freq;
    flt.Q.value = q;
    const g = context.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gainPeak, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + lengthSec);
    src.connect(flt); flt.connect(g); g.connect(outNode);
    const key = track(src, `n-${++accentSerial}`, generation);
    src.onended = () => { src.disconnect(); flt.disconnect(); g.disconnect(); voices.delete(key); };
    src.start(at);
  }

  function applause(command) {
    if (command.audio !== 'procedural') return;
    const length = command.durationSec ?? 4, samples = Math.ceil(length * context.sampleRate);
    const buffer = context.createBuffer(2, samples, context.sampleRate);
    let random = 29;
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < samples; i++) {
        random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
        const t = i / context.sampleRate;
        const clapA = Math.exp(-((t % 0.113) * 52));
        const clapB = Math.exp(-(((t + 0.047 + ch * 0.02) % 0.137) * 48));
        const white = (random / 2147483648) - 1;
        lp = lp * 0.55 + white * 0.45;
        const swell = Math.min(1, t * 2.2) * Math.min(1, (length - t) * 1.4);
        data[i] = (white * (clapA + clapB) * 0.11 + lp * 0.065) * swell;
      }
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(master);
    track(source, `applause-${command.atClockSec}`, generation);
    source.start(Math.max(context.currentTime, command.atClockSec), command.offsetSec ?? 0);
  }

  // Musical 9-pad DJ performance bank (drums row, lush Cm9 chord stabs row, club FX row)
  function playPadVoice(pad) {
    const idx = 'ABCDEFGHI'.indexOf(pad);
    if (idx < 0) return;
    const at = context.currentTime;
    const send = (node) => { node.connect(padDry); node.connect(padWet); };

    if (idx === 0) {
      // Pad Q (A): Punchy 808 Sub Kick
      const osc = context.createOscillator(), g = context.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, at);
      osc.frequency.exponentialRampToValueAtTime(44, at + 0.11);
      g.gain.setValueAtTime(0.001, at);
      g.gain.linearRampToValueAtTime(0.32, at + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.34);
      osc.connect(g); g.connect(padDry);
      const key = track(osc, `pad-${++accentSerial}`, generation);
      osc.onended = () => { osc.disconnect(); g.disconnect(); voices.delete(key); };
      osc.start(at); osc.stop(at + 0.36);
    } else if (idx === 1) {
      // Pad W (B): Layered Club Clap / Snare
      noiseBurst(0.18, 'bandpass', 1450, 1.3, 0.22, at, padDry, 511);
      noiseBurst(0.14, 'highpass', 2400, 0.9, 0.14, at + 0.012, padWet, 877);
      const body = context.createOscillator(), bg = context.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(210, at);
      body.frequency.exponentialRampToValueAtTime(125, at + 0.07);
      bg.gain.setValueAtTime(0.001, at);
      bg.gain.linearRampToValueAtTime(0.14, at + 0.004);
      bg.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
      body.connect(bg); bg.connect(padDry);
      const key = track(body, `pad-${++accentSerial}`, generation);
      body.onended = () => { body.disconnect(); bg.disconnect(); voices.delete(key); };
      body.start(at); body.stop(at + 0.11);
    } else if (idx === 2) {
      // Pad E (C): Crisp Shimmer Hi-Hat
      noiseBurst(0.16, 'highpass', 6800, 1.4, 0.16, at, padDry, 2311);
      noiseBurst(0.24, 'bandpass', 9500, 2.2, 0.08, at, padWet, 4099);
    } else if (idx >= 3 && idx <= 5) {
      // Pads A/S/D (D/E/F): Warm Electric Rhodes / Deep House Chord Stabs (Cm7, Fm7, Abmaj7)
      const chords = [
        [261.63, 311.13, 392.00, 466.16],
        [174.61, 207.65, 261.63, 311.13],
        [207.65, 261.63, 311.13, 392.00],
      ][idx - 3];
      const flt = context.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(2800, at);
      flt.frequency.exponentialRampToValueAtTime(720, at + 0.42);
      const g = context.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(0.13, at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.48);
      flt.connect(g); send(g);
      chords.forEach((f, n) => {
        const o = context.createOscillator();
        o.type = n % 2 ? 'triangle' : 'sawtooth';
        o.frequency.value = f;
        o.detune.value = (n - 1.5) * 6;
        o.connect(flt);
        const key = track(o, `pad-${++accentSerial}`, generation);
        o.onended = () => { o.disconnect(); if (n === 0) { flt.disconnect(); g.disconnect(); } voices.delete(key); };
        o.start(at); o.stop(at + 0.5);
      });
    } else if (idx === 6) {
      // Pad Z (G): Vinyl Scratch Chirp
      const o = context.createOscillator(), flt = context.createBiquadFilter(), g = context.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(220, at);
      o.frequency.exponentialRampToValueAtTime(760, at + 0.065);
      o.frequency.exponentialRampToValueAtTime(185, at + 0.16);
      flt.type = 'bandpass'; flt.frequency.value = 1400; flt.Q.value = 3.2;
      g.gain.setValueAtTime(0.001, at); g.gain.linearRampToValueAtTime(0.16, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
      o.connect(flt); flt.connect(g); send(g);
      const key = track(o, `pad-${++accentSerial}`, generation);
      o.onended = () => { o.disconnect(); flt.disconnect(); g.disconnect(); voices.delete(key); };
      o.start(at); o.stop(at + 0.2);
    } else if (idx === 7) {
      // Pad X (H): Plucky Synth Arp Spark
      [523.25, 622.25, 783.99].forEach((freq, step) => {
        const t0 = at + step * 0.048;
        const o = context.createOscillator(), g = context.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.10, t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
        o.connect(g); send(g);
        const key = track(o, `pad-${++accentSerial}`, generation);
        o.onended = () => { o.disconnect(); g.disconnect(); voices.delete(key); };
        o.start(t0); o.stop(t0 + 0.18);
      });
    } else {
      // Pad C (I): Shimmering Club Air-Bell Riser
      const o = context.createOscillator(), o2 = context.createOscillator(), g = context.createGain();
      o.type = 'sine'; o2.type = 'triangle';
      o.frequency.setValueAtTime(783.99, at); o2.frequency.setValueAtTime(1174.66, at);
      o.frequency.exponentialRampToValueAtTime(1046.5, at + 0.36);
      g.gain.setValueAtTime(0.001, at);
      g.gain.linearRampToValueAtTime(0.11, at + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.44);
      o.connect(g); o2.connect(g); send(g);
      const k1 = track(o, `pad-${++accentSerial}`, generation);
      const k2 = track(o2, `pad-${++accentSerial}`, generation);
      o.onended = () => { o.disconnect(); o2.disconnect(); g.disconnect(); voices.delete(k1); voices.delete(k2); };
      o.start(at); o2.start(at); o.stop(at + 0.46); o2.stop(at + 0.46);
    }
  }

  function accent(c) {
    if (['standUp', 'footstep', 'curtain', 'crowdWelcome', 'deckContact'].includes(c.cue)) { foley(c.cue); return; }
    const at = context.currentTime;
    if (c.type === 'noteHit') {
      // Tactile muted wood-click + gentle pentatonic sparkle instead of raw sine beep
      noiseBurst(0.025, 'bandpass', 2400, 2.2, 0.032, at, master, 71 + (accentSerial % 19));
      const o = context.createOscillator(), g = context.createGain();
      o.type = 'triangle';
      const pitch = 659.25 * (1 + ((accentSerial % 4) * 0.03));
      o.frequency.setValueAtTime(pitch, at);
      o.frequency.exponentialRampToValueAtTime(pitch * 1.25, at + 0.045);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(0.028, at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.055);
      o.connect(g); g.connect(padDry);
      const key = track(o, `accent-${++accentSerial}`, generation);
      o.onended = () => { o.disconnect(); g.disconnect(); voices.delete(key); };
      o.start(at); o.stop(at + 0.065);
      return;
    }
    if (c.cue === 'headphonesOff' || c.cue === 'headphonesOn') {
      // Physical earcup thump + plastic snap
      const off = c.cue === 'headphonesOff';
      noiseBurst(0.055, 'bandpass', off ? 650 : 1450, 1.5, 0.065, at, master, off ? 401 : 509);
      const o = context.createOscillator(), g = context.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(off ? 190 : 120, at);
      o.frequency.exponentialRampToValueAtTime(off ? 82 : 240, at + 0.07);
      g.gain.setValueAtTime(0.001, at); g.gain.linearRampToValueAtTime(0.08, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.085);
      o.connect(g); g.connect(master);
      const key = track(o, `accent-${++accentSerial}`, generation);
      o.onended = () => { o.disconnect(); g.disconnect(); voices.delete(key); };
      o.start(at); o.stop(at + 0.095);
      return;
    }
    const tones = {
      promptResult: [587.33, 0.22, 0.085],
      obstacleClear: [493.88, 0.14, 0.052],
      collision: [105, 0.11, 0.065],
      teacherCall: [440, 0.24, 0.09],
      teacherLeave: [329.63, 0.16, 0.055],
      jump: [340, 0.10, 0.042],
      promptPad: [698.46, 0.048, 0.032],
    };
    const spec = tones[c.cue ?? c.type];
    if (!spec) return;
    const [freq, length, level] = spec, osc = context.createOscillator(), gain = context.createGain();
    osc.type = c.type === 'collision' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, at);
    osc.frequency.exponentialRampToValueAtTime(freq * (c.type === 'collision' ? 0.52 : 1.32), at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain); gain.connect(c.type === 'collision' ? master : padDry);
    if (c.type === 'promptResult') gain.connect(padWet);
    const key = track(osc, `accent-${++accentSerial}`, generation);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); voices.delete(key); };
    osc.start(at); osc.stop(at + length + 0.015);
  }

  function foley(cue) {
    const specs = { standUp: [0.85, 0.07, 420], footstep: [0.14, 0.11, 210], curtain: [1.3, 0.055, 1650], crowdWelcome: [2.4, 0.065, 1350], deckContact: [0.075, 0.055, 920] };
    const [length, level, cutoff] = specs[cue];
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * length), context.sampleRate), data = buffer.getChannelData(0);
    let seed = 3181 + (++accentSerial * 17);
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const p = i / data.length, t = i / context.sampleRate;
      const envelope = cue === 'crowdWelcome' ? Math.sin(p * Math.PI) ** 1.6 : cue === 'curtain' ? Math.sin(p * Math.PI) : Math.exp(-p * 7.5);
      data[i] = ((seed / 2147483648 - 1) * 0.72 + Math.sin(t * 2 * Math.PI * (cue === 'standUp' ? 140 - 35 * p : 82)) * 0.28) * envelope * level;
    }
    const source = context.createBufferSource(), low = context.createBiquadFilter();
    low.type = 'lowpass'; low.frequency.value = cutoff;
    source.buffer = buffer; source.connect(low); low.connect(master);
    const key = track(source, `foley-${++accentSerial}`, generation);
    source.onended = () => { source.disconnect(); low.disconnect(); voices.delete(key); };
    source.start();
  }

  return {
    setVolume(value) {
      const v = Math.max(0, Math.min(1, value));
      master.gain.setTargetAtTime(v * v, context.currentTime, 0.03);
    },
    setEntrance(openness = 1) {
      const open = Math.max(0, Math.min(1, openness));
      if (Math.abs(open - lastOpenness) < 0.005) return;
      lastOpenness = open;
      const t = context.currentTime;
      const cutoff = 310 * Math.pow(20000 / 310, open);
      roomFilterA.frequency.setTargetAtTime(cutoff, t, 0.12);
      roomFilterB.frequency.setTargetAtTime(Math.min(20000, cutoff * 1.15), t, 0.12);
      roomGain.gain.setTargetAtTime(0.42 + 0.58 * open, t, 0.12);
      updateRoomBlend(t, 0.12);
    },
    async load(sources) {
      await Promise.all(Object.entries(sources).map(async ([id, s]) => {
        if (buffers.has(id)) return;
        buffers.set(id, await context.decodeAudioData(await readAudio(s.url)));
      }));
      return Object.fromEntries([...buffers].map(([id, b]) => [id, b.duration]));
    },
    apply(commands) {
      if (disposed) return;
      for (const c of commands) {
        if (c.type === 'audioReset') { if (c.generation >= generation) reset(c.generation); continue; }
        if (c.generation !== generation) continue;
        switch (c.type) {
          case 'audioStart': {
            const key = `${generation}:${c.voiceId}`;
            if (voices.has(key)) break;
            const buffer = buffers.get(c.sourceId);
            if (!buffer) throw new Error(`Undecoded source: ${c.sourceId}`);
            const source = context.createBufferSource();
            source.buffer = buffer; source.loop = true; source.loopStart = c.loopStartSec; source.loopEnd = c.loopEndSec;
            source.connect(roomFilterA);
            track(source, c.voiceId, generation);
            source.start(c.atClockSec, c.offsetSec);
            break;
          }
          case 'audioStop': {
            const v = voices.get(`${generation}:${c.voiceId}`);
            if (v) v.source.stop(c.atClockSec);
            break;
          }
          case 'musicParams': {
            const at = Math.max(context.currentTime, c.atClockSec), ramp = c.rampSec ?? 0.1;
            const nyquist = context.sampleRate / 2;
            const targetCutoff = Math.min(c.cutoffHz, nyquist);
            // Deeper realistic earcup muffling when cutoffHz is low (e.g. classroom headphones off)
            const sculpted = targetCutoff < 3000 ? Math.max(240, targetCutoff * 0.58) : targetCutoff;
            lastMuffle = targetCutoff < 6000 ? Math.max(0, Math.min(1, 1 - Math.log(Math.max(240, sculpted) / 240) / Math.log(6000 / 240))) : 0;
            for (const [param, value] of [
              [music.gain, c.gain],
              [muffleFilterA.frequency, sculpted],
              [muffleFilterB.frequency, Math.min(nyquist, sculpted * 1.18)],
            ]) {
              if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(at);
              else { param.cancelScheduledValues(at); param.setValueAtTime(param.value, at); }
              param.linearRampToValueAtTime(value, at + ramp);
            }
            updateRoomBlend(at, ramp);
            break;
          }
          case 'padSound': playPadVoice(c.pad); break;
          case 'applause': applause(c); break;
          case 'noteHit': case 'promptResult': case 'obstacleClear': case 'collision': case 'sceneSound': accent(c); break;
        }
      }
    },
    stopGeneration,
    async dispose() {
      if (disposed) return;
      disposed = true;
      reset(generation + 1);
      for (const n of [roomFilterA, roomFilterB, muffleFilterA, muffleFilterB, bassBody, music, roomGain, dryBus, wetBus, convolver, padDry, padWet, master, limiter]) {
        try { n.disconnect(); } catch {}
      }
      buffers.clear();
      await context.close();
    },
  };
}
