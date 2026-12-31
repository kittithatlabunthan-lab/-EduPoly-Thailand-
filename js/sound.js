// Lightweight Web Audio API sound synthesizer (no external mp3 files needed!)

class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('edupoly_muted') === '1';
  }

  init() {
    if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = muted;
    localStorage.setItem('edupoly_muted', muted ? '1' : '0');
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  playTone(freq, duration = 0.12, type = 'sine', volume = 0.14, delay = 0) {
    if (this.muted) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch (_) {
      // Ignore audio autoplay restriction errors
    }
  }

  dice() {
    for (let i = 0; i < 5; i++) {
      this.playTone(260 + Math.random() * 240, 0.045, 'triangle', 0.1, i * 0.055);
    }
  }

  step() {
    this.playTone(440, 0.05, 'sine', 0.08);
  }

  coin() {
    this.playTone(987.77, 0.08, 'sine', 0.14, 0);
    this.playTone(1318.51, 0.18, 'sine', 0.14, 0.08);
  }

  correct() {
    this.playTone(523.25, 0.1, 'triangle', 0.16, 0);
    this.playTone(659.25, 0.1, 'triangle', 0.16, 0.09);
    this.playTone(783.99, 0.12, 'triangle', 0.16, 0.18);
    this.playTone(1046.5, 0.25, 'triangle', 0.18, 0.28);
  }

  wrong() {
    this.playTone(300, 0.14, 'sawtooth', 0.09, 0);
    this.playTone(220, 0.24, 'sawtooth', 0.09, 0.14);
  }

  buy() {
    this.playTone(587.33, 0.09, 'sine', 0.14, 0);
    this.playTone(880, 0.18, 'sine', 0.14, 0.09);
  }

  card() {
    this.playTone(523.25, 0.08, 'sine', 0.12, 0);
    this.playTone(698.46, 0.12, 'sine', 0.12, 0.08);
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.11, 0.22, 0.34, 0.5, 0.62];
    const durs = [0.1, 0.1, 0.1, 0.14, 0.1, 0.35];
    notes.forEach((n, i) => this.playTone(n, durs[i], 'triangle', 0.18, times[i]));
  }

  click() {
    this.playTone(620, 0.04, 'sine', 0.07);
  }
}

export const sound = new SoundManager();
