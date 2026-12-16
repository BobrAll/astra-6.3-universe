import * as T from 'three'
import { random } from './universe.js'
const V = (...xyz) => new T.Vector3(...xyz)
const clamp = T.MathUtils.clamp
const RAD = Math.PI / 180
const resolution = 32
const rng = random(84721)
const field = new T.DataTexture(
  Uint8Array.from({ length: 512 * 512 }, () => 255 * rng()),
  512,
  512,
  T.RedFormat,
)
field.minFilter = T.LinearMipMapLinearFilter
field.magFilter = T.LinearFilter
field.wrapS = field.wrapT = T.RepeatWrapping
field.generateMipmaps = true
field.needsUpdate = true

const shared = `
uniform sampler2D relief,grain;
uniform vec3 eye,lightLocal;
uniform float planetRadius,clock,ready;
const float PI=3.14159265359;
vec2 sphereUV(vec3 p){
 return vec2(atan(p.z,-p.x)/(2.*PI),.5+asin(clamp(p.y,-1.,1.))/PI);
}
float heightKm(vec3 p,float lod){
 float sampleH=textureLod(relief,sphereUV(p),lod).r;
 #ifdef EARTH
 return ready*sampleH*8.95;
 #else
 return ready*(sampleH*21.-10.);
 #endif
}
float grainAt(vec3 p,float lod){
 vec3 w=pow(abs(normalize(p)),vec3(4.));
 w/=max(.000001,w.x+w.y+w.z);
 return dot(w,vec3(textureLod(grain,p.yz/512.,lod).r,textureLod(grain,p.zx/512.,lod).r,textureLod(grain,p.xy/512.,lod).r));
}
float crater(vec2 st){
 vec2 id=floor(st);
 vec2 center=vec2(textureLod(grain,(id+.5)/512.,0.).r,textureLod(grain,(id+97.5)/512.,0.).r);
 float density=textureLod(grain,(id+36.5)/512.,0.).r;
 float size=.048+.221*pow(density,2.3);
 vec2 delta=fract(st)-.5-(center-.5)*(.94-2.72*size);
 float r=length(delta)/size;
 float h=.124*exp(-pow(abs(r-1.)*6.,2.))-.29*(1.-smoothstep(.27,1.,r));
 return h*size*smoothstep(.22,.62,density);
}
float extra(vec3 dir,float km,float fade){
 if(fade<=.001)return 0.;
 vec3 p=dir*planetRadius;
 float a=grainAt(p*.95,0.)-.5;
 float b=grainAt(p*3.1,0.)-.5;
 float c=grainAt(p*10.4,0.)-.5;
 #ifdef EARTH
 float ridge=1.-abs(2.*grainAt(p*.32,0.)-1.);
 return (.81*a+.37*b+.13*c+ridge*ridge*.69-.24)*fade*smoothstep(.13,2.3,km);
 #else
 vec2 p2=vec2(atan(dir.z,-dir.x),asin(clamp(dir.y,-1.,1.)))*planetRadius;
 vec2 distorted=p2+vec2(a,b*.47)*.19;
 float holes=crater(mat2(.8,.6,-.6,.8)*distorted/5.)*5.+crater(mat2(.6,-.8,.8,.6)*distorted/2.1)*2.1;
 float blend=smoothstep(.0,7.,PI*planetRadius-abs(p2.x))*(1.-smoothstep(.92,.999,abs(dir.y)));
 return (.144*a+.053*b+.018*c+holes*blend)*fade;
 #endif
}
`
const vertex =
  shared +
  `
attribute vec4 patchOrigin;
attribute vec3 patchU,patchV;
varying vec3 surfacePoint;
varying float alt;
void main(){
 float span=patchOrigin.w;
 vec3 q=patchOrigin.xyz+(patchU*uv.x+patchV*uv.y)*span;
 for(int i=0;i<3;i++){
   if(span>=.25)break;
   float morph=smoothstep(1.06,1.68,length(eye-normalize(q))/span);
   if(morph<.00001)break;
   float stride=span/16.;
   q=mix(q,floor(q/stride+.001)*stride,morph);
   span*=2.;
 }
 vec3 dir=normalize(q);
 float d=length(eye-dir)*planetRadius;
 float h=heightKm(dir,0.);
 alt=h+extra(dir,h,1.-smoothstep(20.,95.,d));
 surfacePoint=dir*(1.+alt/planetRadius);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(surfacePoint,1.);
}`
const fragment =
  shared +
  `
uniform sampler2D dayMap,nightMap,cloudMap;

varying vec3 surfacePoint;
varying float alt;
float noiseAt(vec3 p){
 vec3 w=pow(abs(normalize(p)),vec3(4.));
 w/=max(.0001,w.x+w.y+w.z);
 return dot(w,vec3(texture2D(grain,p.yz/512.).r,texture2D(grain,p.zx/512.).r,texture2D(grain,p.xy/512.).r));
}
float cloudValue(vec2 uv,vec2 dx,vec2 dy){
 vec2 p=uv+vec2(clock*.00024,0.);
 vec2 r=(fract(p+vec2(.03,-.12))-.5)*vec2(2.,1.);
 float amount=1.-smoothstep(.0,.062,length(r));
 float a=amount*2.7;
 vec2 drift=(mat2(cos(a),sin(a),-sin(a),cos(a))*r-r)*vec2(.5,1.);
 return smoothstep(.025,.93,textureGrad(cloudMap,p+drift,dx,dy).r);
}
void main(){
 vec3 n=normalize(surfacePoint);
 vec3 v=normalize(eye-surfacePoint);
 float d=length(eye-surfacePoint)*planetRadius;
 float viewHeight=max(0.,(length(eye)-1.)*planetRadius);
 vec3 L=normalize(lightLocal);
 float sunlight=dot(n,L);
 vec2 uv=sphereUV(n);
 vec2 dx=dFdx(uv),dy=dFdy(uv);
 dx.x-=floor(dx.x+.5);dy.x-=floor(dy.x+.5);
 vec3 tex=textureGrad(dayMap,uv,dx,dy).rgb;
 float pix=max(length(dFdx(n)),length(dFdy(n)))*planetRadius;
 float close=1.-smoothstep(.16,2.,pix);
 float cut=1.-smoothstep(40.,115.,d);
 vec3 east=normalize(vec3(n.z,0.,-n.x)+vec3(1e-8));
 vec3 north=normalize(cross(n,east));
 #ifdef EARTH
 float spacing=5.1;
 #else
 float spacing=1.36;
 #endif
 float radius=max(pix*.75,spacing);
 float lod=max(0.,log2(radius/spacing));
 vec3 u=east*radius/planetRadius,b=north*radius/planetRadius;
 float ex=heightKm(normalize(n+u),lod)-heightKm(normalize(n-u),lod);
 float ny=heightKm(normalize(n+b),lod)-heightKm(normalize(n-b),lod);
 vec3 grad=(ex*east+ny*north)/radius;
 vec3 pos=n*planetRadius;
 float grain1=noiseAt(pos*1.1)-.5;
 float grain2=noiseAt(pos*5.2)-.5;
 float grain3=noiseAt(pos*32.)-.5;
 float grit=grain1*.12+grain2*.076+grain3*.049;
 vec3 micro=vec3(grain1,grain2,grain3)*.145*close;
 float detailWeight=cut*(1.-smoothstep(.05,.4,pix));
 vec3 smallGrad=vec3(0.);
 if(detailWeight>.001){
   float ds=max(.15,pix*.9);
   vec3 a=east*ds/planetRadius,b0=north*ds/planetRadius;
   float h1=extra(normalize(n+a),alt,1.)-extra(normalize(n-a),alt,1.);
   float h2=extra(normalize(n+b0),alt,1.)-extra(normalize(n-b0),alt,1.);
   smallGrad=(east*h1+north*h2)*.5/ds*detailWeight;
 }
 float grazing=1.-max(0.,dot(n,v));
 #ifdef EARTH
 vec3 normal=normalize(n-grad*1.15-smallGrad*.48+micro*smoothstep(.1,2.,alt));
 float white=smoothstep(.46,.79,min(tex.r,tex.g));
 float ocean=smoothstep(.018,.079,tex.b-tex.r)*(1.-white)*(1.-smoothstep(.005,.2,alt));
 float illum=smoothstep(-.075,.14,sunlight);
 float soft=sqrt(max(0.,(dot(normal,L)+.052)/1.052));
 vec3 sea=tex*vec3(.62,.85,1.08)+vec3(.005,.027,.059);
 vec3 land=tex*vec3(1.08,1.14,1.07);
 float steep=smoothstep(.18,.72,length(grad+smallGrad*.49));
 float snow=smoothstep(2.79,3.54,alt+grit*9.+abs(n.y)*.71-steep*.67);
 vec3 forest=mix(land,vec3(.12,.225,.115)+grain2*.065,smoothstep(.1,.45,alt)*(1.-smoothstep(.98,2.55,alt))*.76);
 vec3 crag=mix(forest,vec3(.39,.36,.33),steep*.89);
 crag=mix(crag,vec3(.83,.88,.95),snow);
 land=mix(land,crag+grit,close);
 vec3 color=mix(land,sea,ocean)*(.048+soft*.995);
 vec3 waterN=normalize(n+micro*.26);
 float glint=pow(max(0.,dot(waterN,normalize(v+L))),92.);
 color+=ocean*glint*vec3(.65,.58,.5)*illum;
 float cloud=cloudValue(uv,dx,dy);
 vec2 off=vec2(dot(east,L),2.*dot(north,L))*.00054/max(.25,sunlight);
 float shade=cloudValue(uv+off,dx,dy);
 float coverage=smoothstep(14.,106.,viewHeight);
 color*=1.-.44*shade*coverage;
 float lightDay=pow(max(0.,sunlight+.055),.46);
 vec3 cloudColor=vec3(.91,.947,1.)*(.055+lightDay*.97);
 color=mix(color,cloudColor,cloud*coverage*.98);
 vec3 lights=textureGrad(nightMap,uv,dx,dy).rgb;
 color+=lights*(1.-smoothstep(-.21,.04,sunlight))*1.36*(1.-.33*cloud);
 vec2 cell=vec2(21.,13.)*uv;
 float flash=pow(max(0.,sin(clock*1.8+textureLod(grain,(floor(cell)+.5)/512.,0.).r*105.)),39.);
 color+=vec3(.45,.66,1.)*cloud*flash*(1.-illum)*exp(-23.*dot(fract(cell)-.5,fract(cell)-.5));
 float curtain=abs(uv.y-.5)-(.36+.017*sin(uv.x*37.7+clock*.33)+.008*sin(uv.x*75.398-clock*.49));
 float glow=exp(-abs(curtain)*109.)*(.6+.7*grain1);
 color+=vec3(.08,.95,.62)*glow*(1.-illum)*.85;
 float rim=pow(clamp(grazing,0.,1.),3.8);
 vec3 haze=mix(vec3(.016,.039,.096),vec3(.26,.55,1.),smoothstep(-.34,.52,sunlight));
 color+=haze*rim*.77*coverage;
 color+=vec3(.85,.28,.085)*exp(-abs(sunlight+.046)*20.)*rim*.64;
 color=mix(color,vec3(.67,.797,.96)*(.08+.94*illum),min(.98,1.-exp(-d*.0092))*(1.-coverage));
 color+=vec3(.005,.017,.05)*illum;
 #else
 vec3 localShadow=smallGrad*.84;
 vec2 p2=vec2(atan(n.z,-n.x),asin(clamp(n.y,-1.,1.)))*planetRadius;
 float f=1.-smoothstep(.012,.068,pix);
 f*=smoothstep(.0,1.,PI*planetRadius-abs(p2.x))*(1.-smoothstep(.92,.999,abs(n.y)));
 if(f>.001){
   vec2 st0=(p2+vec2(grain1,grain2)*.052)/.54;
   vec2 step0=vec2(.036,0.);
   localShadow+=f*.41/.072*((crater(st0+step0)-crater(st0-step0))*east+(crater(st0+step0.yx)-crater(st0-step0.yx))*north);
 }
 vec3 normal=normalize(n-grad*.86-localShadow+micro*.85);
 float incidence=dot(normal,L);
 float edge=smoothstep(-.036,.046,sunlight);
 float diff=pow(max(0.,incidence),.64);
 float scatter=pow(max(0.,incidence)/(max(0.,incidence)+max(.02,dot(normal,v))),.71);
 float shadow=1.;
 if(sunlight<.52 && sunlight>-.12){
   vec3 tangent=L-n*sunlight;
   for(int i=1;i<=5;i++){
     float s=radius*float(i*i);
     float hill=heightKm(normalize(n+tangent*s/planetRadius),lod);
     shadow=min(shadow,smoothstep(-.18,.16,(alt-hill)/s+sunlight+.015));
   }
 }
 float albedo=dot(tex,vec3(.3,.55,.15));
 vec3 regolith=mix(vec3(albedo),tex,.32)*vec3(1.065,1.042,1.012);
 regolith*=1.04+grit*1.32*close;
 vec3 color=regolith*(.032+edge*(.16+.84*shadow)*(.72*diff+.69*scatter));
 color+=vec3(.004,.006,.012)*(1.-edge);
 #endif
 gl_FragColor=vec4(color,1.);
}`
const cubeAxes = [
  [V(1, 0, 0), V(0, 1, 0)],
  [V(-1, 0, 0), V(0, 1, 0)],
  [V(0, 0, 1), V(1, 0, 0)],
  [V(0, 0, -1), V(1, 0, 0)],
  [V(0, 1, 0), V(0, 0, 1)],
  [V(0, 1, 0), V(0, 0, -1)],
]
function cube() {
  const g = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1, resolution, resolution))
  const buffers = [
    ['patchOrigin', 4],
    ['patchU', 3],
    ['patchV', 3],
  ].map(([name, n]) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(1500 * n), n)
    a.setUsage(T.DynamicDrawUsage)
    g.setAttribute(name, a)
    return a
  })
  const mid = V(),
    start = V(),
    axis = V()
  function update(eye) {
    let count = 0
    const distance = eye.length()
    for (const [u, v] of cubeAxes) {
      axis.crossVectors(u, v)
      function tile(x, y, w) {
        mid
          .copy(axis)
          .addScaledVector(u, x + w / 2)
          .addScaledVector(v, y + w / 2)
          .normalize()
        if (distance > 1 && mid.dot(eye) / distance < 1 / distance - 0.71 * w - 0.18) return
        const d = mid.distanceTo(eye)
        if (w > 0.25 || (w > 0.00023 && d < 1.65 * w)) {
          const half = w * 0.5
          tile(x, y, half)
          tile(x + half, y, half)
          tile(x, y + half, half)
          tile(x + half, y + half, half)
          return
        }
        start.copy(axis).addScaledVector(u, x).addScaledVector(v, y)
        buffers[0].setXYZW(count, start.x, start.y, start.z, w)
        buffers[1].setXYZ(count, u.x, u.y, u.z)
        buffers[2].setXYZ(count, v.x, v.y, v.z)
        count++
      }
      tile(-1, -1, 2)
    }
    g.instanceCount = count
    for (const b of buffers) {
      b.clearUpdateRanges()
      b.addUpdateRange(0, count * b.itemSize)
      b.needsUpdate = true
    }
  }
  return { geometry: g, update }
}
export function detailedPlanet(b, texture) {
  const earth = b.id === 'earth'
  const r = earth ? 6371 : 1737.4
  const relief = texture(earth ? 'elevation' : 'lola')
  const uniforms = {
    dayMap: { value: texture(earth ? 'hd_earth_daymap' : 'hd_moon') },
    nightMap: { value: earth ? texture('hd_earth_nightmap') : null },
    cloudMap: { value: earth ? texture('hd_earth_clouds') : null },
    grain: { value: field },
    relief: { value: relief },
    planetRadius: { value: r },
    ready: { value: 0 },
    eye: { value: V() },
    lightLocal: { value: V() },
    clock: { value: 0 },
  }
  const mat = new T.ShaderMaterial({
    uniforms,
    vertexShader: vertex,
    fragmentShader: fragment,
    defines: earth ? { EARTH: 1 } : {},
  })
  const tiles = cube()
  const detail = new T.Mesh(tiles.geometry, mat)
  detail.frustumCulled = false
  b.group.add(detail)
  const base = b.mesh
  const inv = new T.Quaternion(),
    eye = uniforms.eye.value
  const passive = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
  const simple = base.material
  let leaving = false
  function update(camera, time) {
    const active = camera.position.distanceTo(b.pos) < b.r * 54
    detail.visible = active
    base.material = active ? passive : simple
    if (!active) {
      leaving = false
      return
    }
    detail.quaternion.copy(base.quaternion)
    detail.scale.copy(base.scale)
    inv.copy(base.quaternion).invert()
    eye.copy(camera.position).sub(b.pos).divideScalar(b.r).applyQuaternion(inv)
    const light = uniforms.lightLocal.value.copy(simple.uniforms.light.value).applyQuaternion(inv)
    const day = 1 - T.MathUtils.smoothstep((eye.length() - 1) * r, 40, 520)
    if (day > 0 && (b.surveying || leaving)) {
      const n = eye.clone().normalize(),
        east = V(n.z, 0, -n.x).normalize()
      const L = east
        .multiplyScalar(-0.91)
        .addScaledVector(V().crossVectors(n, east), 0.21)
        .addScaledVector(n, earth ? 0.44 : 0.26)
        .normalize()
      light.lerp(L, day).normalize()
    }
    leaving = b.surveying || (leaving && day > 0)
    uniforms.clock.value = time
    uniforms.ready.value = relief.image ? 1 : 0
    tiles.update(eye)
  }
  return { update, r }
}

