import { PAD_CODES, PAD_LABELS } from '../core/input.js';
import { memoryReveal, memorySettings } from '../core/memory-reveal.js';
import { jumpLeadWindow } from '../core/composer.js';

const actionNames = { advance: 'Start', stand: 'Stand', crouch: 'Crouch', headphonesOff: 'Off', headphonesOn: 'On', jump: 'Jump', promptPad: 'Play' };
const chapters = {
  backstage: ['01 / BACKSTAGE', 'Backstage', 'Walk out to the booth.'],
  stage: ['02 / ON DECK', 'On Deck', 'Hold the beat on the platter.'],
  classroom: ['03 / BACK ROW', 'Back Row', 'Earphones off, then stand when called.'],
  composer: ['04 / WAVEFORM', 'Waveform', 'Jump the low bars. Duck the high ones.'],
  crowd: ['05 / FRONT ROW', 'Front Row', 'Match the pad calls to move up.'],
  finale: ['06 / ON STAGE', 'On Stage', 'Hold the platter. Match the pad calls.'],
  ending: ['07 / SET COMPLETE', 'Set Complete', ''],
};

export function createHud(root) {
  const get = id => root.querySelector(`#${id}`), pads = new Map(), grid = get('pad-grid');
  for (const pad of Object.keys(PAD_CODES)) {
    const el = document.createElement('div');
    el.className = 'pad';
    el.innerHTML = `<kbd>${PAD_LABELS[pad].toUpperCase()}</kbd><span></span>`;
    grid.append(el);
    pads.set(pad, el);
  }
  const usbSetting = get('usb'), physicalPads = Object.keys(PAD_CODES), noteBed = get('notes'), notePool = [];
  let padLayout = '';
  const keyFor = pad => !pad ? '—' : usbSetting?.checked ? String(physicalPads.indexOf(pad) + 1) : PAD_LABELS[pad];
  let lastSection = '', lastLaneCount = 0, lastChallenge = '', lastStatus = '', lastGeneration = 0;
  let score = 0, misses = 0, pulseUntil = 0, pulse = '', pulseTier = '', memorySection = '', enteredRun = 0, previousRun = 0;

  function overlay(state, { title, copy, button, kicker } = {}) {
    const visible = state !== 'playing';
    get('overlay').hidden = !visible;
    if (!visible) return;
    get('overlay').dataset.mode = state;
    if (kicker) get('overlay').querySelector('.eyebrow').textContent = kicker;
    if (title) get('overlay-title').textContent = title;
    if (copy !== undefined) get('overlay-copy').textContent = copy;
    if (button) get('primary').textContent = button;
    get('start-help').hidden = state !== 'start';
  }

  function render(s, opening) {
    if (s.generation !== lastGeneration) {
      lastGeneration = s.generation;
      lastSection = '';
      pulse = '';
      pulseTier = '';
      pulseUntil = 0;
      score = s.score;
      misses = s.misses;
    }
    const kind = s.section.scene.kind, t = s.position.sectionSec, status = s.position.status;
    const playing = ['playing', 'preroll'].includes(status), ending = kind === 'ending';
    const navigating = !!opening?.enabled;
    const entrance = opening?.entrance, usb = !!opening?.usb;
    const interactionKey = usb ? '3' : 'E';
    if (usb) get('interaction').querySelector('.walk-help kbd').textContent = '2 4 5 6';
    else get('interaction').querySelector('.walk-help kbd').textContent = 'W A S D';
    get('rhythm').querySelector('.rhythm-title small').textContent = usb ? 'RIGHT HAND · TURNTABLE' : 'RIGHT HAND · ← →';
    root.dataset.entrance = entrance?.phase ?? '';

    if (memorySection !== s.section.id || s.position.runSec < previousRun) {
      memorySection = s.section.id;
      enteredRun = s.position.runSec;
    }
    previousRun = s.position.runSec;
    const sectionAge = Math.max(0, s.position.runSec - enteredRun);
    const revealConfig = memorySettings(s.section), reveal = memoryReveal(sectionAge, revealConfig);
    root.style.setProperty('--memory-reveal', Math.max(0.4, reveal.progress));
    root.dataset.navigation = navigating;
    root.dataset.near = !!opening?.near;
    root.dataset.scene = kind;
    root.classList.toggle('memory', !!revealConfig);
    // Edith-Finch editorial pacing: chapter title blooms clearly on arrival, then gently recedes into the art.
    root.classList.toggle('story-settled', sectionAge > 4.2 && kind !== 'ending');
    root.classList.toggle('streak-hot', (s.combo ?? 0) >= 8);

    get('journey-progress').firstElementChild.style.width = `${Math.min(100, (s.section.nominalStartSec + t) / s.performanceDurationSec * 100)}%`;

    if (s.score > score) {
      const streak = s.combo ?? 0;
      pulse = streak >= 12 ? 'LOCKED' : streak >= 5 ? 'TIGHT' : 'ON BEAT';
      pulseTier = streak >= 5 ? 'perfect' : 'good';
      pulseUntil = s.position.runSec + 0.36;
    } else if (s.misses > misses) {
      pulse = 'MISS';
      pulseTier = 'miss';
      pulseUntil = s.position.runSec + 0.36;
    }
    score = s.score; misses = s.misses;
    const activePulse = s.position.runSec < pulseUntil;
    root.dataset.beat = activePulse && pulseTier !== 'miss';
    root.dataset.beatTier = activePulse ? pulseTier : '';
    get('beat-feedback').textContent = activePulse ? pulse : '';

    if (s.section.id !== lastSection) {
      lastSection = s.section.id;
      const [label, title, copy] = chapters[kind];
      get('chapter').textContent = label.split(' / ').at(-1);
      get('story-title').textContent = title;
      get('story-copy').textContent = s.section.scene.payload.caption ?? copy;
    }
    get('score').textContent = String(s.score).padStart(6, '0');
    get('combo').textContent = s.combo > 0 ? `${s.combo}×` : '';

    get('pause').hidden = !playing;
    get('story').hidden = ending || !playing || navigating;
    get('rhythm').hidden = ending || navigating || status === 'idle' || status === 'ended';
    get('left-hand').hidden = ending || navigating || (!Object.keys(s.section.bindings).length && !s.section.scene.payload.freePads) || !playing;
    get('interaction').hidden = !navigating || !playing;
    get('interaction-copy').textContent =
      entrance?.phase === 'seated' ? `${interactionKey} · Stand up`
      : entrance?.phase === 'rising' ? ''
      : opening?.interacting ? ''
      : opening?.near ? `${interactionKey} · Take the deck`
      : entrance && entrance.curtainOpen < 0.8 ? 'Walk to the stage'
      : 'Walk to the deck';
    if (usb && kind === 'stage') get('story-copy').textContent = 'Turn the platter to catch the beat. Pads 1–9 are live.';
    get('look-hint').textContent = usb ? 'Walk to the deck' : opening?.locked ? 'Mouse to look · Esc to unlock' : 'Click or drag to look';

    const count = s.section.rhythm.laneCount, bed = get('lane-bed');
    bed.style.setProperty('--lanes', count);
    if (count !== lastLaneCount) {
      lastLaneCount = count;
      get('lane-lines').replaceChildren(...Array.from({ length: count }, () => document.createElement('i')));
    }
    noteBed.style.opacity = s.feedback.noteOpacity;
    for (let i = 0; i < Math.max(notePool.length, s.visibleNotes.length); i++) {
      const note = s.visibleNotes[i];
      let el = notePool[i];
      if (!el) { el = document.createElement('i'); notePool.push(el); noteBed.append(el); }
      el.hidden = !note;
      if (!note) continue;
      const nearHit = Math.abs(note.untilHit) < 0.14;
      el.className = (note.future ? 'note incoming' : 'note') + (nearHit ? ' primed' : '');
      el.style.left = `${(note.lane + 0.5) / note.laneCount * 100}%`;
      el.style.width = `${66 / note.laneCount}%`;
      el.style.top = `${Math.max(0, Math.min(100, (1 - note.untilHit / note.leadSec) * 86))}%`;
    }
    get('catcher').style.left = `${(s.lane + 0.5) / count * 100}%`;
    get('catcher').style.width = `${78 / count}%`;

    let target = [], done = 0, copy = '', hint = '', remaining = 0;
    const boundPad = action => Object.keys(s.section.bindings).find(p => s.section.bindings[p].action === action);
    const boundKey = action => keyFor(boundPad(action)) ?? '—';
    const q = s.activePrompt;
    if (q?.status === 'active') {
      target = q.targetPads; done = q.progress;
      copy = q.lastWrong ? 'Try again.' : q.pattern.kind === 'repeat' ? 'Tap.' : 'Match the pads.';
      remaining = Math.max(0, (q.closeSec - t) / (q.closeSec - q.openSec));
    } else if (q?.status === 'expired') copy = 'Missed — wait for next call.';
    else if (q?.status === 'complete') copy = 'Good.';
    if (s.section.scene.payload.freePads) {
      hint = usb ? 'PADS 1–9' : 'PADS QWE · ASD · ZXC';
      copy = t < 8 ? 'Try the left pads.' : '';
    }
    if (kind === 'backstage') {
      target = [boundPad('advance')].filter(Boolean);
      copy = s.gateReady ? '' : `${boundKey('advance')} · Start`;
    }
    if (kind === 'classroom') {
      const c = s.sceneState;
      hint = ['stand', 'crouch', 'headphonesOff', 'headphonesOn'].map(action => `${boundKey(action)} ${actionNames[action]}`).join(' · ');
      if (c.teacherPhase === 'called') { target = c.config.answerPads; done = c.answerIndex; copy = 'Teacher called. Headphones off, then stand.'; }
      else if (c.teacherPhase === 'answered') copy = 'Wait.';
      else if (c.teacherPhase === 'return') { target = c.config.returnPads; done = c.returnIndex; copy = done === target.length ? '' : 'Crouch, then headphones on.'; }
      else {
        const call = s.section.events.find(e => e.kind === 'teacherCall' && e.atSec > t);
        copy = call && call.atSec - t < 3 ? `Teacher turning · ${Math.ceil(call.atSec - t)}` : 'Stay crouched.';
      }
      if (c.cycleFailed && t < c.mutedUntil) { copy = 'Caught — audio muted.'; remaining = Math.min(1, (c.mutedUntil - t) / c.config.caughtSilenceSec); }
      else if (c.cycleFailed && c.teacherPhase === 'complete') copy = 'Audio back.';
      const deadline = s.section.events.find(e => e.atSec > t && e.kind === (c.teacherPhase === 'called' ? 'teacherAnswerDeadline' : 'teacherReturnDeadline'));
      if (deadline && ['called', 'return'].includes(c.teacherPhase)) remaining = Math.max(0, Math.min(1, (deadline.atSec - t) / 3));
    }
    if (kind === 'composer') {
      hint = `${boundKey('jump')} Jump · Hold ${boundKey('crouch')} Duck`;
      const next = s.section.obstacles.find(o => o.crossSec + 0.2 > t), until = next ? next.crossSec - t : 99;
      const jumpWindow = next ? jumpLeadWindow(s.section.scene.payload, next) : null;
      copy = t < s.sceneState.flashUntilSec ? 'Hit.'
        : until < 2 ? (next.minY > 0 ? `Hold ${boundKey('crouch').toUpperCase()} · Duck`
        : jumpWindow && until >= jumpWindow.min + 0.04 && until <= jumpWindow.max - 0.04 ? `${boundKey('jump').toUpperCase()} · Jump`
        : until > (jumpWindow?.max ?? 0) ? 'Low bar ahead.'
        : '') : '';
      if (until < 2) { target = [boundPad(next.minY > 0 ? 'crouch' : 'jump')]; remaining = Math.max(0, until / 2); }
    }
    if (kind === 'crowd' && !q) copy = '';
    if (kind === 'finale' && !q) copy = '';

    get('action-hint').textContent = hint;
    get('challenge-copy').textContent = copy;
    const challengeKey = JSON.stringify([target, done, usb]);
    if (challengeKey !== lastChallenge) {
      lastChallenge = challengeKey;
      get('challenge-keys').replaceChildren(...target.map((pad, i) => {
        const el = document.createElement('kbd');
        el.className = i < done ? 'done' : i === done ? 'next' : '';
        el.textContent = keyFor(pad).toUpperCase();
        return el;
      }));
    }
    get('challenge-timer').style.transform = `scaleX(${remaining})`;

    const layout = s.section.id + '-' + usb;
    if (layout !== padLayout) {
      padLayout = layout;
      for (const [pad, el] of pads) {
        const binding = s.section.bindings[pad];
        el.querySelector('kbd').textContent = keyFor(pad).toUpperCase();
        el.classList.toggle('unbound', !binding && !s.section.scene.payload.freePads);
        el.querySelector('span').textContent = binding ? (binding.trigger === 'hold' ? 'Hold / ' : '') + actionNames[binding.action] : '';
      }
    }
    for (const [pad, el] of pads) {
      el.classList.toggle('held', s.held.includes(PAD_CODES[pad]));
      el.classList.toggle('wanted', target[done] === pad);
    }

    let gate = '';
    if (playing && !ending && !navigating) {
      if (s.gateReady && Object.keys(s.section.gate).length) gate = s.position.committed ? 'Next section…' : 'Section clear.';
      else if (kind === 'classroom') { const c = s.sceneState; gate = `${Math.min(s.sectionHits, s.section.gate.minSectionHits)}/${s.section.gate.minSectionHits} beats · ${Math.min(c.completedCycles, s.section.gate.minCompletedCycles ?? 0)}/${s.section.gate.minCompletedCycles ?? 0} calls`; }
      else if (kind === 'composer') gate = `${s.sceneState.clearedIds?.length ?? 0}/${s.section.gate.requiredObstacleIds.length} bars cleared`;
      else if (kind === 'crowd') gate = `${Math.round((s.sceneState.progress ?? 0) * 100)}% to stage`;
      else if (kind === 'finale') gate = [s.section.gate.requiredPromptIds?.length ? `${s.completedPromptIds.length}/${s.section.gate.requiredPromptIds.length} calls` : '', s.section.gate.minSectionHits ? `${Math.min(s.sectionHits, s.section.gate.minSectionHits)}/${s.section.gate.minSectionHits} beats` : ''].filter(Boolean).join(' · ');
      if (s.position.preview?.kind === 'loop' && !s.gateReady) gate += ' · Repeating phrase';
      if (s.assisted) gate = 'Auto-advancing';
    }
    get('gate-feedback').textContent = gate;

    const cue = s.cameraCue, fade = cue?.pose === 'fade' ? Math.max(0, Math.min(1, (t - cue.atSec) / Math.max(0.001, cue.durationSec))) : 0;
    get('fade').style.opacity = fade;

    if (status !== lastStatus) {
      lastStatus = status;
      let record = '';
      if (status === 'ended') {
        try {
          const key = 'ondeck.best.' + s.section.id + '.' + s.performanceDurationSec, prior = Number(localStorage.getItem(key)) || 0;
          const best = Math.max(s.score, prior);
          localStorage.setItem(key, String(best));
          record = ' · Best ' + best.toLocaleString();
        } catch {}
      }
      if (status === 'paused') overlay('paused', { title: 'Paused', copy: '', button: 'Resume', kicker: 'PAUSED' });
      else if (status === 'ended') overlay('ended', { title: 'Set Complete', copy: `${s.score.toLocaleString()} pts · ${Math.round((s.score / 100) / Math.max(1, s.score / 100 + s.misses) * 100)}% on beat${s.assistedSections.length ? ` · ${s.assistedSections.length} assisted` : ''}${record}`, button: 'Play again', kicker: 'ON DECK' });
      else if (playing) overlay('playing');
    }
  }

  return {
    render,
    overlay,
    ready() { get('primary').disabled = false; get('primary').textContent = 'Start Set'; },
    busy(value) { get('primary').disabled = value; },
    error() { overlay('error', { title: 'Audio failed to load', copy: 'Reload the page and try again.', button: 'Retry', kicker: 'ERROR' }); get('primary').disabled = false; },
  };
}
