import * as T from "three";
import {RoomEnvironment} from "three/examples/jsm/environments/RoomEnvironment.js";

// Cut a brilliant stone with a table, two crown tiers, girdle and pavilion.
function brilliant(){
  const coords=[];
  const circle=(r,h,n,phase=0)=>Array.from({length:n},(_,i)=>{
    const a=(i+phase)*Math.PI*2/n;
    return [r*Math.cos(a),h,r*Math.sin(a)];
  });
  const table=circle(.53,.39,8),star=circle(.77,.24,8,.5),rim=circle(1,0,16),base=circle(.99,-.055,16);
  const tri=(a,b,c)=>coords.push(...a,...b,...c);
  for(let i=0;i<8;i++){
    const a=table[i],b=table[(i+1)%8],s=star[i],p=rim[2*i],q=rim[2*i+1],r=rim[(2*i+2)%16];
    tri([0,.39,0],b,a);tri(a,b,s);tri(a,s,p);tri(p,s,q);tri(q,s,r);tri(r,s,b);
  }
  for(let i=0;i<16;i++){
    const j=(i+1)%16;
    tri(rim[i],rim[j],base[i]);tri(base[i],rim[j],base[j]);tri(base[i],base[j],[0,-.87,0]);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(coords,3));
  geometry.computeVertexNormals();
  return geometry;
}
function sparkle(){
  const c=document.createElement("canvas");c.width=c.height=96;
  const ctx=c.getContext("2d");ctx.translate(48,48);
  const glow=ctx.createRadialGradient(0,0,0,0,0,42);
  glow.addColorStop(0,"#fff");glow.addColorStop(.24,"#ffeab778");glow.addColorStop(1,"#ffeab700");
  ctx.fillStyle=glow;ctx.fillRect(-48,-48,96,96);
  ctx.fillStyle="#fffefa";ctx.beginPath();ctx.moveTo(0,-48);
  for(let i=0;i<4;i++){ctx.quadraticCurveTo(2,-2,48,0);ctx.rotate(Math.PI/2);}
  ctx.fill();
  return new T.CanvasTexture(c);
}
export function mount(host,kind){
  const ring=kind==="ring";
  const canvas=document.createElement("canvas");
  const context=canvas.getContext("webgl2",{alpha:true,antialias:true,powerPreference:"low-power"});
  if(!context)return null;
  const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.1;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.1,25);
  camera.position.set(0,0,5.85);
  const studio=new RoomEnvironment(),generator=new T.PMREMGenerator(renderer);
  const lightMap=generator.fromScene(studio,.025);
  scene.environment=lightMap.texture;
  generator.dispose();studio.dispose();
  const piece=new T.Group();scene.add(piece);
  const gold=new T.MeshStandardMaterial({color:0xffb841,metalness:1,roughness:.155,envMapIntensity:1.42});
  const ice=new T.MeshPhysicalMaterial({color:0xd2ebff,metalness:.78,roughness:.018,flatShading:true,clearcoat:1,envMapIntensity:1.65,side:T.DoubleSide});
  const stone=brilliant();
  function add(geometry,material,x,y,z,scale=1){
    const obj=new T.Mesh(geometry,material);
    obj.position.set(x,y,z);obj.scale.setScalar(scale);piece.add(obj);return obj;
  }
  if(ring){
    add(new T.TorusGeometry(1,.122,16,88),gold,0,0,0);
    const edge=new T.TorusGeometry(1,.054,10,88);
    for(const z of [-.095,.095])add(edge,gold,0,0,z);
    const head=new T.TorusGeometry(.412,.052,12,48);
    add(head,gold,0,1.23,0).rotation.x=Math.PI/2;
    add(stone,ice,0,1.29,0,.365);
    const claw=new T.CylinderGeometry(.028,.045,.34,8);
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,x=Math.cos(a),z=Math.sin(a);
      add(stone,ice,x*.418,1.28,z*.418,.075);
      if(i%4===0)add(claw,gold,x*.32,1.16,z*.32);
    }
    for(const side of [-1,1])for(let i=0;i<7;i++){
      const a=side*(.39+i*.117);
      add(stone,ice,1.12*Math.sin(a),1.12*Math.cos(a),0,.064).rotation.z=-a;
    }
  }else add(stone,ice,0,.18,0,1.22);
  const key=new T.DirectionalLight(0xfff8e8,3);key.position.set(-2,4,4);scene.add(key);
  const rim=new T.DirectionalLight(0xd6e7ff,2);rim.position.set(4,-2,-3);scene.add(rim);
  const texture=sparkle();
  const stars=Array.from({length:10},()=>{
    const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false}));
    scene.add(sprite);return sprite;
  });
  const resize=new ResizeObserver(()=>{
    if(host.clientWidth)renderer.setSize(host.clientWidth,host.clientWidth,false);
  });
  resize.observe(host);renderer.setSize(host.clientWidth||128,host.clientWidth||128,false);
  let raf=0,time=0,previous=0,tx=0,ty=0,running=false;
  const surface=host.parentElement;
  function move(e){
    const b=surface.getBoundingClientRect();
    tx=(e.clientX-b.left)/b.width-.5;ty=(e.clientY-b.top)/b.height-.5;
  }
  function reset(){tx=ty=0;}
  surface.addEventListener("pointermove",move);surface.addEventListener("pointerleave",reset);
  function draw(now){
    raf=requestAnimationFrame(draw);
    if(now-previous<32)return;
    time+=Math.min(.06,(now-previous)/1000);previous=now;
    piece.position.y=(ring?-.11:0)+Math.sin(time*1.5)*.085;
    piece.rotation.x+=((ring ? .49:.35)+Math.sin(time*.8)*.13+ty*.4-piece.rotation.x)*.12;
    piece.rotation.y+=((ring ? .55*Math.sin(time*.63+.6):time*.44)+tx*.9-piece.rotation.y)*.13;
    piece.rotation.z=ring?-.45:.15*Math.cos(time*.83);
    stars.forEach((o,i)=>{
      const a=i*2.4+time*.08,r=1.04+(i%4)*.14;
      o.position.set(r*Math.cos(a),r*Math.sin(a),.55);
      const flash=Math.pow(.5+.5*Math.sin(i*7.1+time*2.6),5);
      o.scale.setScalar(.08+.32*flash);o.material.opacity=.08+.92*flash;
    });
    renderer.render(scene,camera);
  }
  host.append(canvas);
  function show(on){
    if(on===running)return;
    running=on;
    if(on)raf=requestAnimationFrame(draw);else cancelAnimationFrame(raf);
  }
  canvas.addEventListener("webglcontextlost",()=>{show(false);canvas.hidden=true;});
  return {show,dispose(){
    show(false);resize.disconnect();surface.removeEventListener("pointermove",move);surface.removeEventListener("pointerleave",reset);
    const resources=new Set();
    scene.traverse(o=>{if(o.geometry)resources.add(o.geometry);if(o.material)resources.add(o.material);});
    resources.forEach(r=>r.dispose());texture.dispose();lightMap.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }};
}
