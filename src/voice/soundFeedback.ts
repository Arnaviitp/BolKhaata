/**
 * Zero-dependency offline Web Audio API earcons for hands-free counter feedback.
 */

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sharedCtx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctor) {
        sharedCtx = new Ctor();
      }
    }
    if (sharedCtx && sharedCtx.state === 'suspended') {
      sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

function playTone(freq: number, durationSec: number, delaySec = 0, type: OscillatorType = 'sine', gainPeak = 0.08) {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  } catch {
    // ignore audio policy failures
  }
}

export function playListenTone() {
  playTone(587.33, 0.09, 0, 'sine', 0.07); // D5
  playTone(880, 0.12, 0.07, 'sine', 0.07); // A5
}

export function playSavedTone() {
  playTone(523.25, 0.1, 0, 'triangle', 0.08); // C5
  playTone(659.25, 0.1, 0.08, 'triangle', 0.08); // E5
  playTone(783.99, 0.16, 0.16, 'triangle', 0.09); // G5
}

export function playAlertTone() {
  playTone(349.23, 0.13, 0, 'sine', 0.07); // F4
  playTone(293.66, 0.16, 0.11, 'sine', 0.07); // D4
}
