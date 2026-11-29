import { LANGUAGE_TO_BCP47 } from '../nlu/language';
import { LanguageCode } from '../types/ledger';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function pickHumanVoice(voices: SpeechSynthesisVoice[], bcp47: string): SpeechSynthesisVoice | null {
  const target = bcp47.toLowerCase();
  const langPrefix = target.split('-')[0];

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const vl = v.lang.toLowerCase();
    const vn = v.name.toLowerCase();
    let score = 0;

    if (vl === target) score += 100;
    else if (vl.startsWith(langPrefix)) score += 60;
    else if (vl.includes('-in')) score += 25;
    else return -1;

    // Strongly prefer neural / natural / Google voices over robotic legacy SAPI voices
    if (/expressive|natural|neural|wavenet|online/.test(vn)) score += 50;
    if (/google/.test(vn)) score += 45;
    if (/swara|madhur|neerja|prabhat|aditi|raveena/.test(vn)) score += 30;
    if (/hemant|kalpana|ravi|heera/.test(vn)) score -= 20;
    return score;
  };

  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -1;
  for (const v of voices) {
    const s = scoreVoice(v);
    if (s > bestScore) {
      bestScore = s;
      best = v;
    }
  }
  return best;
}

export function speakSentence(text: string, lang: LanguageCode): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const cleanSpoken = text
        .replace(/₹/g, 'rupaye ')
        .replace(/\s+/g, ' ')
        .trim();
      const utterance = new SpeechSynthesisUtterance(cleanSpoken);
      const bcp47 = LANGUAGE_TO_BCP47[lang] || 'hi-IN';
      utterance.lang = bcp47;
      // Slightly warmer conversational pitch & natural pace
      utterance.rate = 0.98;
      utterance.pitch = 1.03;

      const voices = window.speechSynthesis.getVoices();
      const chosen = pickHumanVoice(voices, bcp47);
      if (chosen) {
        utterance.voice = chosen;
      }

      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(safetyTimer);
        resolve();
      };

      const safetyTimer = setTimeout(done, Math.max(1800, cleanSpoken.length * 85));
      utterance.onend = done;
      utterance.onerror = done;

      window.speechSynthesis.speak(utterance);
    } catch {
      resolve();
    }
  });
}

export interface ListenCallbacks {
  lang?: string;
  onInterim?: (text: string) => void;
  onFinal: (transcript: string, confidence: number) => void;
  onAudioLevel?: (level: number) => void;
  onError?: (errorCode: string) => void;
  onEnd?: () => void;
}

export class VoiceController {
  private activeRec: SpeechRecognitionLike | null = null;
  private wakeRec: SpeechRecognitionLike | null = null;
  private wakeWordEnabled = false;
  private isCapturing = false;
  private isSpeakingNow = false;
  private wakeCallback: ((remainder: string) => void) | null = null;

  private meterStream: MediaStream | null = null;
  private meterCtx: AudioContext | null = null;
  private meterRaf: number | null = null;

  setSpeaking(speaking: boolean) {
    this.isSpeakingNow = speaking;
    if (speaking) {
      this.stopWakeListener();
    } else if (this.wakeWordEnabled && !this.isCapturing) {
      this.startWakeListenerInternal();
    }
  }

