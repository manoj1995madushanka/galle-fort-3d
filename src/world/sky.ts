import * as THREE from 'three'
import { lerp } from './grid'

export const TIMES = ['morning', 'midday', 'sunset', 'night'] as const
export type Time = (typeof TIMES)[number]

interface Look {
  /** Compass bearing and height of the sun (or moon), in degrees. */
  bearing: number
  height: number
  sun: number
  power: number
  top: number
  horizon: number
  glow: number
  sky: number
  bounce: number
  fill: number
  haze: number
  night: number
  deep: number
  shallow: number
  cloud: number
  exposure: number
}
const LOOKS: Record<Time, Look> = {
  morning: { bearing: 102, height: 26, sun: 0xffe3b8, power: 3.4, top: 0x3f86c4, horizon: 0xd8e6ea, glow: 0xffe7c0, sky: 0xbfdcf0, bounce: 0xb8a37c, fill: 1.35, haze: 0.00042, night: 0, deep: 0x1d6076, shallow: 0x58b2a8, cloud: 0xffffff, exposure: 0.92 },
  midday: { bearing: 172, height: 60, sun: 0xfff6e4, power: 3.9, top: 0x2673bd, horizon: 0xc5dfec, glow: 0xffffff, sky: 0xc4e0f5, bounce: 0xbfae88, fill: 1.4, haze: 0.00032, night: 0, deep: 0x1a5f7c, shallow: 0x55bdb2, cloud: 0xffffff, exposure: 0.86 },
  sunset: { bearing: 244, height: 8.5, sun: 0xffa45c, power: 3.6, top: 0x44679c, horizon: 0xf6bd86, glow: 0xff8a3c, sky: 0xc9b6c8, bounce: 0xa87f5a, fill: 1.25, haze: 0.0005, night: 0.22, deep: 0x1d4560, shallow: 0x5d9593, cloud: 0xffc79c, exposure: 1 },
  night: { bearing: 128, height: 44, sun: 0x9db8e6, power: 0.75, top: 0x060d1f, horizon: 0x1c2c45, glow: 0x3a5684, sky: 0x4a6594, bounce: 0x3a3a40, fill: 0.62, haze: 0.0006, night: 1, deep: 0x061524, shallow: 0x123846, cloud: 0x26344c, exposure: 1.25 },
}

const COLOR_KEYS = ['sun', 'top', 'horizon', 'glow', 'sky', 'bounce', 'deep', 'shallow', 'cloud'] as const
const NUMBER_KEYS = ['bearing', 'height', 'power', 'fill', 'haze', 'night', 'exposure'] as const
type Blend = Record<(typeof COLOR_KEYS)[number], THREE.Color> & Record<(typeof NUMBER_KEYS)[number], number>

const read = (l: Look): Blend =>
  ({ ...Object.fromEntries(COLOR_KEYS.map((k) => [k, new THREE.Color(l[k])])), ...Object.fromEntries(NUMBER_KEYS.map((k) => [k, l[k]])) }) as Blend

export class Sky {
  readonly group = new THREE.Group()
  readonly now: Blend
  readonly toSun = new THREE.Vector3()
  time: Time
  private from: Blend
  private to: Blend
  private t = 1
  private readonly sun: THREE.DirectionalLight
  private readonly hemi: THREE.HemisphereLight
  private readonly dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>

