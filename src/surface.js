import * as T from 'three'
import { random } from './universe.js'
const V = (...xyz) => new T.Vector3(...xyz)
const noise = `
uniform sampler2D field;
float n(vec2 p){return textureLod(field,p/256.,0.).r;}
float fBm(vec2 p){
 float h=0.,k=.52;
 for(int i=0;i<7;i++){
  h+=k*n(p);
  k*=.51;
  p=mat2(1.64,1.22,-1.22,1.64)*p+6.6;
 }
 return h;
}
`
const height = `
float crater(vec2 p){
 vec2 cell=floor(p);
 float h=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
  vec2 id=cell+vec2(float(i),float(j));
  vec2 d=p-id-.5-.52*(vec2(n(id*13.),n(id*19.4))-.5);
  float r=length(d)/(.09+.33*n(id*3.1));
  h+=exp(-pow(abs(r-.99)*6.,2.))*.32-.68*(1.-smoothstep(.48,1.,r));
 }
 return h;
}
float elevation(vec2 p){
 vec2 q=p*.008;
 float m=fBm(q*.24+seed);
 float h=0.,k=1.;
 q+=fBm(q*.57)*.86;
 for(int i=0;i<8;i++){
   float b=1.-abs(n(q)*2.-1.);
   h+=b*b*k;
   q=mat2(1.61,1.24,-1.24,1.61)*q+3.46;
   k*=.514;
 }
 float peaks=clamp(.19+.51*h,0.,1.35);
 if(mode==2.)return 5.+h*6.+crater(p/154.)*14.+crater(p/49.)*3.5+crater(p/17.)*.92;
 if(mode==1.){
   float coast=abs(p.x-173.-sin(p.y*.026)*24.+(h-.83)*27.);
   float valley=1.-smoothstep(41.,92.,coast);
   return min(47.,(m-.415)*144.*peaks+3.*h-6.-valley*49.);
 }
 return min(47.,(m*.75+.13)*peaks*54.+h*4.);
}
`
const uniforms = 'uniform float mode,seed,clock,alpha;uniform vec3 sun,skyHigh,haze,rockColor;'
const landVert =
  uniforms +
  noise +
  height +
  `
attribute vec3 tile;
varying vec3 wp,gradient;varying float ground;
void main(){
 vec2 p=tile.xy+uv*tile.z;
 float span=tile.z;
 for(int i=0;i<3;i++){
   if(span>512.)break;
   float morph=smoothstep(.99,1.66,length(vec3(p-cameraPosition.xz,cameraPosition.y))/span);
   if(morph<.00001)break;
   p=mix(p,floor(p*16./span+.0001)*span/16.,morph);
   span*=2.;
 }
 float strideSize=clamp(length(vec3(p-cameraPosition.xz,cameraPosition.y))*.026,1.4,16.);
 vec2 dx=vec2(strideSize,0.);
 gradient=vec3(elevation(p-dx)-elevation(p+dx),2.*strideSize,elevation(p-dx.yx)-elevation(p+dx.yx))/strideSize;

 ground=elevation(p);
 wp=vec3(p.x,mode==1.?max(.0,ground):ground,p.y);
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`
const landFrag =
  uniforms +
  noise.replace('textureLod(field,p/256.,0.)', 'texture2D(field,p/256.)') +
  `
varying vec3 wp,gradient;varying float ground;
void main(){
 vec3 look=normalize(cameraPosition-wp);
 vec3 normal=normalize(gradient);
 if(normal.y<0.)normal=-normal;
 float distanceToEye=length(cameraPosition-wp);
 vec2 p=wp.xz;
 float detail=fBm(p*.39);
 float phase=wp.y*2.7+detail*3.;
 float strata=.91+.09*sin(phase)*(1.-smoothstep(.6,3.,fwidth(phase)));
 float light=dot(normal,sun);
 float lit=clamp(light,0.,1.);
 vec3 stone=rockColor*(.38+detail*.89)*strata;
 light+=.21*(detail-.5);
 lit=clamp(light,0.,1.);
 if(mode==1.){
   stone=mix(vec3(.32,.33,.16)*(.31+detail),stone,smoothstep(.15,.55,1.-normal.y));
   stone=mix(stone,vec3(.69,.58,.41),1.-smoothstep(0.,2.,ground));
   stone=mix(stone,vec3(.95,.97,1.),smoothstep(20.,34.,ground+normal.y*7.+detail*4.));
 }
 vec3 color=stone*(vec3(.25,.32,.5)+(lit*1.14)*vec3(1.,.86,.75))*(.61+normal.y*.51);
 if(mode==1.&&ground<.018){
    vec2 waveUV=p*vec2(.45,1.5);
    float t=clock*.28;
    float wave=fBm(waveUV+t)+.5*fBm(waveUV*.55-t);
    vec3 wn=normalize(vec3(.095*(wave-.76),1.,(wave-.75)*.26));
    float fres=pow(1.-clamp(dot(look,wn),0.,1.),3.);
    vec3 water=mix(vec3(.064,.36,.4),vec3(.022,.14,.245),smoothstep(.0,6.,-ground));
    float spec=pow(max(0.,dot(reflect(-sun,wn),look)),156.);
    color=mix(water,haze*.7,fres)+vec3(1.,.82,.52)*spec*1.6;
    color+=.42*smoothstep(-.4,.0,ground)*wave;
 }
 if(mode==2.)color=stone*(.15+1.31*lit);
 float fog=mode==2.?smoothstep(450.,1150.,distanceToEye):1.-exp(-distanceToEye*min(.00365,1.24/cameraPosition.y));
 vec3 air=haze+vec3(.39,.21,.076)*pow(max(0.,dot(-look,sun)),8.);
 if(mode==2.)air=vec3(.004,.006,.014);
 color=mix(color,air,fog);
 gl_FragColor=vec4(color,alpha);
}`
const skyFrag =
  uniforms +
  noise +
  `
varying vec3 dir;
void main(){
 vec3 v=normalize(dir);
 float q=max(0.,v.y);
 float d=max(0.,dot(v,sun));
 float cloud=0.;
 if(q>0.){
   vec2 uv=v.xz/(q+.045)*1.6+clock*.016+cameraPosition.xz*.0005;
   cloud=smoothstep(.43,.78,fBm(uv*vec2(1.,1.7)))*smoothstep(0.,.26,q)*.82;
 }
 vec3 color=mix(haze,skyHigh,1.-exp(-4.3*q));
 color+=vec3(.39,.21,.076)*pow(d,8.)+vec3(.57,.33,.17)*pow(d,165.);
 color=mix(color,vec3(1.,.974,.95),cloud);
 if(mode==2.){
   float stars=pow(n(floor(v.xy*220.)+.5),77.)*exp(-length(fract(v.xy*220.)-.5)*5.);
   color=vec3(.004,.006,.014)+stars;
 }
 color+=smoothstep(.99981,.99985,d)*1.45;
 gl_FragColor=vec4(color,alpha);
}`
export function landscape() {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(63, 1, 0.25, 4000)
  const rand = random(6252)
  const data = Uint8Array.from({ length: 65536 }, () => rand() * 255)
  const field = new T.DataTexture(data, 256, 256, T.RedFormat)
  field.magFilter = T.LinearFilter
  field.minFilter = T.LinearMipMapLinearFilter
  field.generateMipmaps = true
  field.wrapS = field.wrapT = T.RepeatWrapping
  field.needsUpdate = true
  const uniforms = Object.fromEntries(
    Object.entries({
      alpha: 0,
      field,
      seed: 0,
      mode: 0,
      clock: 0,
      sun: V(0.315, 0.245, -1).normalize(),
      skyHigh: V(),
      haze: V(),
      rockColor: V(),
    }).map(([k, value]) => [k, { value }]),
  )
  const tiles = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1, 32, 32))
  const positions = new T.InstancedBufferAttribute(new Float32Array(1500 * 3), 3)
  positions.setUsage(T.DynamicDrawUsage)
  tiles.setAttribute('tile', positions)
  function tileGrid() {
    let count = 0
    const { x, y, z } = camera.position
    function add(a, b, size) {
      const d = Math.hypot(a + size * 0.5 - x, b + size * 0.5 - z, y)
      if (d > 1850 + size * 0.71) return
      if (size > 16 && d < size * 1.65) {
        const half = size / 2
        add(a, b, half)
        add(a + half, b, half)
        add(a, b + half, half)
        add(a + half, b + half, half)
      } else positions.setXYZ(count++, a, b, size)
    }
    const a = 1024 * Math.floor(x / 1024),
      b = 1024 * Math.floor(z / 1024)
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) add(a + 1024 * i, b + 1024 * j, 1024)
    tiles.instanceCount = count
    positions.needsUpdate = true
  }
  const ground = new T.Mesh(
    tiles,
    new T.ShaderMaterial({
      vertexShader: landVert,
      fragmentShader: landFrag,
      uniforms,
      side: T.DoubleSide,
      transparent: true,
      forceSinglePass: true,
    }),
  )
  ground.frustumCulled = false
  const sky = new T.Mesh(
    new T.SphereGeometry(2200, 40, 28),
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: T.BackSide,
      vertexShader:
        'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: skyFrag,
    }),
  )
  sky.renderOrder = -2
  scene.add(ground, sky)
  camera.rotation.order = 'YXZ'
  let level = 67,
    target = 67,
    angle = -0.124,
    heading = 0
  function enter(b) {
    const earth = b.texture === 'earth_daymap'
    const desert = b.texture === 'mars' || b.id === 'venus' || b.id === 'titan'
    const mode = earth ? 1 : desert ? 0 : 2
    uniforms.mode.value = mode
    uniforms.seed.value = b.seed || 0
    uniforms.haze.value.fromArray(earth ? [0.81, 0.881, 0.96] : [0.97, 0.735, 0.54])
    uniforms.skyHigh.value.fromArray(earth ? [0.052, 0.23, 0.49] : [0.486, 0.29, 0.26])
    uniforms.rockColor.value.fromArray(
      earth
        ? [0.47, 0.425, 0.36]
        : desert
          ? [0.94, 0.48, 0.29]
          : b.texture === 'enceladus'
            ? [0.77, 0.84, 0.93]
            : [0.62, 0.625, 0.66],
    )
    camera.position.set(earth ? 170 : 0, 65, earth ? 414 : 0)
    target = level = earth ? 56 : mode === 2 ? 31 : 56
    angle = earth ? -0.245 : -0.16
    heading = 0
  }
  const zoom = (f) => (target = T.MathUtils.clamp(target * f, uniforms.mode.value === 2 ? 22 : 49, 21300))
  function updateHeight(dt, keys) {
    zoom(Math.exp((Number(keys.has('KeyE')) - Number(keys.has('KeyQ'))) * dt * 1.6))
    level *= Math.exp(Math.log(target / level) * (1 - Math.exp(-7 * dt)))
  }
  const look = (dx, dy) => {
    heading -= dx * 0.004
    angle = T.MathUtils.clamp(angle - dy * 0.004, -1.47, 1.44)
  }
  function render(renderer, dt, keys, progress) {
    const axis = (a, b) => Number(keys.has('Key' + a)) - Number(keys.has('Key' + b))
    const delta = V(axis('D', 'A'), 0, axis('S', 'W')).applyAxisAngle(V(0, 1, 0), heading)
    const speed = (keys.has('Shift') ? 128 : 38) * Math.max(1, level / 95)
    camera.position.addScaledVector(delta, dt * speed)

    camera.position.y += (level + 460 * (1 - progress) ** 3 - camera.position.y) * (1 - Math.exp(-dt * 8))
    camera.rotation.set(
      angle - (1 - progress) * 0.72 - T.MathUtils.smoothstep(level, 120, 1100) * 0.74,
      heading,
      0,
    )
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    sky.position.copy(camera.position)
    uniforms.clock.value += dt
    uniforms.alpha.value = T.MathUtils.smoothstep(progress, 0.08, 0.72)
    tileGrid()
    renderer.autoClear = false
    if (progress >= 0.999) renderer.clear()
    renderer.clearDepth()
    renderer.render(scene, camera)
    renderer.autoClear = true
    return level
  }
  return {
    enter,
    updateHeight,
    render,
    zoom,
    look,
    get height() {
      return level
    },
  }
}

