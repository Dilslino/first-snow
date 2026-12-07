// Midnight Derby — every sound is synthesized with WebAudio in code: a whistle
// from oscillators, a kick thump from a filtered sine drop, and crowd noise from
// a shaped noise buffer. No audio file is loaded, ever.

/** Build the sound board. It stays silent until the player first presses a key. */
export function createSoundBoard() {
  let context = null;
  let master = null;
  let crowdSource = null;
  let crowdGain = null;
  let crowdFilter = null;

  function ensureContext() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return true;
    }
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return false;
      context = new AudioContextClass();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function noiseBuffer(seconds) {
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function startCrowdBed() {
    if (!context || crowdSource) return;
    try {
      crowdSource = context.createBufferSource();
      crowdSource.buffer = noiseBuffer(2);
      crowdSource.loop = true;
      crowdFilter = context.createBiquadFilter();
      crowdFilter.type = 'bandpass';
      crowdFilter.frequency.value = 480;
      crowdFilter.Q.value = 0.6;
      crowdGain = context.createGain();
      crowdGain.gain.value = 0.018;
      crowdSource.connect(crowdFilter);
      crowdFilter.connect(crowdGain);
      crowdGain.connect(master);
      crowdSource.start();
    } catch {
      crowdSource = null;
    }
  }

  /** The crowd bed follows the excitement level 0..1 (it swells after a goal). */
  function setCrowdExcitement(level) {
    if (!ensureContext()) return;
    startCrowdBed();
    if (!crowdGain) return;
    const target = 0.015 + level * 0.05;
    try {
      crowdGain.gain.setTargetAtTime(target, context.currentTime, 0.4);
    } catch {
      // A closed or busy context simply stays quiet.
    }
  }

  function whistleBlasts(count, gapSeconds) {
    if (!ensureContext()) return;
    try {
      for (let i = 0; i < count; i += 1) {
        const start = context.currentTime + i * gapSeconds;
        const oscillator = context.createOscillator();
        oscillator.type = 'square';
        oscillator.frequency.setValueAtTime(2350, start);
        oscillator.frequency.setValueAtTime(2450, start + 0.05);
        const gain = context.createGain();
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.11, start + 0.02);
        gain.gain.setValueAtTime(0.11, start + gapSeconds * 0.55);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + gapSeconds * 0.8);
        oscillator.connect(gain);
        gain.connect(master);
        oscillator.start(start);
        oscillator.stop(start + gapSeconds * 0.85);
      }
    } catch {
      // Sound is garnish; a failure never stops the game.
    }
  }

  return {
    unlock() {
      if (ensureContext()) startCrowdBed();
    },
    setCrowdExcitement,
    kick(power) {
      if (!ensureContext()) return;
      try {
        const start = context.currentTime;
        const oscillator = context.createOscillator();
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(150 + power * 90, start);
        oscillator.frequency.exponentialRampToValueAtTime(52, start + 0.12);
        const gain = context.createGain();
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.25 + power * 0.2, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
        oscillator.connect(gain);
        gain.connect(master);
        oscillator.start(start);
        oscillator.stop(start + 0.18);
      } catch {
        // Silence is acceptable; the game goes on.
      }
    },
    bounce() {
      if (!ensureContext()) return;
      try {
        const start = context.currentTime;
        const oscillator = context.createOscillator();
        oscillator.type = 'triangle';
        oscillator.frequency.setValueAtTime(180, start);
        oscillator.frequency.exponentialRampToValueAtTime(70, start + 0.08);
        const gain = context.createGain();
        gain.gain.setValueAtTime(0.12, start);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
        oscillator.connect(gain);
        gain.connect(master);
        oscillator.start(start);
        oscillator.stop(start + 0.1);
      } catch {
        // Silence is acceptable; the game goes on.
      }
    },
    cheer() {
      if (!ensureContext()) return;
      startCrowdBed();
      try {
        const start = context.currentTime;
        const source = context.createBufferSource();
        source.buffer = noiseBuffer(1.6);
        const filter = context.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(700, start);
        filter.frequency.linearRampToValueAtTime(1100, start + 0.5);
        filter.Q.value = 0.8;
        const gain = context.createGain();
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.3, start + 0.12);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.5);
        source.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        source.start(start);
        source.stop(start + 1.6);
      } catch {
        // Silence is acceptable; the game goes on.
      }
    },
    whistleKickoff() {
      whistleBlasts(1, 0.45);
    },
    whistleHalfTime() {
      whistleBlasts(2, 0.4);
    },
    whistleFullTime() {
      whistleBlasts(3, 0.45);
    },
  };
}
