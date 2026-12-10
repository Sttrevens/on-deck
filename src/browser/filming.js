import { PAD_CODES } from '../core/input.js';

// Clear, steady 3x3 pad groove so an actor on the physical controller can mirror it easily.
const PAD_SEQUENCE = ['A', 'D', 'E', 'B', 'C', 'F', 'I', 'H', 'G', 'D', 'E', 'F', 'A', 'E', 'I', 'C'];
const PAD_STEP_SEC = 0.72;
const PAD_HOLD_SEC = 0.22;
const LOOP_START_SEC = 1.6;

export function createFilmingController({ getContent, getWorld, getHud, ensureAudio, getVolume, onStart, onExit }) {
  let active = false;
  let muted = false;
  let rafId = 0;
  let generation = 900;
  let startWallMs = 0;
  let lastWallMs = 0;
  let runSec = 0;
  let sectionSec = 0;
  let lane = 1;
  let platterAngle = 0;
  let score = 0;
  let combo = 0;
  let sectionHits = 0;
  let lastHit = null;
  let lastRhythmInput = null;
  let lastPadInput = null;
  let lastPadIndex = -1;
  let resolvedIds = new Set();
  let lastShiftedNoteId = '';
  let section = null;
  let audioDriver = null;
  let musicStarted = false;

  function buildStageSection(content) {
    const stageBase = content.sections.find(s => s.scene.kind === 'stage') ?? content.sections[1] ?? content.sections[0];
    const finaleBase = content.sections.find(s => s.scene.kind === 'finale') ?? stageBase;
    const rawNotes = finaleBase.rhythm?.notes ?? stageBase.rhythm?.notes ?? [];
    const shift = 1.8;
    const notes = rawNotes
      .map(n => ({ ...n, hitSec: Number((n.hitSec - shift).toFixed(3)) }))
      .filter(n => n.hitSec >= 0.9);
    const maxHit = notes.length ? notes[notes.length - 1].hitSec : 60;
    const maxSpan = (finaleBase.durationSec ?? 72) - shift - 0.5;
    const durationSec = Math.max(40, Math.min(maxSpan, maxHit + 2.0));
    return {
      ...stageBase,
      id: 'filming-stage',
      nominalStartSec: 0,
      durationSec,
      gate: {},
      bindings: {},
      events: [],
      prompts: [],
      obstacles: [],
      loop: { startSec: LOOP_START_SEC, endSec: durationSec },
      audio: finaleBase.audio ?? stageBase.audio,
      rhythm: {
        laneCount: finaleBase.rhythm?.laneCount ?? 3,
        spawnLeadSec: finaleBase.rhythm?.spawnLeadSec ?? 2.2,
        earlySec: finaleBase.rhythm?.earlySec ?? 0.2,
        lateSec: finaleBase.rhythm?.lateSec ?? 0.2,
        notes,
      },
      scene: {
        kind: 'stage',
        payload: {
          ...stageBase.scene.payload,
          camera: 'deck',
          companionVisible: false,
          freePads: true,
          arrivalCheer: false,
          caption: 'Turn the platter to catch the beat. Pads 1–9 are live.',
        },
      },
    };
  }

  function resetState() {
    generation += 1;
    startWallMs = performance.now();
    lastWallMs = startWallMs;
    runSec = 0;
    sectionSec = 0;
    lane = 1;
    platterAngle = 0;
    score = 0;
    combo = 0;
    sectionHits = 0;
    lastHit = null;
    lastRhythmInput = null;
    lastPadInput = null;
    lastPadIndex = -1;
    resolvedIds = new Set();
    lastShiftedNoteId = '';
    musicStarted = false;
  }

  async function startMusic() {
    const content = getContent();
    if (!content || !section?.audio || !active) return;
    try {
      audioDriver = await ensureAudio();
      if (!active || !audioDriver) return;
      audioDriver.setEntrance(1);
      audioDriver.setVolume(muted ? 0 : getVolume());
      const gen = generation;
      audioDriver.apply([{ type: 'audioReset', generation: gen }]);
      const baseOffset = section.audio.offsetSec ?? 0;
      audioDriver.apply([
        {
          type: 'audioStart',
          generation: gen,
          voiceId: 'filming-music',
          sourceId: section.audio.sourceId,
          offsetSec: baseOffset + 1.8,
          loopStartSec: baseOffset + 1.8 + LOOP_START_SEC,
          loopEndSec: baseOffset + 1.8 + section.durationSec,
          atClockSec: 0,
        },
        {
          type: 'musicParams',
          generation: gen,
          gain: 1,
          cutoffHz: 20000,
          rampSec: 0.08,
          atClockSec: 0,
        },
      ]);
      musicStarted = true;
    } catch {
      // Visuals still run cleanly even if browser autoplay holds audio until first gesture.
    }
  }

  function stepChoreography(dt) {
    const notes = section.rhythm.notes;
    // Right hand: track upcoming note lane smoothly & spin platter continuously on beat
    const nextNote = notes.find(n => !resolvedIds.has(n.id) && n.hitSec >= sectionSec - 0.08);
    if (nextNote) {
      const until = nextNote.hitSec - sectionSec;
      if (until <= 0.34 && lastShiftedNoteId !== nextNote.id) {
        lastShiftedNoteId = nextNote.id;
        const delta = nextNote.lane - lane;
        const dir = delta !== 0 ? Math.sign(delta) : (combo % 2 === 0 ? 1 : -1);
        lane = nextNote.lane;
        lastRhythmInput = { direction: dir, runSec };
        platterAngle += dir * 0.58;
      }
      if (until <= 0.015) {
        resolvedIds.add(nextNote.id);
        score += 100;
        combo += 1;
        sectionHits += 1;
        lastHit = { type: 'noteHit', atSec: sectionSec, runSec };
      }
    }
    // Continuous subtle DJ groove motion on the platter between note catches
    platterAngle += dt * (0.48 + 0.28 * Math.sin(runSec * 2.6));

    // Left hand: steady rhythmic pad taps across the 3x3 grid
    const padIndex = Math.floor((runSec + 0.15) / PAD_STEP_SEC);
    if (padIndex >= 0 && padIndex !== lastPadIndex) {
      lastPadIndex = padIndex;
      const pad = PAD_SEQUENCE[padIndex % PAD_SEQUENCE.length];
      lastPadInput = { pad, runSec };
    }
  }

  function makeSnapshot() {
    const lead = section.rhythm.spawnLeadSec;
    const visibleNotes = [];
    for (const n of section.rhythm.notes) {
      if (resolvedIds.has(n.id)) continue;
      const untilHit = n.hitSec - sectionSec;
      if (untilHit <= lead && untilHit >= -0.08) {
        visibleNotes.push({
          ...n,
          sectionId: section.id,
          iteration: 0,
          laneCount: section.rhythm.laneCount,
          untilHit,
          leadSec: lead,
          future: false,
        });
      }
    }
    const held = [];
    if (lastPadInput && runSec - lastPadInput.runSec <= PAD_HOLD_SEC) {
      const code = PAD_CODES[lastPadInput.pad];
      if (code) held.push(code);
    }
    return {
      section,
      generation,
      seed: 1,
      performanceDurationSec: section.durationSec,
      position: {
        status: 'playing',
        sectionIndex: 1,
        sectionSec,
        runSec: runSec + 5.0, // Keeps opening caption settled/subtle for clean camera framing
        iteration: 0,
        clockSec: runSec,
        startClockSec: 0,
        nextBoundaryClockSec: section.durationSec,
        committed: false,
        preview: null,
      },
      platterAngle,
      score,
      combo,
      misses: 0,
      assisted: false,
      assistedSections: [],
      lastAction: null,
      lastHit: lastHit ? { ...lastHit, runSec: lastHit.runSec + 5.0 } : null,
      lastRhythmInput: lastRhythmInput ? { ...lastRhythmInput, runSec: lastRhythmInput.runSec + 5.0 } : null,
      lastPadInput: lastPadInput ? { ...lastPadInput, runSec: lastPadInput.runSec + 5.0 } : null,
      sectionHits,
      lane,
      feedback: { gain: 1, cutoffHz: 20000, noteOpacity: 1 },
      completedPromptIds: [],
      bypassedPromptIds: [],
      activePrompt: null,
      cameraCue: { pose: 'deck', atSec: 0, durationSec: 0 },
      companionVisible: false,
      applause: false,
      held,
      resolvedNotes: [...resolvedIds],
      visibleNotes,
      gateReady: false,
      sceneState: { advanceRequested: false },
    };
  }

  function tick(nowMs) {
    if (!active) return;
    const dt = Math.min(0.05, Math.max(0, (nowMs - lastWallMs) / 1000));
    lastWallMs = nowMs;
    runSec += dt;
    sectionSec += dt;
    if (sectionSec >= section.durationSec) {
      sectionSec = LOOP_START_SEC + (sectionSec - section.durationSec);
      resolvedIds.clear();
      lastShiftedNoteId = '';
    }
    stepChoreography(dt);
    const snap = makeSnapshot();
    const opening = { enabled: false, usb: true, skipArrival: true };
    getWorld()?.render(snap, opening);
    getHud()?.render(snap, opening);
    // Keep camera frame free of overlays, pause button, and lower-left HUD box over 3D pads
    const pauseBtn = document.querySelector('#pause');
    if (pauseBtn) pauseBtn.hidden = true;
    const leftHud = document.querySelector('#left-hand');
    if (leftHud) leftHud.hidden = true;
    const challengeCopy = document.querySelector('#challenge-copy');
    if (challengeCopy) challengeCopy.textContent = '';
    rafId = requestAnimationFrame(tick);
  }

  async function start() {
    const content = getContent();
    if (!content) return;
    if (active) {
      await restart();
      return;
    }
    onStart?.();
    active = true;
    section = buildStageSection(content);
    resetState();
    const overlay = document.querySelector('#overlay');
    if (overlay) overlay.hidden = true;
    const footLabel = document.querySelector('.rhythm-foot span');
    if (footLabel) footLabel.textContent = 'TURNTABLE';
    document.documentElement.dataset.filming = '1';
    rafId = requestAnimationFrame(tick);
    await startMusic();
  }

  async function restart() {
    if (!active) {
      await start();
      return;
    }
    resetState();
    await startMusic();
  }

  function stop() {
    if (!active) return;
    active = false;
    cancelAnimationFrame(rafId);
    rafId = 0;
    delete document.documentElement.dataset.filming;
    const footLabel = document.querySelector('.rhythm-foot span');
    if (footLabel) footLabel.textContent = '← → CATCH';
    if (audioDriver) {
      audioDriver.apply([{ type: 'audioReset', generation: generation + 1 }]);
    }
    onExit?.();
  }

  function toggleMute() {
    if (!active) return;
    muted = !muted;
    if (audioDriver) audioDriver.setVolume(muted ? 0 : getVolume());
    if (!muted && !musicStarted) startMusic();
  }

  function onKeyDown(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (e.target?.closest?.('input,textarea,select,[contenteditable="true"]')) return;
    if (e.code === 'KeyF') {
      e.preventDefault();
      if (active) stop();
      else start();
      return;
    }
    if (!active) return;
    if (e.code === 'KeyR') {
      e.preventDefault();
      restart();
    } else if (e.code === 'KeyM') {
      e.preventDefault();
      toggleMute();
    } else if (e.code === 'Escape') {
      e.preventDefault();
      stop();
    }
  }

  window.addEventListener('keydown', onKeyDown, true);

  return {
    isActive: () => active,
    start,
    restart,
    stop,
    toggleMute,
    dispose() {
      window.removeEventListener('keydown', onKeyDown, true);
      if (active) stop();
    },
  };
}
