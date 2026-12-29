import * as THREE from 'three'
import { shoreTexture } from './ground'
import type { Sky } from './sky'
import type { Terrain } from './terrain'
import { rippleTexture } from './textures'

export function seaMesh(t: Terrain, sky: Sky) {
  const s = t.shore
  const n = sky.now
  const material = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 }, ripples: { value: rippleTexture() }, shore: { value: shoreTexture(s) },
      area: { value: new THREE.Vector4(s.minX, s.minZ, 1 / ((s.w - 1) * s.cell), 1 / ((s.h - 1) * s.cell)) },
      deep: { value: n.deep }, shallow: { value: n.shallow }, top: { value: n.top }, horizon: { value: n.horizon }, glow: { value: n.glow },
      sun: { value: n.sun }, toSun: { value: sky.toSun }, power: { value: 1 }, haze: { value: 0 }, night: { value: 0 },
    },
    vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix*vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix*viewMatrix*p; }',
    fragmentShader: `
      uniform sampler2D ripples, shore; uniform vec4 area; uniform vec3 deep, shallow, top, horizon, glow, sun, toSun; uniform float time, power, haze, night;
      varying vec3 w;
      vec2 wave(vec2 p, float scale, vec2 drift){ return texture2D(ripples, p/scale + drift*time).xy*2.-1.; }
      void main(){
        vec3 eye = cameraPosition - w; float far = length(eye); eye /= far;
        vec2 p = w.xz;
        vec2 uv = (p-area.xy)*area.zw;
        float inside = step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
        float edge = mix(-101., (texture2D(shore, clamp(uv,0.,1.)).r*255.-128.)/1.27, inside);
        float off = max(-edge, 0.);
        vec2 r = wave(p, 9., vec2(.021,.013))*.5 + wave(p.yx, 23., vec2(-.011,.017))*.7 + wave(p, 71., vec2(.006,-.008))*.8;
        float calm = 1./(1.+far*.0035);
        vec3 n = normalize(vec3(r.x*.34*calm, 1., r.y*.34*calm));
        float patchy = texture2D(ripples, p/310.).x;
        vec3 body = mix(shallow, deep, smoothstep(2., 78., off + (patchy-.5)*70.));
        body = mix(body, body*vec3(.62,.75,.72), smoothstep(.52,.64,texture2D(ripples,p/88.).y)*(1.-smoothstep(20.,90.,off))*.55);
        float lit = clamp(power*.27*max(toSun.y,.12)+.22, .05, 1.1);
        vec3 c = body*lit*mix(vec3(1.), sun, .35);
        vec3 up = reflect(-eye, n); up.y = abs(up.y);
        float f = .02+.98*pow(1.-max(dot(eye,n),0.), 5.);
        vec3 sky = mix(horizon, top, 1.-pow(1.-up.y, 3.));
        float s = max(dot(up, toSun), 0.);
        sky += glow*pow(s,7.)*.3*(1.-night*.7);
        c = mix(c, sky, clamp(f,0.,.86));
        c += sun*(pow(s,420.)*5. + pow(s,60.)*.35)*power*.32;
        // Surf: two slow lines rolling in, broken up by the ripples.
        float torn = texture2D(ripples, p/13.+vec2(time*.012)).x*.6 + texture2D(ripples, p/4.3-vec2(time*.02)).y*.4;
        float swell = sin(off*.62 + time*.75 + patchy*9.)*.5+.5;
        float foam = smoothstep(.5,.72, torn + swell*.32 - off*.032)*smoothstep(15.,2.,off) + smoothstep(2.4,.2,off)*smoothstep(.38,.6,torn);
        c = mix(c, (horizon*.45+vec3(.55))*clamp(lit*1.25+.1,0.,1.)*mix(1.,.45,night), clamp(foam,0.,1.)*.85*inside);
        c = mix(horizon, c, exp(-haze*haze*far*far*.55));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(7800, 64).rotateX(-Math.PI / 2), material)
  mesh.position.set(0, 0, 0)
  return {
    mesh,
    update(elapsed: number) {
      const u = material.uniforms
      u.time!.value = elapsed
      u.power!.value = sky.now.power
      u.haze!.value = sky.now.haze
      u.night!.value = sky.now.night
    },
  }
}
