import * as T from 'three'
import { random, wonders, byId } from './universe.js'
const V = (...a) => new T.Vector3(...a)
const shader = (v, f, u = {}, opts = {}) =>
  new T.ShaderMaterial({
    vertexShader: v,
    fragmentShader: f,
    uniforms: Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }])),
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    ...opts,
  })
const noise = `
float hash(vec2 p) {
  vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float clouds(vec2 p){
 float a=.5,c=0.;
 for(int i=0;i<6;i++){
   c+=noise(p)*a;
   p=mat2(1.69,1.27,-1.27,1.69)*p+3.45;
   a*=.52;
 }
 return c;
}`
const vert = `varying vec2 v; varying vec3 world;void main(){v=uv*2.-1.;world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
const lens =
  `varying vec2 v;varying vec3 world;
uniform float time,slope;uniform vec3 center;uniform sampler2D sky;
uniform mat3 toSky;
` +
  noise +
  `
float gauss(float x,float s){return exp(-x*x/(s*s));}
vec3 fire(float t){
 return vec3(1.-exp(-t*1.95),1.-exp(-t*.68),1.-exp(-t*.23))+.23*smoothstep(2.,4.,t);
}
float lanes(float r,float angle){
 float t=time*.20/(.3+r);
 float a=angle-t;
 vec2 p=vec2(r*18.+.32*sin(a*7.+r*9.),cos(a)*1.8+sin(a));
 float fine=1.-smoothstep(.15,.83,fwidth(r)*31.);
 return .4+.86*clouds(p)+.166+fine*(.33*(noise(p*vec2(8.,3.))-.5)+.085*sin(103.*r+2.*sin(3.*a)));
}
void main(){
 vec2 p=v*5.2;
 float r=length(p);
 vec2 d=p/max(r,.0001);
 float e=clamp(slope,.028,1.);
 float side=sqrt(max(0.,1.-e*e));
 vec3 dir=normalize(world-cameraPosition),view=normalize(center-cameraPosition);
 vec3 tangent=normalize(dir-view*dot(dir,view)+vec3(1e-8));
 float a=atan(length(world-center),length(center-cameraPosition))-.46/max(r-.79,.02);
 vec3 ray=toSky*(cos(a)*view+sin(a)*tangent);
 vec2 uv=vec2(.5+atan(ray.z,-ray.x)/6.283185,.5+asin(clamp(ray.y,-1.,1.))/3.14159);
 vec3 bg=texture2D(sky,uv).rgb*vec3(.86,1.2,1.7);
 vec2 starUV=uv*850.;
 float dust=clouds(p*1.4);
 bg+=vec3(.6,.81,1.)*(1.-smoothstep(.11,.56,length(fwidth(starUV))))*pow(hash(floor(starUV)),41.)*exp(-55.*dot(fract(starUV)-.5,fract(starUV)-.5));
 bg+=vec3(.055,.058,.123)*dust*dust;
 float doppler=1.-.49*d.x*side;
 float angle=atan(d.y,d.x);
 float arc=1.025+(p.y>0.?.32:.09)*side;
 float spread=(p.y>0.?.19:.05)*side+.012;
 float ar=(r-arc)/spread;
 float rim=gauss(ar,.85)*lanes(r*2.9,angle)*1.15+.18*gauss(ar,2.);
 float arcWeight=smoothstep(.03,.44,abs(d.y))*side;
 float width=max(.008,.71*fwidth(r));float photons=gauss(r-1.,width)*.0212/width+gauss(r-1.,.033)*.55+.24*gauss(r-1.,.17);
 float light=arcWeight*rim*doppler+photons;
 float inside=smoothstep(.982,1.008,r);
 vec3 col=bg*inside+fire(light)*vec3(1.,.94,.94);
 col+=vec3(.41,.165,.045)*exp(-abs(r-1.26)*3.)*(.25+dust)*inside*doppler;
 float h=e+.017;
 float rad=length(vec2(p.x,p.y/h));
 float turn=atan(p.y/h,p.x);
 float start=smoothstep(1.18,1.54,rad);
 float stop=1.-smoothstep(2.35,4.35,rad);
 float strength=start*stop*(.44+2.35*exp(-1.6*max(0.,rad-1.5)))*lanes(rad,turn);
 strength*=mix(1.,smoothstep(.88,1.14,abs(p.x)),smoothstep(-.02,.08,p.y)*side);
 strength*=mix(1.,1.-smoothstep(0.,1.3,p.y),side);
 float haze=exp(-abs(p.y)*3.3)*exp(-.39*abs(p.x))*smoothstep(.91,1.67,r);
 float bloom=gauss(p.y,.056)*exp(-p.x*p.x*.14)*smoothstep(.94,1.16,r);
 float disk=strength*pow(max(.15,1.-.65*side*p.x/max(rad,.5)),1.6);
 col=mix(col,fire(disk*1.28),min(1.,strength*3.1));
 col+=vec3(1.,.43,.17)*(haze*(.45+dust)+bloom*.69)*doppler;
 col+=vec3(.052,.026,.021)*gauss(r-1.,.25);
 gl_FragColor=vec4(col,1.-smoothstep(2.15,4.88,r));
}`
const fogFrag =
  `varying vec2 v; uniform float seed,mode,time;uniform vec3 tint;` +
  noise +
  `
