// Tileable, deterministic material maps. RG = tangent-space normal XY,
// B = roughness, A = local ambient occlusion. Reconstruct normal Z in GLSL.
export const MATERIAL_SIZE = 128;
function lattice(x: number, y: number, period: number) {
  const ix = ((x % period) + period) % period;
  const iy = ((y % period) + period) % period;
  let h = Math.imul(ix + 71, 374761393) ^ Math.imul(iy + 193, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function noise(x: number, y: number, period: number) {
  const i = Math.floor(x),
    j = Math.floor(y);
  const a = x - i,
    b = y - j;
  const u = a * a * (3 - 2 * a),
    v = b * b * (3 - 2 * b);
  const top = lattice(i, j, period) * (1 - u) + lattice(i + 1, j, period) * u;
  const bottom =
    lattice(i, j + 1, period) * (1 - u) + lattice(i + 1, j + 1, period) * u;
  return top * (1 - v) + bottom * v;
}
const byte = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255);
export function createMaterialMaps(size = MATERIAL_SIZE): Uint8Array {
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let value = 0,
        weight = 0.55;
      for (let octave = 0; octave < 4; octave++) {
        const period = 4 << octave;
        value +=
          weight * noise((x / size) * period, (y / size) * period, period);
        weight *= 0.48;
      }
      heights[y * size + x] = value;
    }
  const at = (x: number, y: number) =>
    heights[((y + size) % size) * size + ((x + size) % size)];
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const offset = (y * size + x) * 4;
      const height = at(x, y);
      const dx = (at(x - 1, y) - at(x + 1, y)) * 2;
      const dy = (at(x, y - 1) - at(x, y + 1)) * 2;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const localMean =
        (at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1)) / 4;
      data[offset] = byte(0.5 + dx * inv * 0.5);
      data[offset + 1] = byte(0.5 + dy * inv * 0.5);
      data[offset + 2] = byte(0.28 + height * 0.45);
      data[offset + 3] = byte(0.94 - Math.max(0, localMean - height) * 3.2);
    }
  return data;
}

