import { detailedPlanet } from './globes.js'
import { iceField, landscape } from './surface.js'
import { phenomena } from './effects.js'
import * as T from 'three'
import { ImprovedNoise } from 'three/examples/jsm/math/ImprovedNoise.js'
import { bodies, byId, random, systems } from './universe.js'
const V = (...xyz) => new T.Vector3(...xyz)
export const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(40, 1, 0.005, 280000)
const canvas = document.querySelector('canvas')
let renderer
try {
  renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
} catch (error) {
  document.body.innerHTML =
    '<main style="position:fixed;inset:10%;display:grid;align-content:center"><h1>ASTRA</h1><p>Для полёта нужен WebGL 2. Откройте файл в современном браузере с включённым аппаратным ускорением.</p></main>'
  throw error
}
const loader = new T.TextureLoader(),
  cache = {}
function decodeBytes(encoded) {
  const decoded = atob(encoded),
    out = new Uint8Array(decoded.length)
  for (let i = 0; i < out.length; i++) out[i] = decoded.charCodeAt(i)
  return out
}
if (window.maps) {
  for (const name of Object.keys(window.maps)) {
    const url = window.maps[name]
    const [head, base64] = url.split(',')
    const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(base64) : decodeBytes(base64)
    window.maps[name] = URL.createObjectURL(new Blob([bytes], { type: head.slice(5, -7) }))
  }
}
export const mapURL = (name) =>
  window.maps?.[name] ||
  './textures/' +
    (name.startsWith('hd_') || ['pluto', 'enceladus', 'lola', 'elevation'].includes(name)
      ? ''
      : name === 'stars_milky_way'
        ? '8k_'
        : '2k_') +
    name +
    (name === 'saturn_ring_alpha' || name === 'lola' ? '.png' : '.jpg')
function texture(name) {
  if (!cache[name]) {
    const t = loader.load(mapURL(name))
    t.wrapS = T.RepeatWrapping
    t.anisotropy = 6
    if (['hd_earth_clouds', 'lola', 'elevation'].includes(name)) t.format = T.RedFormat
    cache[name] = t
  }
  return cache[name]
}
const rand = random(538)
const vert = `
 varying vec3 N,P,localPos,toEye;
 varying vec2 st;
 void main(){
   st=uv;localPos=position;
   N=normalize(mat3(modelMatrix)*normal);
   P=mat3(modelMatrix)*position;
   toEye=-(modelViewMatrix*vec4(position,1.)).xyz*mat3(viewMatrix);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`
function shader(uniforms, fragmentShader, props = {}) {
  return new T.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: 'varying vec3 N,P,localPos,toEye;varying vec2 st;\n' + fragmentShader,
    uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
    ...props,
  })
}
const globe = new T.SphereGeometry(1, 128, 80)
const small = new T.SphereGeometry(1, 24, 16)
const sky = new T.Mesh(
  globe,
  shader(
    { stars: texture('stars_milky_way') },
    `
uniform sampler2D stars;
void main(){
 vec3 s=texture2D(stars,st).rgb;
 float k=dot(s,vec3(.29,.55,.16));
 vec3 dust=mix(vec3(.33,.51,.86),vec3(.86,.64,.48),smoothstep(.42,.52,st.x));
 vec3 base=vec3(.009,.014,.032);
 gl_FragColor=vec4(base+pow(k,.97)*dust*1.98+s*.24,1.);
}`,
    { side: T.BackSide, depthWrite: false },
  ),
)
sky.scale.setScalar(180000)
sky.rotation.order = 'ZXY'
sky.rotation.set(-0.09, Math.PI * 0.5, 0.43)
sky.renderOrder = -5
scene.add(sky)
const field = new T.BufferGeometry(),
  pts = [],
  brightness = [],
  colors = []