export function iceField(saturn, texture) {
  const rand = random(3382),
    mesh = saturn.mesh
  const up = mesh.material.uniforms.axis.value
  const x = V(-1, 0, 0).projectOnPlane(up).normalize()
  const rotation = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(x, up, V().crossVectors(x, up)),
  )
  const group = new T.Group()
  group.quaternion.copy(rotation)
  saturn.group.add(group)
  const radius = saturn.r
  const plane = saturn.group.children.find((c) => c.geometry.type === 'RingGeometry')
  const dummy = new T.Object3D()
  const mat = new T.MeshStandardMaterial({
    map: texture('moon'),
    color: 0xe9f3ff,
    roughness: 0.6,
    flatShading: true,
  })
  const geomIce = new T.IcosahedronGeometry(1, 1)
  const p = geomIce.attributes.position
  for (let i = 0; i < p.count; i++) {
    const v = V().fromBufferAttribute(p, i)
    v.multiplyScalar(1 + 0.22 * Math.sin(v.x * 12 + v.z * 3 + v.y * 8))
    p.setXYZ(i, v.x, v.y, v.z)
  }
  const chunks = new T.InstancedMesh(geomIce, mat, 24500)
  const dust = []
  for (let i = 0; i < chunks.count; i++) {
    let r = 1.27 + rand() * 0.935
    if (r > 1.91 && r < 1.959) r -= 0.06
    let angle = rand() * Math.PI * 2
    if (i < 12600) {
      r = 1.59 + rand() * 0.38
      angle = (rand() - 0.5) * 1.2
    }
    const size = (0.00046 + rand() ** 4 * 0.0051) * radius
    const x = Math.cos(angle) * radius * r,
      z = Math.sin(angle) * radius * r
    dummy.position.set(x, (rand() - 0.5) * 0.045 * radius, z)
    dummy.rotation.set(rand() * 6, rand() * 6, rand() * 6)
    dummy.scale.set(size * (0.6 + rand()), size * (0.6 + rand()), size)
    dummy.updateMatrix()
    chunks.setMatrixAt(i, dummy.matrix)
    dust.push(x, (rand() - 0.5) * 0.033 * radius, z)
  }
  group.add(chunks)
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', new T.Float32BufferAttribute(dust, 3))
  group.add(
    new T.Points(
      geom,
      new T.PointsMaterial({ color: 0xbaceec, size: 0.002, transparent: true, opacity: 0.66 }),
    ),
  )
  group.visible = false
  const inverse = rotation.clone().invert()
  return {
    update(camera, time) {
      const p = camera.position.clone().sub(saturn.pos).applyQuaternion(inverse).divideScalar(radius)
      const distance = Math.hypot(p.x, p.z)
      const k =
        1 - T.MathUtils.smoothstep(Math.max(Math.abs(p.y), 1.2 - distance, distance - 2.28), 0.026, 0.19)
      group.visible = k > 0.005
      plane.material.uniforms.opacity.value = 1 - k * 0.956
      if (group.visible) group.rotation.y = 0.035 * Math.sin(time * 0.32)
    },
    point(theta, r, y) {
      return V(Math.cos(theta) * r, y, Math.sin(theta) * r)
        .multiplyScalar(radius)
        .applyQuaternion(rotation)
        .add(saturn.pos)
    },
    up: V(0, 1, 0).applyQuaternion(rotation),
  }
}