// A single pass analytic scene: two ceramic/stone ellipsoids on a softly
// reflective plane. All lighting is procedural and uses no remote assets.
export const vertexSource = `
attribute vec2 aPosition;
void main(){ gl_Position = vec4(aPosition, 0.0, 1.0); }
`;
export const fragmentSource = `
precision highp float;
uniform vec2 uResolution;
uniform float uTime;
uniform float uDark;
uniform float uParticles;
uniform float uMinimal;
uniform sampler2D uMaterial;
const vec3 LIGHT = vec3(-0.48, 0.78, 0.4);
const float FAR = 40.0;

float hash(vec2 p){
  return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453);
}
vec3 sky(vec3 direction, float roughness){
  // Procedural HDR environment: emissive sun and warm/cool sky lobes.
  float up=clamp(direction.y*0.5+0.5,0.0,1.0);
  vec3 lower=mix(vec3(.83,.66,.51),vec3(.095,.13,.12),uDark);
  vec3 upper=mix(vec3(.63,.79,.85),vec3(.13,.24,.32),uDark);
  vec3 ambient=mix(lower,upper,up);
  float sun=pow(max(dot(direction,normalize(LIGHT)),0.0),mix(170.0,5.0,roughness));
  float fill=pow(max(dot(direction,normalize(vec3(.85,.35,-.38))),0.0),5.0);
  return ambient+sun*mix(vec3(5.4,3.4,1.8),vec3(2.5,1.15,.55),uDark)+fill*mix(vec3(.26,.55,.45),vec3(.28,.52,.7),uDark);
}
float ellipsoid(vec3 ro,vec3 rd,vec3 center,vec3 radius){
  vec3 o=(ro-center)/radius, d=rd/radius;
  float a=dot(d,d), b=dot(o,d), c=dot(o,o)-1.0, h=b*b-a*c;
  if(h<0.0)return FAR;
  float t=(-b-sqrt(h))/a;
  return t>.002?t:FAR;
}
vec3 normalAt(vec3 p,vec3 center,vec3 radius){
  return normalize((p-center)/(radius*radius));
}
vec3 mappedNormal(vec3 n,vec4 material){
  vec3 tangent=normalize(cross(abs(n.y)>.96?vec3(1.,0.,0.):vec3(0.,1.,0.),n));
  vec3 bitangent=cross(n,tangent);
  vec2 xy=(material.rg*2.0-1.0)*.30;
  return normalize(n*sqrt(max(.01,1.0-dot(xy,xy)))+tangent*xy.x+bitangent*xy.y);
}
float softOcclusion(vec3 p,vec3 l,vec3 center,vec3 radius){
  vec3 o=(p-center)/radius, d=l/radius;
  float along=max(0.0,-dot(o,d)/dot(d,d));
  float closest=length(o+d*along);
  return mix(.26,1.0,smoothstep(.65,1.44+along*.06,closest));
}
vec3 stone(vec3 p,vec3 ray,vec3 center,vec3 radius,float variation){
  vec3 ng=normalAt(p,center,radius);
  vec4 material=texture2D(uMaterial,p.xz*.72+vec2(p.y*.28,variation*.3));
  vec3 n=mappedNormal(ng,material);
  vec3 l=normalize(LIGHT);
  float rough=clamp(material.b+variation*.1,.25,.8);
  vec3 base=mix(vec3(.89,.72,.57),vec3(.35,.40,.34),variation);
  base=mix(base,mix(vec3(.42,.20,.12),vec3(.09,.28,.29),variation),uDark);
  float diffuse=max(0.0,dot(n,l));
  float fresnel=pow(1.0-max(0.0,dot(-ray,n)),4.0);
  // Wrapped diffuse and backlit transmission approximate thin-edge SSS.
  float transmission=pow(clamp((dot(-n,l)+.65)/1.65,0.,1.),2.0)*(0.35+fresnel*.65);
  vec3 indirect=base*(.48+sky(n,.85)*.27)*material.a;
  vec3 glossy=sky(reflect(ray,n),rough)*mix(.06,.30,fresnel);
  vec3 scatter=transmission*mix(vec3(.36,.14,.045),vec3(.20,.075,.025),uDark);
  return indirect+base*diffuse*.52+glossy+scatter;
}
float segmentDistance(vec2 p,vec2 a,vec2 b){
  vec2 ab=b-a;
  return length(p-a-ab*clamp(dot(p-a,ab)/max(dot(ab,ab),.0000001),0.0,1.0));
}
void main(){
  vec2 uv=gl_FragCoord.xy/uResolution;
  float aspect=uResolution.x/uResolution.y;
  vec2 screen=(uv-.5)*vec2(aspect,1.0);
  vec3 ro=vec3(0.,2.25,5.1);
  vec3 forward=normalize(vec3(0.,.2,0.)-ro);
  vec3 right=vec3(1.,0.,0.);
  vec3 up=normalize(cross(right,forward));
  vec3 ray=normalize(forward+right*screen.x*.94+up*screen.y*.94);
  float xOffset=aspect*(1.12+uMinimal*.85);
  vec3 c1=vec3(xOffset,.52,-.32), r1=vec3(1.17,.52,.82);
  vec3 c2=vec3(xOffset-1.16,.23,.57), r2=vec3(.57,.23,.46);
  float t1=ellipsoid(ro,ray,c1,r1),t2=ellipsoid(ro,ray,c2,r2);
  float planeT=ray.y<-.0001?-ro.y/ray.y:FAR;
  float depth=min(min(t1,t2),planeT);
  vec3 color=sky(ray,.9);
  if(depth<FAR){
    vec3 floorColor=sky(ray,.9);
    if(planeT<FAR){
      vec3 p=ro+ray*planeT;
      vec4 maps=texture2D(uMaterial,p.xz*.82);
      vec3 n=mappedNormal(vec3(0.,1.,0.),maps);
      float rough=maps.b;
      vec3 l=normalize(LIGHT);
      float shadow=softOcclusion(p+.008*n,l,c1,r1)*softOcclusion(p+.008*n,l,c2,r2);
      float ao=mix(.75,1.,smoothstep(0.,.65,length((p-c1).xz)))*
        mix(.82,1.,smoothstep(0.,.45,length((p-c2).xz)))*maps.a;
      vec3 base=mix(vec3(.93,.80,.66),vec3(.095,.15,.15),uDark);
      vec3 reflectedRay=reflect(ray,vec3(0.,1.,0.));
      vec3 reflection=sky(reflect(ray,n),rough);
      // Exact planar reflection rays; roughness reduces reflected contrast.
      float a=ellipsoid(p+vec3(0.,.004,0.),reflectedRay,c1,r1);
      float b=ellipsoid(p+vec3(0.,.004,0.),reflectedRay,c2,r2);
      if(min(a,b)<FAR){
        vec3 hit=p+reflectedRay*min(a,b);
        vec3 mirror=a<b?stone(hit,reflectedRay,c1,r1,.15):stone(hit,reflectedRay,c2,r2,.85);
        reflection=mix(reflection,mirror,(1.0-rough)*.85);
      }
      float fresnel=.12+.43*pow(1.0-max(dot(-ray,n),0.),3.0);
      floorColor=base*(.55+shadow*.43)*ao+reflection*fresnel*.3;
      // Make the floor meet the environment without a hard far-plane seam.
      floorColor=mix(floorColor,sky(ray,.9),smoothstep(7.,24.,planeT));
    }
    color=floorColor;
    if(min(t1,t2)<planeT){
      vec3 center=t1<t2?c1:c2, radius=t1<t2?r1:r2;
      float hit=min(t1,t2);
      vec3 p=ro+ray*hit;
      vec3 o=(ro-center)/radius,d=ray/radius;
      // Feather inside silhouette at sub-resolution scale for soft, stable edges.
      float closest=length(o+d*max(0.,-dot(o,d)/dot(d,d)));
      float coverage=1.-smoothstep(.96,1.,closest);
      color=mix(floorColor,stone(p,ray,center,radius,t1<t2?.15:.85),coverage);
    }
    vec3 p=ro+ray*depth;
    // Analytic height-fog transmittance and warm forward scattering.
    float density=mix(.042,.075,uDark);
    float transmittance=exp(-min(depth,14.)*density*exp(-max(0.,p.y)*.6));
    float phase=.45+.55*pow(max(0.,dot(ray,normalize(LIGHT))),2.);
    vec3 haze=sky(vec3(-.25,.65,.3),.65);
    color=mix(color*transmittance+haze*(1.-transmittance)*phase,sky(ray,.9),smoothstep(16.,28.,depth));
  }
  // Scene-only filmic grade. UI remains unfiltered.
  color=1.0-exp(-color*mix(1.42,1.65,uDark));
  color=pow(max(color,vec3(0.)),vec3(mix(.82,1.10,uDark)));
  vec3 field=mix(vec3(.956,.915,.866),vec3(.105,.145,.15),uDark);
  float presence=0.32+0.40*smoothstep(.25,.92,uv.x);
  color=mix(field,color,presence);
  float softGlow=exp(-length((uv-vec2(.9,.91))*vec2(1.1,1.6))*2.8);
  color+=softGlow*mix(vec3(.085,.024,-.003),vec3(.065,.028,.006),uDark);
  // Small drifting particles, motion-blurred along their actual velocity.
  if(uParticles>.5){
    for(int i=0;i<11;i++){
      float k=float(i)+1.0;
      vec2 seed=vec2(hash(vec2(k,4.)),hash(vec2(k,8.)));
      vec2 velocity=vec2(-.008-.004*seed.y,.009+.003*seed.x);
      vec2 a=fract(seed+uTime*velocity);
      vec2 b=a-velocity*.16;
      float dist=segmentDistance(uv*vec2(aspect,1.),a*vec2(aspect,1.),b*vec2(aspect,1.));
      float glow=exp(-dist*dist*190000.);
      color+=glow*mix(vec3(.04,.028,.018),vec3(.10,.075,.045),uDark);
    }
  }
  float grain=hash(gl_FragCoord.xy+floor(uTime*2.0)*.021)-.5;
  color+=grain*mix(.012,.010,uDark);
  gl_FragColor=vec4(clamp(color,0.,1.),1.);
}
`;
