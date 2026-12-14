export class AudioManager {
  constructor() {
    this.enabled = true;
    this.context = null;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
  }

  getContext() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!this.context) this.context = new AudioContextClass();
    if (this.context.state === 'suspended') this.context.resume().catch(() => {});
    return this.context;
  }

  tone(frequency, duration = 0.08, type = 'sine', volume = 0.06, delay = 0) {
    if (!this.enabled) return;
    const context = this.getContext();
    if (!context) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime + delay;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  play(name) {
    const patterns = {
      select: [[460, 0.045, 'sine', 0.035, 0]],
      tile: [[230, 0.07, 'triangle', 0.075, 0], [155, 0.05, 'sine', 0.04, 0.035]],
      draw: [[380, 0.06, 'sine', 0.04, 0]],
      pass: [[180, 0.09, 'sine', 0.035, 0]],
      win: [[523, 0.12, 'sine', 0.055, 0], [659, 0.14, 'sine', 0.055, 0.12], [784, 0.2, 'sine', 0.06, 0.25]],
      lose: [[300, 0.13, 'triangle', 0.045, 0], [220, 0.2, 'triangle', 0.04, 0.13]],
      coin: [[740, 0.08, 'sine', 0.04, 0], [988, 0.1, 'sine', 0.04, 0.08]]
    };
    (patterns[name] || []).forEach(([frequency, duration, type, volume, delay]) => this.tone(frequency, duration, type, volume, delay));
  }
}
