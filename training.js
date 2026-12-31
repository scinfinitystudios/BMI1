import * as THREE from 'three';

const root = document.querySelector('#gameRoot');
const mount = document.querySelector('#gameView');
const scoreEl = document.querySelector('#score');
const hitsEl = document.querySelector('#hits');
const timerEl = document.querySelector('#timer');
const targetsEl = document.querySelector('#targetsLeft');
const crosshair = document.querySelector('#crosshair');
const hitMarker = document.querySelector('#hitMarker');
const toast = document.querySelector('#toast');
const mobile = matchMedia('(pointer:coarse), (max-width:800px)').matches;
const gameSettingsDefaults={graphics:'medium',sensitivity:5,uiSounds:true,reduceMotion:false};
let gameSettings={...gameSettingsDefaults};
try{gameSettings={...gameSettingsDefaults,...JSON.parse(localStorage.getItem('neonStrikeSettings')||'{}')};}catch{}

let scene, camera, renderer, clock, raycaster;
let running = false, aiming = false, editingControls = false, score = 0, hits = 0;
let targets = [], shotCooldown = 0, toastTimeout, yaw = 0, pitch = 0;
const keys = new Set();
const movement = {x:0,y:0};
const controlLayoutKey='neonStrikeControlLayout';
let controlLayout={joystick:{x:4,y:4,size:100},aim:{x:76,y:6,size:100},fire:{x:88,y:4,size:100}};
try{controlLayout={...controlLayout,...JSON.parse(localStorage.getItem(controlLayoutKey)||'{}')};}catch{}
const look = {active:false,x:0,y:0};
const targetCount = 5;
const collidable = [];