void main(){
 vec2 p=v;float r=length(p);
 if(r>1.)discard;
 float n=clouds(p*3.+seed);
 float b=clouds(p*5.+vec2(n*2.,n*1.7)-seed);
 float strength=pow(max(0.,b*1.45-.37),2.)*(1.-smoothstep(.29,1.,r));
 vec3 c=mix(tint,vec3(.93,.42,.71),smoothstep(.43,.75,n));
 if(mode>0.){
   float edge=abs(r-.64+(n-.5)*.49+(b-.5)*.18);
   strength=(.26*exp(-edge*9.)+exp(-edge*94.))*(.2+b)*(.36+.67*n);
   c=mix(tint,vec3(1.,.32,.08),smoothstep(.38,.57,b));
 }
 gl_FragColor=vec4(c*strength,1.);
}`
const particleVert = `
attribute float size;attribute vec3 hue;uniform float dpr,scale,fade;varying vec3 rgb;
void main(){
 vec4 mv=modelViewMatrix*vec4(position,1.);
 float diameter=size*scale/max(-mv.z,.01);
 gl_PointSize=clamp(diameter,3.8,130.)*dpr;
 rgb=hue*fade*smoothstep(.02,.71,diameter)*min(1.,pow(diameter/3.8,1.72));
 gl_Position=projectionMatrix*mv;
}`
const particleFrag = `varying vec3 rgb;void main(){
 vec2 p=gl_PointCoord-.5;float q=dot(p,p);
 gl_FragColor=vec4(rgb*(exp(-q*49.)+.128*exp(-q*14.)),1.);
}`
function particles(count, sample) {
  const vs = [],
    hs = [],
    ss = []
  for (let i = 0; i < count; i++) {
    const [x, y, z, s, r, g, b] = sample(i)
    vs.push(x, y, z)
    ss.push(s)
    hs.push(r, g, b)
  }
  const geom = new T.BufferGeometry()
  for (const [key, data, stride] of [
    ['position', vs, 3],
    ['size', ss, 1],
    ['hue', hs, 3],
  ])
    geom.setAttribute(key, new T.Float32BufferAttribute(data, stride))
  return new T.Points(
    geom,
    shader(particleVert, particleFrag, { dpr: Math.min(devicePixelRatio, 1.6), scale: 1, fade: 1 }),
  )
}
const tau = 2 * Math.PI
function galaxy(seed) {
  const rand = random(seed),
    j = () => rand() + rand() + rand() - 1.5
  return particles(76000, (i) => {
    if (i < 14600) {
      const t = rand() ** 1.36
      return [j() * t * 0.4, j() * t * 0.21, j() * t * 0.4, 2 + rand() * 6, 0.22, 0.155, 0.091]
    }
    const r = 0.075 + rand() ** 0.88 * 1.5
    const a = (i % 4) * Math.PI * 0.5 + Math.log(0.15 + r) * 3.9 + j() * (0.21 + rand() ** 4 * 1.72)
    const knot = i % 31 === 0
    const hot = rand() < 0.16
    const k = 0.12 + rand() ** 5 * 0.75
    return [
      Math.sin(a) * r,
      j() * (0.025 + rand() ** 6 * 0.14),
      Math.cos(a) * r,
      knot ? 20 + rand() * 24 : 1 + rand() * 7,
      ...(knot ? [0.077, 0.018, 0.042] : hot ? [k, k * 0.71, k * 0.54] : [k * 0.44, k * 0.66, k]),
    ]
  })
}
function makeBeam(color) {
  const g = new T.PlaneGeometry(1, 1)
  const m = shader(
    vert,
    `varying vec2 v;uniform vec3 tint;void main(){
 float f=abs(v.y);
 float power=pow(max(0.,1.-f),1.36)*exp(-abs(v.x)/(.018+f*.23));
 gl_FragColor=vec4(tint*power*1.89,1.);
 }`,
    { tint: color },
    { side: T.DoubleSide },
  )
  return new T.Mesh(g, m)
}
export function phenomena(scene, targets, sky, glowTex, texture) {
  const rand = random(847),
    j = () => rand() + rand() + rand() - 1.5
  const home = galaxy(987)
  home.position.set(3120, 0, -2270)
  home.scale.setScalar(13200)
  home.rotation.y = 0.8
  scene.add(home)
  const effects = []
  const axis = V(-0.182, 0.978, 0.118).normalize()
  function glow(color, size) {
    const light = new T.Sprite(
      new T.SpriteMaterial({
        map: glowTex,
        color,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    light.scale.setScalar(size)
    return light
  }
  function star(radius, color) {
    const g = new T.Mesh(
      new T.SphereGeometry(radius, 48, 32),
      shader(
        vert,
        `varying vec2 v;uniform vec3 tint;uniform sampler2D sun;
  void main(){float t=texture2D(sun,v*.5+.5).g;gl_FragColor=vec4(tint*(.68+t*.61),1.);}`,
        { sun: texture('sun'), tint: color },
        { transparent: false, depthWrite: true, blending: T.NormalBlending },
      ),
    )
    g.add(glow(new T.Color(...color), radius * 11))
    return g
  }
  for (const b of wonders) {
    if (b.fx === 'rogue') continue
    const group = (b.group = new T.Group())
    b.viewAngle = 0
    group.position.copy(b.pos)
    group.scale.setScalar(b.r)
    scene.add(group)
    const proxy = new T.Mesh(
      new T.SphereGeometry(1, 24, 16),
      new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
    )
    proxy.userData.object = b
    group.add(proxy)
    targets.push(proxy)
    const updates = []
    if (b.fx === 'hole') {
      const disk = new T.Mesh(
        new T.PlaneGeometry(10.4, 10.4),
        shader(
          vert,
          lens,
          {
            time: 0,
            slope: 0.12,
            center: b.pos,
            sky: sky.material.uniforms.stars.value,
            toSky: new T.Matrix3()
              .setFromMatrix4(new T.Matrix4().makeRotationFromEuler(sky.rotation))
              .transpose(),
          },
          { blending: T.NormalBlending },
        ),
      )
      group.add(disk)
      disk.renderOrder = 5
      updates.push((time, camera) => {
        const dir = camera.position.clone().sub(b.pos).normalize()
        const right = V()
            .crossVectors(Math.abs(dir.dot(axis)) > 0.999999 ? V(0, 0, 1) : axis, dir)
            .normalize(),
          up = V().crossVectors(dir, right)
        disk.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right, up, dir))
        disk.material.uniforms.slope.value = Math.abs(axis.dot(dir))
        disk.material.uniforms.time.value = time
      })
    }
    if (b.fx === 'galaxy') {
      const disc = galaxy(44)
      disc.rotation.set(0.63, 0, 0.37, 'ZXY')
      group.add(disc, glow(0xffcb9a, 0.93))
    }
    if (b.fx === 'cluster') {
      group.add(
        particles(18000, (i) => {
          const r = rand() ** 1.85 * 1.4
          return [j() * r, j() * r, j() * r, rand() * 8 + 2, ...(i % 4 ? [0.49, 0.62, 1] : [1, 0.74, 0.38])]
        }),
        glow(0xffe6c6, 1.25),
      )
    }
    if (b.fx === 'pulsar') {
      const core = star(0.285, [1.09, 1.54, 2.1])
      group.add(core, glow(0x298dff, 3.8))
      const beam = makeBeam([0.32, 0.78, 1.48])
      beam.scale.set(1.45, 3.85, 1)
      group.add(beam)
      for (let i = 0; i < 6; i++) {
        const loop = new T.Mesh(
          new T.TorusGeometry(0.44 + i * 0.037, 0.0025, 5, 120),
          new T.MeshBasicMaterial({ color: 0x669eff, transparent: true, opacity: 0.38 - i * 0.044 }),
        )
        loop.rotation.x = 1.32
        core.add(loop)
      }
      updates.push((t, c) => {
        const a = t * 1.8
        core.rotation.set(0.3, a, 0.51, 'ZXY')
        beam.quaternion.copy(c.quaternion)
        beam.rotateZ(0.42 + 0.66 * Math.cos(a))
        beam.scale.y = 3.1 + 0.75 * Math.cos(2 * a)
        beam.material.uniforms.tint.value = [0.21, 0.56 + Math.sin(a) ** 6 * 0.4, 1.38]
      })
    }
    if (b.fx === 'binary') {
      const a = star(0.48, [0.66, 0.91, 1.5]),
        c = star(0.32, [1.65, 0.71, 0.24])
      a.userData.object = b
      c.userData.object = b
      targets.push(a, c)
      group.add(a, c)
      updates.push((t) => {
        const f = t * 0.39
        a.position.set(0.56 * Math.cos(f), 0.26 * Math.sin(f), 0.5 * Math.sin(f))
        c.position.copy(a.position).multiplyScalar(-1.61)
      })
    }
    if (b.fx === 'comet') {
      const g = new T.IcosahedronGeometry(0.115, 6),
        p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const v = V().fromBufferAttribute(p, i)
        v.multiplyScalar(1 + Math.sin(v.x * 41 + v.z * 25) * 0.21 + j() * 0.006)
        p.setXYZ(i, v.x * 1.5, v.y, v.z)
      }
      g.computeVertexNormals()
      const nucleus = new T.Mesh(g, new T.MeshStandardMaterial({ map: texture('mercury'), color: 0xb5c6e8 }))
      const head = glow(0x5eefff, 1.86)
      head.position.set(-1.02, -0.48, 0)
      nucleus.position.copy(head.position)
      nucleus.userData.object = b
      targets.push(nucleus)
      group.add(
        nucleus,
        head,
        particles(24000, (i) => {
          const t = rand() ** 1.8,
            ion = i % 2 === 0,
            w = ion ? 0.022 : 0.07
          const k = 0.155 * (1.18 - t)
          return [
            -1.02 + 2.72 * t,
            -0.48 + t * (ion ? 1.13 : 1.04 - 0.67 * t) + j() * (0.05 + w * t * 4),
            j() * (0.06 + w * t * 4),
            rand() * 6 + 2,
            ...(ion ? [k * 0.24, k * 0.62, k] : [k, k * 0.83, k * 0.47]),
          ]
        }),
      )
      updates.push((t) => {
        nucleus.rotation.y = t * 0.23
        head.material.opacity = 0.87 + 0.11 * Math.cos(t * 2)
      })
    }
    if (['nova', 'remnant', 'nebula'].includes(b.fx)) {
      const shell = b.fx !== 'nebula',
        nova = b.fx === 'nova'
      const cloud = new T.Group()
      group.add(cloud)
      for (let i = 0; i < 8; i++) {
        const plane = new T.Mesh(
          new T.PlaneGeometry(3.3, 3.3),
          shader(
            vert,
            fogFrag,
            {
              seed: rand() * 90,
              mode: shell ? 1 : 0,
              tint: i % 2 ? [0.07, 0.72, 1.13] : [0.21, 0.29, 1.08],
              time: 0,
            },
            { side: T.DoubleSide },
          ),
        )
        plane.position.set(j() * (shell ? 0.1 : 0.98), j() * (shell ? 0.1 : 0.66), j() * 0.87)
        plane.rotation.set(j() * 1.3, j() * 1.6, rand() * 6)
        cloud.add(plane)
      }
      cloud.add(
        particles(shell ? 7600 : 2200, (i) => {
          const u = rand() * tau,
            v = Math.acos(2 * rand() - 1)
          const r = shell ? 0.87 + j() * 0.26 : 1.45 * rand()
          const a = shell ? 0.36 : 1
          return [
            Math.sin(v) * Math.cos(u) * r,
            Math.cos(v) * r,
            Math.sin(v) * Math.sin(u) * r,
            2 + rand() ** 5 * 12,
            a * 0.63,
            a * 0.74,
            a,
          ]
        }),
      )
      const core = glow(nova ? 0xffc182 : 0x79bfff, shell ? 0.49 : 1.7)
      group.add(core)
      if (nova) {
        const cross = makeBeam([1.54, 0.63, 0.24])
        cross.scale.set(0.49, 3.66, 1)
        cross.rotation.z = 1.58
        group.add(cross)
        updates.push((t) => {
          const f = ((t + 4) % 16) / 16
          const flare = Math.exp(-f * 6)
          cloud.scale.setScalar(0.06 + Math.pow(f, 0.54) * 1.19)
          core.scale.setScalar(0.48 + flare * 6)
          cross.scale.y = 0.74 + flare * 6.2
          cross.scale.x = 0.05 + 0.85 * flare
          cloud.visible = f < 0.997
        })
      }
    }
    effects.push({ group, b, updates })
  }
  return (time, camera, selected) => {
    const distance = camera.position.distanceTo(home.position)
    home.visible =
      distance > 5600 && (selected.fx !== 'galaxy' || camera.position.distanceTo(selected.pos) > 27500)
    home.material.uniforms.scale.value = (13200 * innerHeight) / 165
    home.material.uniforms.fade.value =
      T.MathUtils.smoothstep(distance, 5600, 19900) *
      0.76 *
      (selected.fx === 'galaxy'
        ? T.MathUtils.smoothstep(camera.position.distanceTo(selected.pos), 27500, 44000)
        : 1)
    for (const { b, group, updates } of effects) {
      const d = b.pos.distanceTo(camera.position)
      group.visible = d < Math.min(8000, b.r * 41) || (b === selected && d < b.r * 90)
      if (!group.visible) continue
      for (const f of updates) f(time, camera)
      group.traverse((o) => {
        if (o.isPoints)
          o.material.uniforms.scale.value =
            (b.r * innerHeight) /
            (b.fx === 'galaxy' ? 202 : b.fx === 'cluster' ? 407 : b.fx === 'comet' ? 112 : 690)
      })
    }
  }
}