  constructor(
    private scene: THREE.Scene,
    private renderer: THREE.WebGLRenderer,
    time: Time,
    shadowSize: number,
  ) {
    this.time = time
    this.now = read(LOOKS[time])
    this.from = read(LOOKS[time])
    this.to = read(LOOKS[time])
    this.sun = new THREE.DirectionalLight()
    this.sun.castShadow = shadowSize > 0
    // The fort does not move, so one large shadow map is drawn once for each time of day.
    const cam = this.sun.shadow.camera
    cam.left = cam.bottom = -490
    cam.right = cam.top = 490
    cam.near = 200
    cam.far = 2200
    this.sun.shadow.mapSize.setScalar(shadowSize || 512)
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 0.35
    this.sun.shadow.autoUpdate = false
    this.sun.shadow.needsUpdate = true
    this.sun.target.position.set(-20, 0, 0)
    this.hemi = new THREE.HemisphereLight()
    scene.fog = new THREE.FogExp2(0xffffff, 0.0004)
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(8000, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, depthTest: false,
        uniforms: {
          top: { value: this.now.top }, horizon: { value: this.now.horizon }, glow: { value: this.now.glow }, cloud: { value: this.now.cloud },
          toSun: { value: this.toSun }, night: { value: 0 }, time: { value: 0 },
        },
        vertexShader: 'varying vec3 dir; void main(){ dir = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix)*position, 1.); gl_Position = p.xyww; }',
        fragmentShader: `
          uniform vec3 top, horizon, glow, cloud, toSun; uniform float night, time; varying vec3 dir;
          float hash(vec2 p){ uvec2 q = uvec2(ivec2(p))*uvec2(1597334673u, 3812015801u); uint n = (q.x^q.y)*1597334673u; return float(n^(n>>15))/4294967295.; }
          float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
          float fbm(vec2 p){ float s = 0., a = .5; for(int i=0;i<5;i++){ s += a*noise(p); p = p*2.03+7.1; a *= .5; } return s; }
          void main(){
            vec3 d = normalize(dir);
            float up = max(d.y, 0.);
            float s = max(dot(d, toSun), 0.);
            vec3 c = mix(horizon, top, 1.-pow(1.-up, 3.2));
            c += glow * (pow(s, 7.)*.32 + pow(s, 60.)*.35) * (1.-night*.75);
            vec2 q = d.xz/(up+.16);
            float w = fbm(q*vec2(.85,1.5)+time*.0035);
            float puff = smoothstep(.5,.82,w)*smoothstep(.02,.2,up)*(.75-night*.35);
            c = mix(c, cloud*(.86+.22*fbm(q*2.6)) + glow*pow(s,5.)*.25*(1.-night), puff);
            vec2 g = d.xz/(1.+d.y)*190.; vec2 cell = floor(g);
            float star = step(.985, hash(cell))*smoothstep(.34,.0,length(fract(g)-.5))*(.5+.5*hash(cell+9.));
            c += star*smoothstep(.45,1.,night)*smoothstep(.05,.3,up)*(1.-puff)*1.4;
            float disc = mix(smoothstep(.99965,.99985,s)*9., smoothstep(.99955,.9997,s)*1.7, step(.6,night));
            c += mix(glow, vec3(.95,.97,1.), step(.6,night))*disc*(1.-puff*.8);
            gl_FragColor = vec4(c, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    )
    this.dome.renderOrder = -10
    this.dome.frustumCulled = false
    this.group.add(this.sun, this.sun.target, this.hemi, this.dome)
    this.apply()
  }

  set(time: Time, instant = false) {
    this.time = time
    for (const k of COLOR_KEYS) this.from[k].copy(this.now[k])
    for (const k of NUMBER_KEYS) this.from[k] = this.now[k]
    this.to = read(LOOKS[time])
    this.t = instant ? 1 : 0
    if (instant) this.blend(1)
  }

  private blend(t: number) {
    const e = t * t * (3 - 2 * t)
    for (const k of COLOR_KEYS) this.now[k].copy(this.from[k]).lerp(this.to[k], e)
    for (const k of NUMBER_KEYS) this.now[k] = lerp(this.from[k], this.to[k], e)
    this.apply()
  }

  private apply() {
    const n = this.now
    const a = THREE.MathUtils.degToRad(n.bearing)
    const h = THREE.MathUtils.degToRad(n.height)
    this.toSun.set(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h))
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.toSun, 1200)
    this.sun.color.copy(n.sun)
    this.sun.intensity = n.power
    this.sun.shadow.needsUpdate = true
    this.hemi.color.copy(n.sky)
    this.hemi.groundColor.copy(n.bounce)
    this.hemi.intensity = n.fill
    const fog = this.scene.fog as THREE.FogExp2
    fog.color.copy(n.horizon)
    fog.density = n.haze
    this.dome.material.uniforms.night!.value = n.night
    this.renderer.toneMappingExposure = n.exposure
  }

  update(dt: number, elapsed: number) {
    this.dome.material.uniforms.time!.value = elapsed
    if (this.t >= 1) return
    this.t = Math.min(1, this.t + dt / 1.8)
    this.blend(this.t)
  }
}
