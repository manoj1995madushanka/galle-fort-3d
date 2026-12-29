import type { Time } from '../world/sky'

/** Sea, wind, birds and footsteps, all synthesised, so there are no recordings to download. */
export class Sound {
  on = true
  private ctx: AudioContext | null = null
  private out!: GainNode
  private sea!: GainNode
  private swell!: GainNode
  private wind!: GainNode
  private noise!: AudioBuffer
  private nextBird = 0
  private steps = 0

  /** Browsers only allow sound after a tap or key press, so call this from one. */
  start() {
    if (this.ctx) return void this.ctx.resume()
    try {
      this.ctx = new AudioContext()
    } catch {
      return // no audio on this device
    }
    const c = this.ctx
    this.out = c.createGain()
    this.out.gain.value = this.on ? 0.9 : 0
    this.out.connect(c.destination)
    this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate)
    const d = this.noise.getChannelData(0)
    let last = 0
    for (let i = 0; i < d.length; i++) {
      last = last * 0.96 + (Math.random() * 2 - 1) * 0.04
      d[i] = last * 6
    }
    const loop = (type: BiquadFilterType, freq: number, q: number) => {
      const src = c.createBufferSource()
      src.buffer = this.noise
      src.loop = true
      src.playbackRate.value = 0.8 + Math.random() * 0.4
      const f = c.createBiquadFilter()
      f.type = type
      f.frequency.value = freq
      f.Q.value = q
      const g = c.createGain()
      g.gain.value = 0
      src.connect(f).connect(g).connect(this.out)
      src.start()
      return g
    }
    this.sea = loop('lowpass', 420, 0.4)
    this.swell = loop('bandpass', 900, 0.5)
    this.wind = loop('bandpass', 260, 0.8)
  }

  toggle(on: boolean) {
    this.on = on
    if (on) this.start()
    if (this.ctx) this.out.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.15)
  }

  update(elapsed: number, shore: number, height: number, stride: number, soft: boolean, time: Time) {
    const c = this.ctx
    if (!c || !this.on || c.state !== 'running') return
    const near = Math.exp(-Math.max(0, shore) / 90)
    const roll = 0.55 + 0.45 * Math.sin(elapsed * 0.55) * Math.sin(elapsed * 0.23 + 1)
    this.sea.gain.setTargetAtTime(0.06 + near * 0.32, c.currentTime, 0.5)
    this.swell.gain.setTargetAtTime(near * near * 0.2 * roll, c.currentTime, 0.4)
    this.wind.gain.setTargetAtTime(0.02 + Math.min(0.14, height * 0.004), c.currentTime, 0.8)
    const step = Math.floor(stride / 0.78)
    if (step !== this.steps) {
      this.steps = step
      this.burst(soft ? 420 : 1050, soft ? 0.09 : 0.06, soft ? 0.12 : 0.1)
    }
    if (elapsed > this.nextBird) {
      this.nextBird = elapsed + (time === 'night' ? 0.55 + Math.random() * 0.5 : 2.2 + Math.random() * 6)
      if (time === 'night') this.chirp(4300, 4300, 0.035, 0.012, 3)
      else if (Math.random() < 0.5) this.chirp(2100 + Math.random() * 900, 3000 + Math.random() * 700, 0.09, 0.03, 2 + Math.floor(Math.random() * 3))
      else this.chirp(820, 640, 0.17, 0.022, 2)
    }
  }

  private burst(freq: number, length: number, level: number) {
    const c = this.ctx!
    const src = c.createBufferSource()
    src.buffer = this.noise
    const f = c.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = freq * (0.85 + Math.random() * 0.3)
    const g = c.createGain()
    g.gain.setValueAtTime(level, c.currentTime)
    g.gain.exponentialRampToValueAtTime(0.0008, c.currentTime + length)
    src.connect(f).connect(g).connect(this.out)
    src.start(0, Math.random() * 3, length + 0.02)
  }

  private chirp(from: number, to: number, length: number, level: number, times: number) {
    const c = this.ctx!
    const pan = c.createStereoPanner()
    pan.pan.value = Math.random() * 1.6 - 0.8
    pan.connect(this.out)
    for (let i = 0; i < times; i++) {
      const t = c.currentTime + i * length * 1.7
      const o = c.createOscillator()
      const g = c.createGain()
      o.frequency.setValueAtTime(from, t)
      o.frequency.exponentialRampToValueAtTime(to, t + length)
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(level, t + length * 0.25)
      g.gain.linearRampToValueAtTime(0, t + length)
      o.connect(g).connect(pan)
      o.start(t)
      o.stop(t + length)
    }
  }

  /** A rubber stamp coming down. */
  stamp() {
    if (!this.ctx || !this.on) return
    this.burst(170, 0.16, 1.1)
    this.burst(1500, 0.05, 0.22)
  }
}