function makeMaterial(color, roughness=.7, metalness=.15, emissive=0x000000) {
  return new THREE.MeshStandardMaterial({color,roughness,metalness,emissive,emissiveIntensity:.45});
}
function addBox(parent, size, pos, material, cast=true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size),material);
  mesh.position.set(...pos); mesh.castShadow=cast; mesh.receiveShadow=true; parent.add(mesh); return mesh;
}
function buildArena() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x091522);
  scene.fog = new THREE.Fog(0x091522,18,48);
  camera = new THREE.PerspectiveCamera(76,innerWidth/innerHeight,.08,100);
  camera.position.set(0,1.7,7);
  scene.add(camera);
  renderer = new THREE.WebGLRenderer({antialias:!mobile,powerPreference:'high-performance'});
  const pixelCaps={low:.85,medium:1.25,high:1.8};
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,pixelCaps[gameSettings.graphics]||(mobile?1.25:1.7)));
  renderer.setSize(innerWidth,innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  mount.appendChild(renderer.domElement);
  raycaster = new THREE.Raycaster();
  scene.add(new THREE.HemisphereLight(0xb7e6f4,0x1a2633,2.1));
  const key = new THREE.DirectionalLight(0xe6f8ff,2.3); key.position.set(-5,9,5); scene.add(key);
  const cyan = new THREE.PointLight(0x16cfe2,18,22); cyan.position.set(-8,4,-7); scene.add(cyan);
  const orange = new THREE.PointLight(0xff653c,12,18); orange.position.set(8,3,-10); scene.add(orange);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60,60),makeMaterial(0x182633,.92));
  floor.rotation.x=-Math.PI/2; floor.position.y=0; floor.receiveShadow=true; scene.add(floor);
  const grid = new THREE.GridHelper(60,60,0x267b8a,0x29404d); grid.position.y=.012; scene.add(grid);
  const wallMat=makeMaterial(0x263746), trimMat=makeMaterial(0x1a6a79,.4,.5,0x06343b);
  // Perimeter walls and industrial cover.
  addBox(scene,[42,5,.7],[0,2.5,-21],wallMat);
  addBox(scene,[42,5,.7],[0,2.5,21],wallMat);
  addBox(scene,[.7,5,42],[-21,2.5,0],wallMat);
  addBox(scene,[.7,5,42],[21,2.5,0],wallMat);
  for(let x=-18;x<=18;x+=6){
    addBox(scene,[.09,3,.09],[x,1.5,-20.58],trimMat,false);
    addBox(scene,[.09,3,.09],[x,1.5,20.58],trimMat,false);
  }
  const crateMat=makeMaterial(0x354653), crateDark=makeMaterial(0x182a38);
  [[-8,1,-7],[7,1,-9],[-11,1,-14],[11,1,-15],[-3,.7,-12],[4,.7,-5]].forEach((p,i)=>{
    const h=i<4?2:1.4;
    addBox(scene,[2,h,2],p,crateMat);
    addBox(scene,[2.04,.08,2.04],[p[0],p[1]+h/2,p[2]],crateDark);
  });
  // Luminous lane markers.
  for(let x=-15;x<=15;x+=5){
    const strip=addBox(scene,[.045,.018,25],[x,.025,-7],trimMat,false);
    strip.material=trimMat;
  }
  buildTargets();
}
function buildTargets() {
  const positions=[[-7,2.2,-12],[0,2.6,-17],[7,2.1,-13],[-12,1.8,-5],[12,2.3,-6]];
  positions.forEach((p,i)=>{
    const group=new THREE.Group();
    group.position.set(...p);
    const body=addBox(group,[.85,.85,.28],[0,0,0],makeMaterial(0x253b4c,.45,.45,0x063d49));
    const face=addBox(group,[.56,.56,.045],[0,0,-.17],makeMaterial(0x122d3b,.3,.55,0x05252d));
    const core=addBox(group,[.2,.2,.07],[0,0,-.205],makeMaterial(0x27dbe8,.3,.3,0x13cddd));
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.62,.035,8,32),makeMaterial(0x27dbe8,.35,.4,0x0c7580));
    ring.position.z=-.19; group.add(ring);
    const post=addBox(group,[.12,.65,.12],[0,-.72,0],makeMaterial(0x536b79),false);
    group.userData={health:1,baseY:p[1],phase:i*1.7,body,core};
    group.traverse(o=>{if(o.isMesh){o.userData.targetGroup=group;}});
    scene.add(group); targets.push(group);
  });
  updateTargets();
}
function updateTargets(){targetsEl.textContent=String(targets.filter(t=>t.visible).length).padStart(2,'0');}
function setScore(){scoreEl.textContent=String(score).padStart(4,'0');hitsEl.textContent=String(hits).padStart(2,'0');}
function showToast(message){toast.textContent=message;toast.classList.remove('show');void toast.offsetWidth;toast.classList.add('show');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>toast.classList.remove('show'),1050);}
function playShotTone(){
  if(!gameSettings.uiSounds)return;
  try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;const ctx=new AC(),osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='square';osc.frequency.setValueAtTime(170,ctx.currentTime);osc.frequency.exponentialRampToValueAtTime(65,ctx.currentTime+.09);gain.gain.setValueAtTime(.035,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.1);osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.1);osc.onended=()=>ctx.close();}catch{}
}
function fire(){
  if(!running||shotCooldown>0)return;
  playShotTone();
  shotCooldown=.24;
  raycaster.setFromCamera(new THREE.Vector2(0,0),camera);
  const visibleTargets=targets.filter(t=>t.visible);
  const meshes=[];
  visibleTargets.forEach(t=>t.traverse(o=>{if(o.isMesh)meshes.push(o)}));
  const intersections=raycaster.intersectObjects(meshes,false);
  if(intersections.length){
    const target=intersections[0].object.userData.targetGroup;
    if(target&&target.visible){
      hits++; score+=100; target.visible=false; setScore(); updateTargets();
      hitMarker.classList.remove('show');void hitMarker.offsetWidth;hitMarker.classList.add('show');
      showToast('¡IMPACTO CONFIRMADO! +100');
      // Reaparece para mantener la práctica continua.
      setTimeout(()=>{if(running){target.visible=true;updateTargets();}},650);
    }
  }else{
    // Small firing feedback without a hit.
    crosshair.animate([{opacity:1},{opacity:.45},{opacity:1}],{duration:110});
  }
}
function finish(allCleared=false){
  if(!running)return;
  running=false;
  document.exitPointerLock?.();
  document.querySelector('#finalScore').textContent=String(score).padStart(4,'0');
  document.querySelector('#resultSummary').textContent=allCleared?'Todos los objetivos neutralizados. Excelente precisión, operador.':`Impactos confirmados: ${hits}. Sigue practicando para mejorar tu precisión.`;
  document.querySelector('#resultOverlay').classList.add('open');
}
function start(){
  score=0;hits=0;shotCooldown=0;
  targets.forEach(t=>t.visible=true);
  setScore();updateTargets();timerEl.textContent='∞';
  document.querySelector('#resultOverlay').classList.remove('open');
  document.querySelector('#introOverlay').style.display='none';
  running=true;clock.start();
  if(!mobile) renderer.domElement.requestPointerLock?.();
}
function updateMovement(dt){
  const forward=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-movement.y;
  const side=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+movement.x;
  const direction=new THREE.Vector3(side,0,-forward);
  if(direction.lengthSq()>1)direction.normalize();
  const speed=aiming?2.5:5.2;
  direction.applyAxisAngle(new THREE.Vector3(0,1,0),yaw);
  camera.position.addScaledVector(direction,speed*dt);
  camera.position.x=THREE.MathUtils.clamp(camera.position.x,-19,19);
  camera.position.z=THREE.MathUtils.clamp(camera.position.z,-19,19);
  camera.position.y=1.7;
}
function updateTargetsMotion(elapsed){
  targets.forEach((t,i)=>{
    if(!t.visible)return;
    t.position.y=t.userData.baseY+Math.sin(elapsed*1.5+t.userData.phase)*.16;
    t.rotation.y=Math.sin(elapsed*.7+t.userData.phase)*.12;
  });
}
function animate(){
  requestAnimationFrame(animate);
  const dt=Math.min(clock.getDelta()||0,.04);
  shotCooldown=Math.max(0,shotCooldown-dt);
  if(running){updateMovement(dt);if(!gameSettings.reduceMotion)updateTargetsMotion(clock.elapsedTime);}
  camera.rotation.order='YXZ';camera.rotation.y=yaw;camera.rotation.x=pitch;
  renderer.render(scene,camera);
}
function onResize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);}
function setupControlCustomization(){
  const panel=document.querySelector('#controlSettingsPanel'),gear=document.querySelector('#controlsSettings');
  const controls=document.querySelector('#mobileControls');
  const elements={
    joystick:document.querySelector('#joystick'),
    aim:document.querySelector('#aimButton'),
    fire:document.querySelector('#fireButton')
  };
  const edit=document.querySelector('#editControls');
  const status=document.querySelector('#controlSaveStatus');
  const sliders={
    joystick:document.querySelector('#sizeJoystick'),
    aim:document.querySelector('#sizeAim'),
    fire:document.querySelector('#sizeFire')
  };
  const values={
    joystick:document.querySelector('#sizeJoystickValue'),
    aim:document.querySelector('#sizeAimValue'),
    fire:document.querySelector('#sizeFireValue')
  };
  const applyLayout=()=>{
    Object.entries(elements).forEach(([key,el])=>{
      const item=controlLayout[key]||{};
      const x=item.x??({joystick:4,aim:76,fire:88}[key]);
      const y=item.y??({joystick:4,aim:6,fire:4}[key]);
      const size=item.size??100;
      el.style.position='absolute';
      el.style.left=x+'%';
      el.style.bottom=y+'%';
      el.style.right='auto';
      el.style.transform='scale('+(size/100)+')';
      el.style.transformOrigin='bottom left';
      sliders[key].value=size;
      values[key].textContent=size+'%';
    });
  };
  const open=()=>{panel.classList.add('open');panel.setAttribute('aria-hidden','false');};
  const close=()=>{panel.classList.remove('open');panel.setAttribute('aria-hidden','true');edit.checked=false;editingControls=false;controls.classList.remove('editing');};
  gear.addEventListener('click',open);
  if(new URLSearchParams(location.search).get('settings')==='controls')open();
  document.querySelector('#closeControlSettings').addEventListener('click',close);
  panel.addEventListener('click',e=>{if(e.target===panel)close();});
  edit.addEventListener('change',()=>{
    editingControls=edit.checked;
    controls.classList.toggle('editing',edit.checked);
    if(edit.checked){
      panel.classList.remove('open');panel.setAttribute('aria-hidden','true');
      status.textContent='Arrastra cada control individualmente. Pulsa la tuerca para volver y guardar.';
    }else{panel.classList.add('open');panel.setAttribute('aria-hidden','false');}
  });
  Object.entries(sliders).forEach(([key,slider])=>{
    slider.addEventListener('input',()=>{
      controlLayout[key].size=Number(slider.value);
      applyLayout();
    });
  });
  const makeDraggable=(el,key)=>{
    let pointer=null,startX=0,startY=0,baseX=0,baseY=0;
    el.addEventListener('pointerdown',e=>{
      if(!editingControls||panel.classList.contains('open'))return;
      e.preventDefault();e.stopPropagation();pointer=e.pointerId;startX=e.clientX;startY=e.clientY;
      const r=el.getBoundingClientRect(),parent=controls.getBoundingClientRect();
      baseX=(r.left-parent.left)/parent.width*100;
      baseY=(parent.bottom-r.bottom)/parent.height*100;
      el.setPointerCapture(pointer);
    });
    el.addEventListener('pointermove',e=>{
      if(pointer!==e.pointerId)return;
      const parent=controls.getBoundingClientRect();
      const x=Math.max(0,Math.min(96,baseX+(e.clientX-startX)/parent.width*100));
      const y=Math.max(0,Math.min(90,baseY-(e.clientY-startY)/parent.height*100));
      controlLayout[key].x=x;controlLayout[key].y=y;
      el.style.left=x+'%';el.style.bottom=y+'%';
    });
    const stop=e=>{if(pointer===e.pointerId)pointer=null;};
    el.addEventListener('pointerup',stop);el.addEventListener('pointercancel',stop);
  };
  Object.entries(elements).forEach(([key,el])=>makeDraggable(el,key));
  document.querySelector('#saveControls').addEventListener('click',()=>{
    try{
      localStorage.setItem(controlLayoutKey,JSON.stringify(controlLayout));
      status.textContent='¡Controles guardados correctamente!';
      edit.checked=false;editingControls=false;controls.classList.remove('editing');
    }catch{status.textContent='No se pudieron guardar. Revisa el almacenamiento del navegador.';}
  });
  document.querySelector('#resetControls').addEventListener('click',()=>{
    controlLayout={joystick:{x:4,y:4,size:100},aim:{x:76,y:6,size:100},fire:{x:88,y:4,size:100}};
    applyLayout();
    status.textContent='Posiciones y tamaños originales restaurados. Pulsa Guardar para conservarlos.';
  });
  applyLayout();
}
function bindControls(){
  addEventListener('keydown',e=>{keys.add(e.code);if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(e.code==='Space')fire();});
  addEventListener('keyup',e=>keys.delete(e.code));
  renderer.domElement.addEventListener('click',()=>{if(running&&!mobile&&!document.pointerLockElement)renderer.domElement.requestPointerLock?.();else if(running&&!mobile)fire();});
  addEventListener('mousemove',e=>{if(running&&document.pointerLockElement){const lookSpeed=.0022*(Number(gameSettings.sensitivity)||5)/5;yaw-=e.movementX*lookSpeed;pitch-=e.movementY*lookSpeed;pitch=THREE.MathUtils.clamp(pitch,-1.15,1.15);}});
  renderer.domElement.addEventListener('pointerdown',e=>{if(!running||!mobile||e.pointerType!=='touch')return;look.active=true;look.x=e.clientX;look.y=e.clientY;renderer.domElement.setPointerCapture(e.pointerId);});
  renderer.domElement.addEventListener('pointermove',e=>{if(!look.active||!running||e.pointerType!=='touch')return;const dx=e.clientX-look.x,dy=e.clientY-look.y;look.x=e.clientX;look.y=e.clientY;const lookSpeed=.004*(Number(gameSettings.sensitivity)||5)/5;yaw-=dx*lookSpeed;pitch=THREE.MathUtils.clamp(pitch-dy*lookSpeed,-1.1,1.1);});
  renderer.domElement.addEventListener('pointerup',()=>look.active=false);
  renderer.domElement.addEventListener('pointercancel',()=>look.active=false);
  const joystick=document.querySelector('#joystick'),knob=document.querySelector('#joystickKnob');
  let joyId=null;
  joystick.addEventListener('pointerdown',e=>{if(editingControls)return;joyId=e.pointerId;joystick.setPointerCapture(joyId);moveJoy(e);});
  joystick.addEventListener('pointermove',e=>{if(!editingControls&&e.pointerId===joyId)moveJoy(e);});
  const resetJoy=()=>{joyId=null;movement.x=0;movement.y=0;knob.style.transform='translate(-50%,-50%)';};
  joystick.addEventListener('pointerup',resetJoy);joystick.addEventListener('pointercancel',resetJoy);
  function moveJoy(e){const r=joystick.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),max=34,len=Math.hypot(dx,dy),scale=len>max?max/len:1;movement.x=dx*scale/max;movement.y=dy*scale/max;knob.style.transform=`translate(calc(-50% + ${dx*scale}px),calc(-50% + ${dy*scale}px))`;}
  const aimButton=document.querySelector('#aimButton');
  const setAim=v=>{aiming=v;aimButton.classList.toggle('active',v);crosshair.classList.toggle('aiming',v);camera.fov=v?48:76;camera.updateProjectionMatrix();};
  aimButton.addEventListener('pointerdown',e=>{if(editingControls)return;e.preventDefault();setAim(true);});
  ['pointerup','pointercancel','pointerleave'].forEach(ev=>aimButton.addEventListener(ev,()=>setAim(false)));
  const fireButton=document.querySelector('#fireButton');
  fireButton.addEventListener('pointerdown',e=>{if(editingControls)return;e.preventDefault();fire();});
  document.querySelector('#startButton').addEventListener('click',start);
  document.querySelector('#retryButton').addEventListener('click',start);
  addEventListener('resize',onResize);
  setupControlCustomization();
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)finish(false);});
}
buildArena();
clock=new THREE.Clock();
bindControls();
animate();