  private startAudioMeter(onLevel?: (level: number) => void) {
    if (!onLevel || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        if (!this.isCapturing) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        this.meterStream = stream;
        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        const ctx = new Ctor();
        this.meterCtx = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          if (!this.isCapturing) return;
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length;
          onLevel(Math.min(1, avg / 55));
          this.meterRaf = requestAnimationFrame(tick);
        };
        this.meterRaf = requestAnimationFrame(tick);
      })
      .catch(() => {
        // Fallback silently to CSS pulsing ring if mic meter is blocked
      });
  }

  private stopAudioMeter(onLevel?: (level: number) => void) {
    if (this.meterRaf !== null) {
      cancelAnimationFrame(this.meterRaf);
      this.meterRaf = null;
    }
    if (this.meterStream) {
      this.meterStream.getTracks().forEach((t) => t.stop());
      this.meterStream = null;
    }
    if (this.meterCtx) {
      this.meterCtx.close().catch(() => {});
      this.meterCtx = null;
    }
    onLevel?.(0);
  }

  startActiveListen(callbacks: ListenCallbacks): void {
    this.stopAll();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      callbacks.onError?.('network-offline');
      callbacks.onEnd?.();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      callbacks.onError?.('not-supported');
      callbacks.onEnd?.();
      return;
    }

    const rec = new Ctor();
    rec.lang = callbacks.lang || 'hi-IN';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    let gotFinal = false;
    let lastInterim = '';
    this.isCapturing = true;
    this.activeRec = rec;
    this.startAudioMeter(callbacks.onAudioLevel);

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const alt = res[0];
        if (!alt) continue;
        if (res.isFinal) {
          gotFinal = true;
          const conf = typeof alt.confidence === 'number' && alt.confidence > 0 ? alt.confidence : 0.9;
          this.stopAudioMeter(callbacks.onAudioLevel);
          callbacks.onFinal(alt.transcript.trim(), conf);
        } else {
          interim += alt.transcript;
        }
      }
      if (interim && !gotFinal) {
        lastInterim = interim.trim();
        callbacks.onInterim?.(lastInterim);
      }
    };

    rec.onerror = (e) => {
      this.isCapturing = false;
      this.activeRec = null;
      this.stopAudioMeter(callbacks.onAudioLevel);
      if (e.error === 'network' || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        callbacks.onError?.('network-offline');
        return;
      }
      if (!gotFinal && lastInterim.length >= 2) {
        gotFinal = true;
        callbacks.onFinal(lastInterim, 0.75);
        return;
      }
      callbacks.onError?.(e.error || 'unknown');
    };

    rec.onend = () => {
      this.isCapturing = false;
      this.activeRec = null;
      this.stopAudioMeter(callbacks.onAudioLevel);
      // Rescue last interim result if speech ended before browser marked isFinal
      if (!gotFinal && lastInterim.length >= 2) {
        gotFinal = true;
        callbacks.onFinal(lastInterim, 0.75);
      }
      callbacks.onEnd?.();
      if (this.wakeWordEnabled && !this.isSpeakingNow) {
        setTimeout(() => this.startWakeListenerInternal(), 280);
      }
    };

    try {
      rec.start();
    } catch {
      this.isCapturing = false;
      this.activeRec = null;
      this.stopAudioMeter(callbacks.onAudioLevel);
      callbacks.onError?.('start-failed');
      callbacks.onEnd?.();
    }
  }

  enableWakeWord(enabled: boolean, onWake: (remainder: string) => void) {
    this.wakeWordEnabled = enabled;
    this.wakeCallback = onWake;
    if (enabled && !this.isCapturing && !this.isSpeakingNow) {
      this.startWakeListenerInternal();
    } else if (!enabled) {
      this.stopWakeListener();
    }
  }

  private startWakeListenerInternal() {
    if (!this.wakeWordEnabled || this.wakeRec || this.isCapturing || this.isSpeakingNow) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    const rec = new Ctor();
    rec.lang = 'hi-IN';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    this.wakeRec = rec;

    rec.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript?.trim() || '';
        const lower = transcript.toLowerCase();
        if (/(bol\s*khata|bolkhata|बोल\s*खाता|बोलखाता)/i.test(lower)) {
          const remainder = transcript
            .replace(/^.*?(bol\s*khata|bolkhata|बोल\s*खाता|बोलखाता)[\s,।:-]*/i, '')
            .trim();
          this.stopWakeListener();
          if (res.isFinal && remainder.length >= 2) {
            this.wakeCallback?.(remainder);
          } else if (res.isFinal || remainder.length === 0) {
            this.wakeCallback?.('');
          }
          break;
        }
      }
    };

    rec.onerror = () => {
      this.wakeRec = null;
    };

    rec.onend = () => {
      this.wakeRec = null;
      if (this.wakeWordEnabled && !this.isCapturing && !this.isSpeakingNow) {
        setTimeout(() => this.startWakeListenerInternal(), 400);
      }
    };

    try {
      rec.start();
    } catch {
      this.wakeRec = null;
    }
  }

  stopWakeListener() {
    if (this.wakeRec) {
      try {
        this.wakeRec.onend = null;
        this.wakeRec.abort();
      } catch {
        // ignore
      }
      this.wakeRec = null;
    }
  }

  stopActiveListen() {
    this.stopAudioMeter();
    if (this.activeRec) {
      try {
        this.activeRec.stop();
      } catch {
        // ignore
      }
      this.activeRec = null;
      this.isCapturing = false;
    }
  }

  stopAll() {
    this.stopActiveListen();
    this.stopWakeListener();
  }
}