for (let i = 0; i < 19500; i++) {
  const p = V().setFromSphericalCoords(160000, Math.acos(2 * rand() - 1), rand() * 6.283)
  pts.push(...p.toArray())
  const n = rand() ** 7
  brightness.push(0.35 + rand() * 0.45 + n * 1.35 + (rand() > 0.986 ? 2.1 : 0))
  colors.push(...(rand() > 0.73 ? [1, 0.8, 0.65] : rand() > 0.5 ? [0.59, 0.77, 1] : [0.93, 0.96, 1]))
}
field.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
field.setAttribute('luma', new T.Float32BufferAttribute(brightness, 1))
field.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
const points = new T.Points(
  field,
  new T.ShaderMaterial({
    uniforms: { dpr: { value: 1 } },
    vertexShader: `attribute float luma; attribute vec3 color; varying vec3 c; varying float k; uniform float dpr;
  void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=dpr*max(4.5,luma*5.);c=color;k=luma;}`,
    fragmentShader: `varying vec3 c; varying float k; void main(){
    vec2 p=gl_PointCoord-.5;float r=length(p);
    float v=.72*exp(-r*r*80.)+.118*exp(-r*r*16.);
    if(k>2.45)v+=.08*exp(-abs(p.x*p.y)*190.)*(1.-smoothstep(.08,.5,r));
    gl_FragColor=vec4(c*v*k,1.);
  }`,
    transparent: false,
    depthTest: false,
    blending: T.AdditiveBlending,
    depthWrite: false,
  }),
)
points.renderOrder = -4
scene.add(points)
const ringMap = texture('saturn_ring_alpha')
ringMap.wrapS = T.ClampToEdgeWrapping
const bodyFrag = `
uniform sampler2D albedo,clouds,night,band;
uniform vec3 light,tint,axis,center;
uniform float time,radius;
uniform bool saturn,earth,star,rock,ringed,air,ocean,gas;
uniform float seed;
float hash(vec3 p){
  p=fract(p*vec3(.1031,.11369,.13787));
  p+=dot(p,p.yzx+19.19);
  return fract((p.x+p.y)*p.z);
}
float noise3(vec3 p){
  vec3 i=floor(p);
  vec3 f=fract(p); f=f*f*(3.-2.*f);
  vec2 u=vec2(0.,1.);
  return mix(mix(mix(hash(i),hash(i+u.yxx),f.x),mix(hash(i+u.xyx),hash(i+u.yyx),f.x),f.y),
    mix(mix(hash(i+u.xxy),hash(i+u.yxy),f.x),mix(hash(i+u.xyy),hash(i+u.yyy),f.x),f.y),f.z);
}
float terrain(vec3 p){
  float value=0.,scale=.5;
  for(int i=0;i<9;i++){
    value+=noise3(p)*scale;
    p=p.yzx*2.15+vec3(3.83,15.1,-.1);scale*=.52;
  }
  return value;
}
void main(){
 vec3 L=normalize(light);
 vec3 n=normalize(N);
 vec3 v=normalize(toEye);
 vec2 uv=st;
 if(gas){
  uv.x+=.003*time*sin(uv.y*57.)+.0018*time*cos(uv.y*27.);
  uv.y+=.0015*sin(uv.x*38.+time*.27);
 }
 vec3 tex=texture2D(albedo,uv).rgb;
 vec3 col=tex*tint;
 if(star){
   col=pow(col,vec3(1.,1.4,1.6))*vec3(1.46,1.06,.77);
   col+=vec3(.38,.47,.12)*pow(1.-abs(dot(v,n)),2.);
   gl_FragColor=vec4(col,1.);return;
 }
 if(ocean){
   vec3 point=normalize(localPos);
   float h=terrain(point*3.4+seed)-.55;
   float lat=abs(point.y);
   float coast=smoothstep(-.05,.003,h);
   vec3 sea=mix(vec3(.023,.126,.26),vec3(.07,.53,.58),coast);
   vec3 land=mix(vec3(.8,.6,.35),vec3(.2,.35,.23),smoothstep(.0,.053,h));
   land=mix(land,vec3(.52,.38,.32),smoothstep(.08,.14,h));
   col=mix(sea,land,smoothstep(-.002,.002,h));
   col=mix(col,vec3(.92,.9,.82),smoothstep(.84,1.,lat+h));
   float cloudsMask=texture2D(clouds,vec2(st.x+seed*.1+time*.0003,st.y)).r;
   col=mix(col*tint,vec3(1.),cloudsMask*.87);
   col+=.43*pow(max(0.,dot(n,normalize(L+v))),58.)*(1.-smoothstep(-.02,.0,h));
 }
 if(rock){
   float h=tex.r;
   vec3 dx=dFdx(P),dy=dFdy(P);
   vec3 r1=cross(dy,n),r2=cross(n,dx);
   float det=dot(dx,r1);
   n=normalize(n-(dFdx(h)*r1+dFdy(h)*r2)*radius*.027/(det+1.e-12));
 }
 float nd=dot(n,L);
 float rim=pow(1.-max(0.,dot(n,v)),3.);
 float day=smoothstep(-.13,.19,nd);
 float bright=pow(max(0.,(nd+.12)/1.12),.55);
 if(saturn){
   col=(col-vec3(.68)) *1.36 +vec3(.69,.656,.625);
   col*=vec3(1.04,1.01,.97);
   col+=(.009*sin(st.y*1942.)+.005*sin(st.y*3892.))*(1.-smoothstep(.0004,.002,fwidth(st.y)));
 }
 if(earth){
   vec2 cloudUV=vec2(st.x+time*.0028,st.y+.002*cos(st.x*37.+time*.43));
   vec2 vortex=(fract(cloudUV+vec2(.03,-.12))-.5)*vec2(2.,1.);
   float spiral=1.-smoothstep(.0,.076,length(vortex));
   float winding=spiral*3.6;
   vec2 swirled=mat2(cos(winding),sin(winding),-sin(winding),cos(winding))*vortex;
   float cloud=texture2D(clouds,cloudUV+(swirled-vortex)*vec2(.5,1.)).r;
   float turbulence=noise3(vec3(swirled*118.,time*.16));
   float bands=sin(4.*atan(swirled.x,swirled.y)+time+2.7*turbulence);
   cloud+=.71*spiral*(.55+.45*bands)*(.18+turbulence)*smoothstep(.003,.011,length(vortex));
   col=mix(col*vec3(1.,1.14,1.32),vec3(1.15),cloud);
   col+=.42*pow(max(0.,dot(n,normalize(L+v))),48.)*max(0.,tex.b-tex.r)*4.;
 }
 float shade=1.;
 if(ringed){
   vec3 p=P/radius;
   float t=-dot(p,axis)/dot(L,axis);
   float x=(length(p+L*t)-1.12)/1.19;
   if(t>0. && x>0. && x<1.) shade=1.-.77*texture2D(band,vec2(x,.5)).a;
 }
 vec3 color=col*(.047+bright*1.01)*shade;
 color+=vec3(.003,.006,.014)*(1.-day);
 if(earth) color+=texture2D(night,st).rgb*(1.-day)*1.28;
 if(earth||ocean||gas){
    vec2 weather=vec2(fract(st.x+.0028*time),st.y);
    float c=texture2D(clouds,weather).r;
    vec2 cell=floor(weather*vec2(16.,8.));
    float id=hash(vec3(cell,seed));
    float pulse=pow(max(0.,sin(time*2.35+id*127.)),23.);
    float flicker=.54+.41*sin(11.*time+id*4.);
    float glow=exp(-19.*dot(fract(weather*vec2(16.,8.))-.5,fract(weather*vec2(16.,8.))-.5));
    color+=vec3(.49,.65,1.)*glow*pulse*flicker*(.21+1.6*c)*(1.-day*.91)*step(.68,id);
    float pole=abs(st.y-.5);
    float wave=.346+.018*sin(st.x*37.+time*.39)+.012*sin(st.x*71.-time*.72);
    float aurora=exp(-pow(abs(pole-wave)*71.,1.24))*(.44+.56*noise3(vec3(st.x*213.,pole*9.,time*.74)));
    color+=mix(vec3(.12,.93,.61),vec3(.39,.28,.96),smoothstep(.0,.027,pole-wave))*aurora*(1.-day)*.84;
 }
 vec3 edge=(earth||ocean)?vec3(.19,.52,1.0):mix(vec3(.7,.74,.85),col,.48);
 if(air) color+=edge*rim*(.065+day*(earth?1.1:.39))*shade;
 color+=vec3(.065,.07,.095)*rim*(1.-day);
 gl_FragColor=vec4(color,1.);
}`
const ringFrag = `
 uniform sampler2D band;
 uniform vec3 light,center,axis;
 uniform float radius,opacity;
 void main(){
  vec3 p=P/radius;
  float x=clamp((length(p)-1.12)/1.19,0.,1.);
  vec4 tex=texture2D(band,vec2(x,.5));
  vec3 L=normalize(light);
  float d=length(p-L*min(0.,dot(p,L)));
  float shade=.105+.895*smoothstep(.945,1.025,d);
  float side=dot(cameraPosition-center,axis)*dot(L,axis)>0.?1.:.65;
  float grain=(sin(x*1092.)*.022+.013*sin(2524.*x))*(1.-smoothstep(.00025,.002,fwidth(x)));
  vec3 col=(tex.rgb*1.12+vec3(.24,.21,.17)+grain)*vec3(1.05,1.,.96);
  gl_FragColor=vec4(col*shade*side, min(1.,tex.a*1.14)*opacity);
 }`
