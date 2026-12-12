// Every sound is synthesised with WebAudio: no audio files, no network.
let audioContext = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

// Browsers only allow sound after a gesture; call this from input handlers.
export function wakeAudio() {
  if (!audioContext) {
    const Factory = window.AudioContext || window.webkitAudioContext;
    if (Factory) audioContext = new Factory();
  }
  if (audioContext && audioContext.state === "suspended") audioContext.resume();
}

function tone(freqFrom, freqTo, seconds, type, volume, delay) {
  if (!audioContext || muted) return;
  const startAt = audioContext.currentTime + (delay || 0);
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqFrom, startAt);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), startAt + seconds);
  gain.gain.setValueAtTime(volume, startAt);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + seconds);
  osc.connect(gain).connect(audioContext.destination);
  osc.start(startAt);
  osc.stop(startAt + seconds + 0.02);
}

export function playStep() { tone(210, 150, 0.05, "triangle", 0.05); }
export function playBump() { tone(95, 60, 0.09, "square", 0.06); }
export function playCoin() { tone(1180, 1560, 0.12, "sine", 0.12); tone(1760, 1760, 0.1, "sine", 0.07, 0.06); }
export function playKey() { tone(880, 880, 0.09, "triangle", 0.12); tone(1318, 1318, 0.14, "triangle", 0.12, 0.09); }
export function playGateOpen() { tone(160, 420, 0.35, "sawtooth", 0.05); tone(660, 990, 0.2, "triangle", 0.1, 0.18); }
export function playLocked() { tone(220, 180, 0.12, "square", 0.08); tone(220, 180, 0.12, "square", 0.08, 0.14); }
export function playHurt() { tone(520, 110, 0.3, "sawtooth", 0.11); }
export function playCompass() { tone(740, 1480, 0.22, "sine", 0.09); }
export function playHammerBreak() { tone(120, 45, 0.22, "square", 0.16); tone(300, 90, 0.16, "triangle", 0.1, 0.02); }
export function playFlare() { tone(420, 1260, 0.3, "triangle", 0.09); }
export function playClick() { tone(640, 640, 0.05, "triangle", 0.07); }

export function playWinFanfare() {
  const notes = [523, 659, 784, 1046, 784, 1046];
  notes.forEach((freq, i) => tone(freq, freq, 0.22, "triangle", 0.13, i * 0.13));
}
