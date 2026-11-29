import {
  AdditiveBlending, BackSide, BufferGeometry, Color, DirectionalLight, Float32BufferAttribute,
  FogExp2, HemisphereLight, IcosahedronGeometry, InstancedMesh, LatheGeometry, Mesh, Object3D, PlaneGeometry,
  Points, ShaderMaterial, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three';

import { createRandom } from '../../shared/helpers/random.js';
import { EARTH } from './settings.js';
import { heightAt } from './terrain.js';
import { addTumbleweed } from './tumbleweed.js';
import { addKites } from './kites.js';
import { addCaravan } from './caravan.js';
import { addFormations, createSites } from './formations.js';
const noise = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  float noise2(vec2 p) {
    vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  float clouds(vec2 p) {
    return .52*noise2(p)+.28*noise2(p*2.12+7.)+.14*noise2(p*4.25)+.06*noise2(p*8.6);
  }`;
const output = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
const vertex = `
  varying vec3 world, face;
  void main(){
    vec4 local = vec4(position,1.);
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
    #endif
    world=(modelMatrix*local).xyz;
    vec3 n=normal;
    #ifdef USE_INSTANCING
      n=mat3(instanceMatrix)*n;
    #endif
    face=normalize(mat3(viewMatrix)*mat3(modelMatrix)*n);
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`;

function skyMaterial(clock) {
  return new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: { clock, brightness: { value: EARTH.light.skyBrightness } }, vertexShader: vertex,
    fragmentShader: `varying vec3 world, face; uniform float clock, brightness;
      ${noise}
      void main(){
        vec3 d=normalize(world-cameraPosition);
        float h=max(d.y,0.);
        vec2 uv=d.xz/max(.14,h+.19);
        float billow=clouds(uv*1.55+vec2(clock*.013,0.));
        float cloud=smoothstep(.54,.74,billow)*smoothstep(.0,.13,h);
        vec3 sky=mix(vec3(.91,.43,.50),vec3(.065,.32,.68),smoothstep(-.045,.29,d.y));
        sky=mix(sky,mix(vec3(.88,.65,.72),vec3(1.6,1.31,1.06),smoothstep(.52,.72,billow)),cloud*.92);
        float sun=max(0.,dot(d,normalize(vec3(-.31,.26,-1.))));
        sky+=vec3(1.,.69,.4)*(pow(sun,12.)*.28+pow(sun,160.)*.7+smoothstep(.9986,.9994,sun)*1.8);
        gl_FragColor=vec4(sky*brightness,1.); ${output}
      }`,
  });
}

function sandstone(sand, clock) {
  return new ShaderMaterial({
    vertexShader:vertex, uniforms:{
      sand:{value:sand}, clock, haze:{value:EARTH.light.haze},
      hazeColor:{value:new Color(EARTH.light.fogColor)},
      keyDirection:{value:new Vector3(...EARTH.light.sandstoneKey).normalize()},
      brightness:{value:EARTH.light.sandstoneBrightness},
    },
    fragmentShader:`varying vec3 world, face; uniform bool sand; uniform float clock, haze, brightness; uniform vec3 hazeColor, keyDirection;
      ${noise}
      void main() {
        vec2 p=world.xz;
        float grain=clouds(p*.38);
        float bed=world.y+sin(world.x*.46+world.z*.19)*.48+grain*.62;
        float bedding=noise2(vec2(world.x*.8+world.z*.45,bed*13.));
        bed+=.13*bedding;
        float wave=sin(bed*5.2+sin(bed*1.6))*.5+.5;
        vec3 rock=mix(vec3(.21,.048,.077),vec3(.73,.25,.15),smoothstep(.12,.86,wave));
        rock+=vec3(.22,.15,.10)*smoothstep(.88,.995,wave);
        rock*=.86+.23*bedding+.07*noise2(p*17.);
        float ripple=sin(p.y*13.+p.x*3.4+3.*sin(p.x*.83)+grain*9.);
        vec3 dune=mix(vec3(.38,.145,.11),vec3(.88,.51,.31),grain)+ripple*.016;
        // A dusty rose wash settles along shallow wind-carved channels.
        dune=mix(dune,vec3(.64,.37,.47),smoothstep(.37,.77,grain)*.44);
        vec3 n=normalize(cross(dFdx(world),dFdy(world)));
        float key=max(dot(n,keyDirection),0.);
        vec3 col=(sand?dune:rock)*(.62+.64*key);
        if(sand){
          float wheelShadow=exp(-dot(p,p)*1.9);
          col*=1.-.39*wheelShadow;
          float seam=abs(abs(p.x + .32*sin(p.y*.8)) - (4.8+1.55*sin(.34*p.y)+1.3*(grain-.5)));
          float filament=abs(seam-.21*sin(p.y*1.3+grain*4.));
          float light=.55+.45*sin(p.y*.78-clock*.67);
          col+=vec3(.46,.20,.31)*exp(-seam*3.8);
          col+=vec3(1.4,.84,.61)*exp(-filament*38.)*light;
          col*=.96+.08*noise2(p*32.);
        }
        float fog=1.-exp(-pow(distance(world,cameraPosition)*haze,1.6));
        gl_FragColor=vec4(mix(col*brightness,hazeColor,fog),1.); ${output}
      }`,
  });
}

function lightVeil() {
  return new ShaderMaterial({
    transparent:true, depthWrite:false, blending:AdditiveBlending,
    vertexShader:`varying vec2 vUv; void main(){
      vUv=uv; vec4 centre=modelViewMatrix*vec4(0,0,0,1);
      centre.xy+=position.xy*vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));
      gl_Position=projectionMatrix*centre;
    }`,
    fragmentShader:`varying vec2 vUv; void main(){
      vec2 p=vUv*2.-1.; float r=length(p);
      float halo=pow(max(0.,1.-r),3.);
      gl_FragColor=vec4(.96,.54,.95,halo*.46);
    }`,
  });
}

export function dressBasin(scene, audio) {
  const clock={value:0};
  const { terrain, light, gems, dust: dustSettings } = EARTH;
  const sites = createSites();
  const random = createRandom(EARTH.seed + 1);
  scene.fog=new FogExp2(light.fogColor,light.haze);
  function place(geometry,material,x,y,z,w=1,h=1,d=1,parent=scene) {
    const mesh=new Mesh(geometry,material);
    mesh.position.set(x,y,z); mesh.scale.set(w,h,d); parent.add(mesh);
    return mesh;
  }
  const sky = place(new SphereGeometry(90,32,20),skyMaterial(clock),0,0,0);
  sky.renderOrder = -100;
  const key=new DirectionalLight(light.sunColor,light.sun);
  key.position.set(...light.direction);
  scene.add(key,new HemisphereLight(light.skyColor,light.bounceColor,light.ambient));

  const ground=new PlaneGeometry(2*(terrain.radius+terrain.apron),2*(terrain.radius+terrain.apron),terrain.segments,terrain.segments);
  ground.rotateX(-Math.PI/2);
  const pos=ground.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i), z=pos.getZ(i);
    pos.setY(i,heightAt(x,z)-.012);
  }
  ground.computeVertexNormals();
  place(ground,sandstone(true, clock),0,0,0);
  const rock=sandstone(false, clock);
  const mesa=new LatheGeometry([[0,0],[1,0],[.96,.15],[.7,.35],[.72,.4],[.47,.59],[.46,.72],[.35,.77],[.34,.96],[.27,1],[0,1]].map(([x,y])=>new Vector2(x,y)),32);
  const ledges=mesa.attributes.position;
  for(let i=0;i<ledges.count;i++){
    const x=ledges.getX(i), y=ledges.getY(i), z=ledges.getZ(i);
    const a=Math.atan2(z,x);
    const worn=1+.14*Math.sin(3*a+.7*y)+.10*Math.cos(5*a-1.2*y);
    ledges.setXYZ(i,x*worn+.2*y,y+.04*y*Math.sin(x*3+z*2),z*worn);
  }
  mesa.computeVertexNormals();
  // Expose only the upper sweep of an eroded stone loop above the dune.
  const arch=new TorusGeometry(1,.27,22,72);
  const rings=arch.attributes.position;
  for(let i=0;i<rings.count;i++){
    const x=rings.getX(i),y=rings.getY(i),z=rings.getZ(i);
    const angle=Math.atan2(y,x);
    const width=.92+.28*Math.sin(3*angle+.4)+.15*Math.cos(7*angle);
    const dx=x-Math.cos(angle), dy=y-Math.sin(angle);
    rings.setXYZ(i,Math.cos(angle)+dx*width+.23*y+.085*Math.sin(y*4.),
      Math.sin(angle)+dy*width+.12*Math.sin(x*3.),z*width+.22*x*y);
  }
  arch.computeVertexNormals();
  const animateCaravan = addCaravan(scene, sites.reserve);
  const animateKites = addKites(scene);
  const animateTumbleweed = addTumbleweed(scene, audio);
  addFormations(scene, sites, mesa, arch, rock, place);

  const quartz=new LatheGeometry([[0,-.53],[.21,-.19],[.24,.31],[.16,.48],[0,.83]].map(([x,y])=>new Vector2(x,y)),6).toNonIndexed();
  quartz.computeVertexNormals();
  const gem=new ShaderMaterial({
    vertexShader:vertex,uniforms:{clock},fragmentShader:`varying vec3 world,face; uniform float clock;
    void main(){
      vec3 n=normalize(face);
      vec3 eye=normalize((viewMatrix*vec4(cameraPosition-world,0.)).xyz);
      float rim=pow(1.-abs(dot(n,eye)),2.);
      float facet=dot(n,normalize(vec3(-.42,.63,.66)));
      float veil=.5+.5*sin(world.y*5.8+world.x*2.+facet*5.+clock*.34);
      vec3 c=mix(vec3(.095,.035,.33),vec3(.36,.74,1.10),smoothstep(-.45,.75,facet));
      c=mix(c,vec3(1.18,.47,.79),veil*.43)+rim*vec3(.59,.79,1.);
      c+=vec3(.74,.83,1.)*smoothstep(.84,.99,veil)*.43;
      vec3 lightDirection=normalize(mat3(viewMatrix)*vec3(-.51,.76,-.40));
      c+=vec3(2.1,1.65,1.34)*pow(max(dot(reflect(-lightDirection,n),eye),0.),28.);
      gl_FragColor=vec4(c,1.); ${output}
    }`,
  });
  const gleam=lightVeil(), plane=new PlaneGeometry();
  const clusters = [...gems.groundLandmarks];
  for (let i=0; i<gems.groundClusters*12 && clusters.length<gems.groundLandmarks.length+gems.groundClusters; i++) {
    const x=random(-terrain.radius,terrain.radius), z=random(-terrain.radius,terrain.radius);
    if (sites.free(x,z,2) && clusters.every(([cx,cz])=>Math.hypot(cx-x,cz-z)>5)) {
      clusters.push([x,z,random(...gems.groundSize)]);
    }
  }
  const pose = new Object3D();
  const embedded = new InstancedMesh(quartz,gem,clusters.length*gems.shards);
  let shard = 0;
  for (const [x,z,size] of clusters) {
    for (let i=0; i<gems.shards; i++) {
      const a=i*2.4, scale=size*(i===0?1:random(.32,.62));
      const sx=x+Math.cos(a)*i*.13, sz=z+Math.sin(a)*i*.13;
      pose.position.set(sx,heightAt(sx,sz)+scale*.34,sz);
      pose.scale.setScalar(scale);
      pose.rotation.set(.26*Math.sin(a),a,.46*Math.cos(a));
      pose.updateMatrix();
      embedded.setMatrixAt(shard++,pose.matrix);
    }
    place(plane,gleam,x,heightAt(x,z)+size*.5,z,size*2.4,size*2.4,1);
  }
  scene.add(embedded);
  const floating = [...gems.skyLandmarks];
  for (let i=0; i<gems.skyCount; i++) {
    const angle=random(0,Math.PI*2), r=random(.30,1)*terrain.radius;
    const x=r*Math.cos(angle), z=r*Math.sin(angle);
    floating.push([x,heightAt(x,z)+random(...gems.altitude),z,random(...gems.skySize)]);
  }
  const suspended = new InstancedMesh(quartz,gem,floating.length);
  scene.add(suspended);
  // Animated instance transforms span the basin and are visible from its edges.
  suspended.frustumCulled=false;

  // Scatter agate chips along two mineral seams, leaving the centre open.
  const chips = new InstancedMesh(new IcosahedronGeometry(1, 0), rock, EARTH.rocks.chips);
  const chip = new Object3D();
  for (let i = 0; i < chips.count; i++) {
    const z = -12 + 20 * ((i * 0.61803) % 1);
    const side = i % 2 ? -1 : 1;
    const x = side * (3.9 + Math.sin(z * 0.54) * 0.8 + 2.6 * ((i * 0.41421) % 1));
    const size = 0.035 + 0.14 * (0.5 + 0.5 * Math.cos(i * 5.3)) ** 3;
    chip.position.set(x, heightAt(x,z) + size * 0.13, z);
    chip.rotation.set(0.16, i * 2.4, 0.2);
    chip.scale.set(size * 1.4, size * 0.51, size);
    chip.updateMatrix();
    chips.setMatrixAt(i, chip.matrix);
  }
  scene.add(chips);

  const grains=[];
  for(let i=0;i<dustSettings.count;i++) grains.push(random(-dustSettings.reach,dustSettings.reach),random(.28,dustSettings.height),random(-dustSettings.reach,dustSettings.reach));
  const dust=new BufferGeometry();
  dust.setAttribute('position',new Float32BufferAttribute(grains,3));
  const sparks=new Points(dust,new ShaderMaterial({
    uniforms:{clock,centre:{value:new Vector3()},reach:{value:dustSettings.reach}},transparent:true,depthWrite:false,blending:AdditiveBlending,
    vertexShader:`uniform float clock, reach; uniform vec3 centre; varying float twinkle;
      void main(){vec3 p=position; p.xz=centre.xz+mod(p.xz-centre.xz+reach,2.*reach)-reach; p.y+=centre.y; p.xy+=vec2(sin(clock*.21+p.z),sin(clock*.35+p.x))*.29;
      vec4 mv=modelViewMatrix*vec4(p,1.); twinkle=pow(.5+.5*sin(clock*1.7+p.x*5.),2.);
      gl_PointSize=clamp(46./-mv.z,2.,13.); gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`varying float twinkle; void main(){vec2 p=abs(gl_PointCoord*2.-1.);
      float star=pow(max(0.,1.-length(p)),3.)+.45*pow(max(0.,1.-min(p.x,p.y)*9.-max(p.x,p.y)),2.);
      gl_FragColor=vec4(1.,.85,.64,star*twinkle);}`,
  }));
  scene.add(sparks);
  sparks.frustumCulled=false;
  return { constrainMovement: sites.constrainMovement, animate(elapsed, player) {
    clock.value=elapsed;
    animateCaravan(elapsed);
    animateKites(elapsed);
    animateTumbleweed(elapsed);
    sky.position.copy(player);
    // Wrap the dust field in world space so grains drift past the moving player.
    sparks.material.uniforms.centre.value.copy(player);
    for (let i=0; i<floating.length; i++) {
      const [x,y,z,size]=floating[i];
      const phase = i * 2.39996;
      const drift = elapsed*gems.driftSpeed + phase;
      pose.position.set(
        x + gems.drift*Math.sin(drift),
        y + gems.bob*Math.sin(elapsed*gems.bobSpeed + phase),
        z + .68*gems.drift*Math.cos(drift)
      );
      pose.rotation.set(.14*Math.sin(i),elapsed*gems.spin+y,-.28*Math.cos(i));
      pose.scale.setScalar(size);
      pose.updateMatrix();
      suspended.setMatrixAt(i,pose.matrix);
    }
    suspended.instanceMatrix.needsUpdate=true;
  }};
}