export function flight() {
  let body,
    earth,
    km,
    phase = 0,
    elevation,
    target,
    turn = 0,
    tilt = 0
  const up = V(),
    forward = V(),
    right = V(),
    delta = V(),
    viewUp = V(),
    dir = V()
  const q = new T.Quaternion(),
    m = new T.Matrix4(),
    dest = new T.Quaternion()
  const startPos = V(),
    startRotation = new T.Quaternion()
  const places = {
    earth: [
      ['Альпы', 45.65, 7.05, 7, 0],
      ['Гималаи', 27.48, 86.84, 16, 0],
      ['Гранд-Каньон', 35.9, -112.2, 12, 0],
      ['Атлантика', 28, -17, 40, 1.3],
    ],
    moon: [
      ['Коперник', 8.22, -20.08, 13, 0],
      ['Тихо', -44.5, -11.2, 13, 0],
      ['Море Спокойствия', 0.674, 23.473, 22, -0.6],
      ['Платон', 50.05, -9.3, 14, 0],
    ],
  }
  let place = 0,
    startFov = 40,
    lift = 0
  function enter(b, camera, index = 0) {
    body = b
    earth = b.id === 'earth'
    km = b.detail.r
    place = index
    const [, lat, lon, height, az] = places[b.id][place]
    const x = lon * RAD,
      y = lat * RAD
    up.set(Math.cos(x) * Math.cos(y), Math.sin(y), -Math.sin(x) * Math.cos(y))
    right.set(-Math.sin(x), 0, -Math.cos(x))
    forward.crossVectors(up, right).normalize().applyAxisAngle(up, -az)
    turn = tilt = 0
    elevation = target = height
    startPos.copy(camera.position).sub(b.pos)
    startRotation.copy(camera.quaternion)
    startFov = camera.fov
    const goal = up.clone().applyQuaternion(b.mesh.quaternion)
    lift =
      (1 - T.MathUtils.smoothstep(startPos.length() / b.r, 1.02, 1.7)) *
      Math.min(0.62, goal.angleTo(startPos) * 0.32)
    phase = 0
  }
  const zoom = (f) => {
    target = clamp(target * f, earth ? 6.6 : 11.5, km * 22)
  }
  function move(camera, dt, keys) {
    const axis = (a, b) => Number(keys.has('Key' + a)) - Number(keys.has('Key' + b))
    phase = Math.min(1, phase + dt / 2.5)
    const t = T.MathUtils.smootherstep(phase, 0, 1)
    zoom(Math.exp(axis('E', 'Q') * dt * 1.6))
    elevation *= Math.exp(Math.log(target / elevation) * (1 - Math.exp(-7 * dt)))
    if (earth) {
      const lat = Math.asin(up.y) / RAD,
        lon = Math.atan2(-up.z, up.x) / RAD
      const zone = Math.max(Math.abs(lat - 31) / 9, Math.abs(lon - 85) / 21)
      elevation = Math.max(elevation, 6.6 + 3.6 * (1 - T.MathUtils.smoothstep(zone, 0.76, 1)))
    }
    const high = T.MathUtils.smoothstep(Math.log(elevation / km), -4.1, 0.24)
    if (turn !== 0) {
      forward.applyAxisAngle(up, -turn).normalize()
      turn = 0
    }
    right.crossVectors(forward, up).normalize()
    delta.copy(forward).multiplyScalar(axis('W', 'S')).addScaledVector(right, axis('D', 'A'))
    if (delta.lengthSq() > 0) {
      const rate = Math.min(1.05, ((elevation + 2) * 0.31) / km) * (keys.has('Shift') ? 4 : 1)
      q.setFromAxisAngle(delta.crossVectors(up, delta).normalize(), dt * rate)
      up.applyQuaternion(q).normalize()
      forward.applyQuaternion(q).normalize()
    }
    const pitch = clamp((earth ? -0.215 : -0.32) + tilt, -1.56, 1.24) * (1 - high) - high * Math.PI * 0.5
    dir.copy(forward).multiplyScalar(Math.cos(pitch)).addScaledVector(up, Math.sin(pitch))
    viewUp.crossVectors(right, dir).normalize()
    const rot = body.mesh.quaternion
    dest.setFromRotationMatrix(m.makeBasis(right, viewUp, dir.negate())).premultiply(rot)
    const ratio = elevation / km
    const far = Math.max(0.001, startPos.length() / body.r - 1)
    const h = Math.exp(Math.log(far) * (1 - t) + Math.log(ratio) * t) + lift * Math.sin(Math.PI * t) ** 4
    const normal = up.clone().applyQuaternion(rot)
    const initial = startPos.lengthSq() > 1e-12 ? startPos.clone().normalize() : normal.clone()
    const arc = new T.Quaternion().setFromUnitVectors(initial, normal)
    initial.applyQuaternion(q.identity().slerp(arc, t))
    camera.position.copy(body.pos).addScaledVector(initial, body.r * (1 + h))
    const look = initial.clone().negate()
    const skyUp = forward
      .clone()
      .applyQuaternion(rot)
      .applyQuaternion(q.identity().slerp(arc, t - 1))
    camera.quaternion.setFromRotationMatrix(m.lookAt(V(), look, skyUp))
    camera.quaternion.slerp(dest, T.MathUtils.smoothstep(t, lift > 0 ? 0.76 : 0.61, 1))
    if (t < 0.32) camera.quaternion.slerp(startRotation, 1 - T.MathUtils.smoothstep(t, 0, 0.32))
    camera.near = clamp(h * body.r * 0.031, 0.000003, 1.5)
    camera.fov = 40 + (startFov - 40) * (1 - t) + 24 * (1 - high) * t
    return h * km
  }
  function look(dx, dy) {
    const high = T.MathUtils.smoothstep(Math.log(elevation / km), -4.1, 0.24)
    if (high > 0) {
      const distance = Math.min(0.012, 0.002 + (elevation / km) * 0.003)
      right.crossVectors(forward, up).normalize()
      delta.copy(right).multiplyScalar(-dx).addScaledVector(forward, dy)
      const angle = delta.length() * distance * high
      if (angle > 0) {
        q.setFromAxisAngle(delta.crossVectors(up, delta).normalize(), angle)
        up.applyQuaternion(q).normalize()
        forward.applyQuaternion(q).normalize()
      }
    }
    turn += dx * 0.004 * (1 - high)
    tilt = clamp(tilt - dy * 0.004 * (1 - high), -1.3, 1.5)
  }
  function coordinates() {
    const lat = Math.asin(up.y) / RAD,
      lon = Math.atan2(-up.z, up.x) / RAD
    return (
      Math.abs(lat).toFixed(2) +
      '° ' +
      (lat >= 0 ? 'с. ш.' : 'ю. ш.') +
      '  ·  ' +
      Math.abs(lon).toFixed(2) +
      '° ' +
      (lon >= 0 ? 'в. д.' : 'з. д.')
    )
  }
  return {
    enter,
    move,
    zoom,
    look,
    coordinates,
    places,
    get place() {
      return place
    },
  }
}