const ringGeo = new T.RingGeometry(1.12, 2.31, 300)
const noise = new ImprovedNoise()
function rockGeometry(seed, detail, elongation) {
  const g = new T.IcosahedronGeometry(1, detail),
    p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const v = V().fromBufferAttribute(p, i)
    let k = 0.9
    for (let j = 1; j <= 16; j *= 2) k += (noise.noise(v.x * j + seed, v.y * j, v.z * j) * 0.28) / j
    p.setXYZ(i, v.x * k * elongation, v.y * k * 0.82, v.z * k)
  }
  g.computeVertexNormals()
  return g
}
const spriteCanvas = document.createElement('canvas')
spriteCanvas.width = spriteCanvas.height = 256
const ctx = spriteCanvas.getContext('2d'),
  glow = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
for (const [r, a] of [
  [0, 1],
  [0.14, 0.86],
  [0.17, 0.42],
  [0.25, 0.17],
  [0.4, 0.07],
  [0.7, 0.015],
  [1, 0],
])
  glow.addColorStop(r, 'rgba(255,255,255,' + a + ')')
ctx.fillStyle = glow
ctx.fillRect(0, 0, 256, 256)
const glowTex = new T.CanvasTexture(spriteCanvas)
export const targets = []
function createBody(b) {
  const group = (b.group = new T.Group())
  group.position.copy(b.pos)
  const isStar = b.kind === 'star',
    isEarth = b.id === 'earth'
  const light = V().subVectors(b.system.pos, b.pos)
  if (!light.length()) light.set(-1, 0, 0.4)
  light.y = light.length() * 0.62
  if (b.id === 'saturn') light.set(-0.94, 0.56, 0.215)
  light.normalize()
  b.viewAngle = isStar || b.host ? 0 : Math.atan2(light.x, light.z) + 1.14
  if (b.id === 'saturn') b.viewAngle = 0
  if (isEarth)
    light
      .set(-0.72, 0.38, 0.562)
      .applyAxisAngle(V(0, 1, 0), b.viewAngle)
      .normalize()
  if (b.host) {
    b.viewAngle = b.host.viewAngle
    b.pos
      .sub(b.host.pos)
      .applyAxisAngle(V(0, 1, 0), b.viewAngle)
      .add(b.host.pos)
    group.position.copy(b.pos)
    light.copy(b.host.mesh.material.uniforms.light.value)
  }
  const orient = new T.Quaternion().setFromEuler(new T.Euler(0.237, b.viewAngle, b.tilt ?? 0.12, 'YXZ'))
  const axis = V(0, 1, 0).applyQuaternion(orient)
  const ocean = b.texture === 'earth_daymap' && !isEarth
  const uniforms = {
    ocean,
    opacity: 1,
    gas: b.kind === 'planet' && b.r > 2,
    seed: b.seed ?? bodies.indexOf(b) * 1.71,
    albedo: texture(b.texture),
    clouds: isEarth || ocean || b.r > 2 ? texture('earth_clouds') : null,
    night: isEarth ? texture('earth_nightmap') : null,
    band: ringMap,
    light,
    tint: b.tint || [1, 1, 1],
    axis,
    center: b.pos,
    radius: b.r,
    earth: isEarth,
    saturn: b.texture === 'saturn',
    star: isStar,
    air: isEarth || ocean || b.r > 2 || b.id === 'venus' || b.id === 'titan',
    ringed: !!b.rings,
    rock: b.kind === 'rock',
    time: 0,
  }
  const geom =
    b.kind === 'rock'
      ? rockGeometry(
          b.instance ? 8 + Math.floor((Number(b.id.slice(2)) - 1) / 400) : rand() * 10,
          48,
          b.id === 'ida' ? 1.68 : 1.16,
        )
      : globe
  const mesh = (b.mesh = new T.Mesh(geom, shader(uniforms, bodyFrag)))
  mesh.scale.setScalar(b.r)
  mesh.quaternion.copy(orient)
  mesh.rotateY(
    isEarth
      ? -1.88
      : b.id === 'moon'
        ? -1.5
        : b.id === 'pluto'
          ? -1.57
          : b.instance
            ? Number(b.id.slice(2)) * 0.72
            : rand() * 4,
  )
  mesh.userData.object = b
  group.add(mesh)
  targets.push(mesh)
  if (
    isEarth ||
    ocean ||
    b.id === 'mars' ||
    b.id === 'titan' ||
    b.id === 'venus' ||
    (b.kind === 'planet' && b.r > 2)
  ) {
    const shell = new T.Mesh(
      globe,
      shader(
        { ...uniforms, blue: isEarth || ocean || b.id === 'neptune' || b.id === 'uranus' },
        `
      uniform vec3 light,center;
      uniform float radius;
      uniform bool blue,earth;uniform sampler2D clouds;
      void main(){
       vec3 ray=normalize(-toEye);
       vec3 p=(toEye+P)/radius;
       vec3 closest=p-ray*dot(ray,p);
       float h=length(closest)-1.;
       float depth=max(0.,1.-max(0.,h)/.048);
       float lit=smoothstep(-.44,.52,dot(light,normalize(closest)));
       float k=pow(depth,5.)*(.055+lit*.96);
       vec3 col=blue?vec3(.185,.525,1.):vec3(.81,.47,.21);
       if(earth){
         float height=(length(p)-1.)*6371.;
         float sinElev=dot(normalize(p),ray);
         float mu=max(0.,sinElev);
         float low=1.-smoothstep(20.,172.,height);
         float nearHorizon=exp(-max(0.,mu)*7.);
         vec3 blueSky=mix(vec3(.025,.109,.275),vec3(.68,.808,.97),nearHorizon);
         vec3 tangent=normalize(cross(normalize(p),vec3(.001,1.,.001)));
         vec2 cloudUV=vec2(dot(ray,tangent),dot(ray,cross(tangent,normalize(p))));
         float wisps=texture2D(clouds,vec2(.34,.48)+cloudUV*.085/(.17+mu)).r;
         blueSky=mix(blueSky,vec3(.97,.986,1.),wisps*.47*smoothstep(-.05,.26,sinElev));
         blueSky+=.35*pow(max(0.,dot(ray,light)),42.);
         float illum=max(smoothstep(-.28,.21,dot(normalize(p),light)),low);
         float alpha=low*illum+(1.-low)*min(1.,k);
         vec3 horizon=mix(col,blueSky,low);
         gl_FragColor=vec4(horizon,alpha);
       }else gl_FragColor=vec4(col*k,1.);
      }`,
        {
          side: T.BackSide,
          transparent: true,
          blending: isEarth ? T.NormalBlending : T.AdditiveBlending,
          depthWrite: false,
        },
      ),
    )
    shell.renderOrder = 8
    shell.scale.setScalar(b.r * 1.048)
    group.add(shell)
  }
  if (b.rings) {
    const ring = new T.Mesh(
      ringGeo,
      shader(uniforms, ringFrag, {
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
        forceSinglePass: true,
      }),
    )
    ring.scale.setScalar(b.r)
    ring.quaternion.copy(orient)
    ring.rotateX(-Math.PI / 2)
    ring.userData.object = b
    group.add(ring)
    targets.push(ring)
  }
  if (isStar) {
    const sprite = (b.glare = new T.Sprite(
      new T.SpriteMaterial({
        map: glowTex,
        color: b.tint?.[2] > 1 ? 0x88ccff : 0xff9f4d,
        blending: T.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    ))
    sprite.scale.setScalar(b.r * 7)
    group.add(sprite)
  }
  scene.add(group)
  if (b.id === 'earth' || b.id === 'moon') b.detail = detailedPlanet(b, texture)
}
for (const b of bodies) if (b.kind === 'star' || b.system === systems[0]) createBody(b)
const animateEffects = phenomena(scene, targets, sky, glowTex, texture)
createBody(byId.rogue)
export const ice = iceField(byId.saturn, texture)
export const surface = landscape()
const belt = new T.Group()
export const fragments = []
const dummyMatrix = new T.Matrix4()
const fragmentNotes = [
  'Фрагмент с неровной поверхностью. Многие небольшие астероиды образовались при столкновениях более крупных тел в главном поясе.',
  'Небольшой астероид неправильной формы. На таком теле собственной гравитации недостаточно, чтобы придать ему форму шара.',
  'Каменная глыба в главном поясе. По изменениям яркости подобных астероидов астрономы определяют скорость их вращения.',
  'Обломок в окрестностях орбиты Цереры. Маленькие астероиды иногда состоят из скопления более мелких камней, которые удерживает вместе их слабое притяжение.',
  'Малое тело между орбитами Марса и Юпитера. Рельеф подобных объектов меняется при ударах небольших метеороидов.',
]
let focusedFragment = null
function toggleFragment(b, enabled) {
  const { mesh, index, original } = b.instance
  mesh.setMatrixAt(index, enabled ? dummyMatrix.makeScale(0, 0, 0) : original)
  mesh.instanceMatrix.needsUpdate = true
  if (enabled) {
    createBody(b)
  } else {
    scene.remove(b.group)
    targets.splice(targets.indexOf(b.mesh), 1)
    b.mesh.geometry.dispose()
    b.mesh.material.dispose()
    b.mesh = b.group = null
  }
}
function selectFragment(b) {
  if (focusedFragment === b || (!focusedFragment && !b.instance)) return
  if (focusedFragment) toggleFragment(focusedFragment, false)
  focusedFragment = b.instance ? b : null
  if (focusedFragment) toggleFragment(b, true)
}

for (let j = 0; j < 5; j++) {
  const mesh = new T.InstancedMesh(
    rockGeometry(8 + j, 3, 1 + rand() * 0.65),
    new T.MeshStandardMaterial({ map: texture('mercury'), color: 0x938f89, roughness: 0.95 }),
    400,
  )
  mesh.userData.fragments = []
  const dummy = new T.Object3D()
  for (let i = 0; i < 400; i++) {
    const angle = rand() * 6.283,
      d = 79 + rand() * 25
    dummy.position.set(Math.cos(angle) * d, (rand() - 0.5) * 8, Math.sin(angle) * d)
    if (dummy.position.distanceTo(bodies.find((b) => b.id === 'vesta').pos) < 2) dummy.position.y += 4
    dummy.rotation.set(rand() * 6, rand() * 6, rand() * 6)
    dummy.scale.setScalar(0.024 + rand() ** 3 * 0.245)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
    const n = fragments.length + 1,
      r = dummy.scale.x
    const id = 'A-' + String(n).padStart(4, '0')
    const b = {
      id,
      name: id,
      system: systems[0],
      kind: 'rock',
      type: 'Астероид',
      texture: 'mercury',
      r,
      pos: dummy.position.clone(),
      instance: { index: i, mesh, original: dummy.matrix.clone() },
      desc: fragmentNotes[j],
      stats: { Область: 'Главный пояс', 'Условный диаметр': Math.round(1000 * r) + ' м' },
    }
    mesh.userData.fragments.push(b)
    fragments.push(b)
    byId[id] = b
  }
  belt.add(mesh)
  targets.push(mesh)
}
scene.add(belt, new T.AmbientLight(0x899ac0, 0.47), new T.PointLight(0xffefd9, 2.1, 0, 0))
export function prepare(b) {
  selectFragment(b)
  for (const member of b.system.members) if (!member.group) createBody(member)
}
const paths = new T.Group()
scene.add(paths)
for (const b of systems[0].members) {
  if (b.kind === 'star' || b.kind === 'rock') continue
  const parent = b.host || systems[0].star
  const rel = b.pos.clone().sub(parent.pos)
  const other = V(rel.z, 0, -rel.x).normalize().multiplyScalar(rel.length())
  const vertices = []
  for (let i = 0; i < 280; i++) {
    const a = (2 * Math.PI * i) / 280
    vertices.push(parent.pos.clone().addScaledVector(rel, Math.cos(a)).addScaledVector(other, Math.sin(a)))
  }
  const line = new T.LineLoop(
    new T.BufferGeometry().setFromPoints(vertices),
    new T.LineBasicMaterial({ color: 0xabc4de, transparent: true, opacity: 0.2, depthWrite: false }),
  )
  line.userData.body = b
  paths.add(line)
}
let elapsed = 0
export function draw(dt, settings, selected, free, ground, keys, surveying) {
  if (settings.spin) elapsed += dt
  if (ground >= 0.999) {
    surface.render(renderer, dt, keys, 1)
    return
  }
  ice.update(camera, elapsed)
  animateEffects(elapsed, camera, selected)
  sky.position.copy(camera.position)
  points.position.copy(camera.position)
  for (const s of systems) {
    if (s.members[0].fx && s.members[0].fx !== 'rogue') continue
    const distance = camera.position.distanceTo(s.pos)
    if (s.members[0].procedural && !s.star.group && distance < 3300) createBody(s.star)
    if (distance < 400 && s.members[1] && !s.members[1].group)
      for (const member of s.members) if (!member.group) createBody(member)
    for (const b of s.members) {
      if (!b.group) continue
      const d = camera.position.distanceTo(b.pos)
      b.group.visible = (!!b.glare && d < 7400) || d < b.r * 230 || b === selected
      if (b.glare) b.mesh.visible = d < 3000 || b.system === selected.system
      if (!b.group.visible) continue
      if (b.kind !== 'rock') b.mesh.geometry = d > b.r * 96 ? small : globe
      if (b.glare) {
        b.glare.scale.setScalar(Math.max(b.r * 7, d * 0.013))
        b.glare.material.opacity = 1 - T.MathUtils.smoothstep(d, 3400, 7350)
      }
      if (settings.spin && !(surveying && b === selected))
        b.mesh.rotateY(dt * (b.detail ? (b.id === 'moon' ? 0.002 : 0.006) : (b.speed ?? 0.02)))
      b.surveying = !!surveying && b === selected
      if (b.detail) b.detail.update(camera, elapsed)
      else b.mesh.material.uniforms.time.value = elapsed
    }
  }
  if (focusedFragment && settings.spin) focusedFragment.mesh.rotateY(0.095 * dt)
  belt.visible = camera.position.length() < 550
  paths.visible = settings.orbits
  for (const path of paths.children) {
    const b = path.userData.body
    path.visible = b.host ? camera.position.distanceTo(b.host.pos) < 60 : camera.position.length() < 600
    path.material.opacity = b.host ? 0.12 : free ? 0.22 : 0.1
  }
  renderer.render(scene, camera)
  if (ground > 0) surface.render(renderer, dt, keys, ground)
}
export function resize() {
  camera.aspect = innerWidth / innerHeight
  const dpr = Math.min(devicePixelRatio, 1.75)
  points.material.uniforms.dpr.value = dpr
  renderer.setPixelRatio(dpr)
  renderer.setSize(innerWidth, innerHeight, false)
  camera.updateProjectionMatrix()
}
