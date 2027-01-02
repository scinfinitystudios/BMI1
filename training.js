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
  const viewWidth = mount.clientWidth || innerWidth;
  const viewHeight = mount.clientHeight || innerHeight;
  camera = new THREE.PerspectiveCamera(76,viewWidth/viewHeight,.08,100);
  camera.position.set(0,1.7,7);
  scene.add(camera);
  renderer = new THREE.WebGLRenderer({antialias:!mobile,powerPreference:'high-performance'});
  const pixelCaps={low:.85,medium:1.25,high:1.8};
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,pixelCaps[gameSettings.graphics]||(mobile?1.25:1.7)));
  renderer.setSize(viewWidth,viewHeight);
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
function onResize(){const w=mount.clientWidth||innerWidth;const h=mount.clientHeight||innerHeight;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);}
function setupControlCustomization(){
  const panel=document.querySelector('#controlSettingsPanel'),gear=document.querySelector('#controlsSettings'),controls=document.querySelector('#mobileControls'),hud=document.querySelector('#hudEditor');
  const elements={joystick:document.querySelector('#joystick'),aim:document.querySelector('#aimButton'),fire:document.querySelector('#fireButton')};
  const defaults={joystick:{x:4,y:4,size:100,opacity:100},aim:{x:76,y:6,size:100,opacity:100},fire:{x:88,y:4,size:100,opacity:100}};
  const layoutKey='neonStrikeHudLayouts';
  let layouts={1:structuredClone(defaults),2:structuredClone(defaults)},activeSlot=1,editing=false,selected='joystick',drag=null;
  try{const saved=JSON.parse(localStorage.getItem(layoutKey)||'null');if(saved){layouts=saved;layouts[1]||=structuredClone(defaults);layouts[2]||=structuredClone(defaults);}else{const legacy=JSON.parse(localStorage.getItem(controlLayoutKey)||'null');if(legacy)layouts[1]=Object.fromEntries(Object.keys(defaults).map(k=>[k,{...defaults[k],...(legacy[k]||{})}]));}}catch{}
  const slot=()=>layouts[activeSlot];
  const nameMap={joystick:'JOYSTICK',aim:'APUNTAR',fire:'DISPARAR'};
  const applyLayout=()=>{
    Object.entries(elements).forEach(([key,el])=>{const v=slot()[key]||defaults[key];el.style.position='absolute';el.style.left=v.x+'%';el.style.bottom=v.y+'%';el.style.right='auto';el.style.transform='scale('+(v.size/100)+')';el.style.transformOrigin='bottom left';el.style.opacity=String(v.opacity/100);});
    updateSelected();
  };
  const updateSelected=()=>{const v=slot()[selected];document.querySelector('#hudSelectedName').textContent=nameMap[selected];document.querySelector('#hudSize').value=v.size;document.querySelector('#hudSizeValue').textContent=v.size+'%';document.querySelector('#hudOpacity').value=v.opacity;document.querySelector('#hudOpacityValue').textContent=v.opacity+'%';Object.entries(elements).forEach(([k,el])=>el.classList.toggle('hud-selected',k===selected));};
  const openSettings=()=>{panel.classList.add('open');panel.setAttribute('aria-hidden','false');};
  const closeSettings=()=>{panel.classList.remove('open');panel.setAttribute('aria-hidden','true');};
  const openHud=()=>{closeSettings();editingControls=true;hud.classList.add('open');hud.setAttribute('aria-hidden','false');document.querySelector('#hudDesignNumber').textContent=activeSlot;controls.classList.add('hud-editing');applyLayout();};
  const closeHud=()=>{hud.classList.remove('open');hud.setAttribute('aria-hidden','true');controls.classList.remove('hud-editing');editingControls=false;drag=null;};
  gear.addEventListener('click',openSettings);document.querySelector('#closeControlSettings').addEventListener('click',closeSettings);document.querySelector('#settingsDone').addEventListener('click',closeSettings);
  if(new URLSearchParams(location.search).get('settings')==='controls')openSettings();
  document.querySelectorAll('[data-settings-tab]').forEach(btn=>btn.addEventListener('click',()=>{document.querySelectorAll('[data-settings-tab]').forEach(x=>x.classList.toggle('active',x===btn));document.querySelectorAll('[data-settings-page]').forEach(x=>x.classList.toggle('active',x.dataset.settingsPage===btn.dataset.settingsTab));}));
  const saveGameSettings=()=>{try{localStorage.setItem('neonStrikeSettings',JSON.stringify(gameSettings));document.querySelector('#settingsSaveStatus').textContent='Ajustes guardados automáticamente.';}catch{document.querySelector('#settingsSaveStatus').textContent='No se pudieron guardar los ajustes.';}};
  const sensitivity=document.querySelector('#gameSensitivity');sensitivity.value=gameSettings.sensitivity;document.querySelector('#sensitivityOutput').textContent=sensitivity.value;
  sensitivity.addEventListener('input',()=>{gameSettings.sensitivity=Number(sensitivity.value);document.querySelector('#sensitivityOutput').textContent=sensitivity.value;saveGameSettings();});
  const sounds=document.querySelector('#settingSounds'),audio=document.querySelector('#settingAudio'),motion=document.querySelector('#settingMotion'),graphics=document.querySelector('#settingGraphics');
  sounds.checked=audio.checked=!!gameSettings.uiSounds;motion.checked=!!gameSettings.reduceMotion;graphics.value=gameSettings.graphics;
  [sounds,audio].forEach(el=>el.addEventListener('change',()=>{gameSettings.uiSounds=el.checked;sounds.checked=audio.checked=el.checked;saveGameSettings();}));
  motion.addEventListener('change',()=>{gameSettings.reduceMotion=motion.checked;saveGameSettings();});
  graphics.addEventListener('change',()=>{gameSettings.graphics=graphics.value;const caps={low:.85,medium:1.25,high:1.8};renderer.setPixelRatio(Math.min(devicePixelRatio||1,caps[gameSettings.graphics]));saveGameSettings();});
  document.querySelector('#settingAimZoom').checked=gameSettings.aimZoom!==false;
  document.querySelector('#settingAimZoom').addEventListener('change',e=>{gameSettings.aimZoom=e.target.checked;saveGameSettings();});
  document.querySelector('#openHudEditor').addEventListener('click',openHud);
  document.querySelector('#closeHudEditor').addEventListener('click',closeHud);
  document.querySelector('#hudCancel').addEventListener('click',()=>{applyLayout();closeHud();});
  document.querySelectorAll('[data-hud-slot]').forEach(btn=>btn.addEventListener('click',()=>{activeSlot=Number(btn.dataset.hudSlot);document.querySelectorAll('[data-hud-slot]').forEach(x=>{x.classList.toggle('active',x===btn);x.querySelector('small').textContent=x===btn?'ACTIVO':'CAMBIAR';});document.querySelector('#hudDesignNumber').textContent=activeSlot;applyLayout();}));
  document.querySelector('#hudSize').addEventListener('input',e=>{slot()[selected].size=Number(e.target.value);document.querySelector('#hudSizeValue').textContent=e.target.value+'%';applyLayout();});
  document.querySelector('#hudOpacity').addEventListener('input',e=>{slot()[selected].opacity=Number(e.target.value);document.querySelector('#hudOpacityValue').textContent=e.target.value+'%';applyLayout();});
  Object.entries(elements).forEach(([key,el])=>{
    el.addEventListener('pointerdown',e=>{if(!hud.classList.contains('open'))return;e.preventDefault();e.stopPropagation();selected=key;updateSelected();const p=controls.getBoundingClientRect(),v=slot()[key];drag={id:e.pointerId,key,x:e.clientX,y:e.clientY,baseX:v.x,baseY:v.y,w:p.width,h:p.height};el.setPointerCapture(e.pointerId);});
    el.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const v=slot()[drag.key];v.x=Math.max(0,Math.min(96,drag.baseX+(e.clientX-drag.x)/drag.w*100));v.y=Math.max(0,Math.min(92,drag.baseY-(e.clientY-drag.y)/drag.h*100));applyLayout();});
    ['pointerup','pointercancel'].forEach(ev=>el.addEventListener(ev,e=>{if(drag?.id===e.pointerId)drag=null;}));
    el.addEventListener('click',e=>{if(hud.classList.contains('open')){e.preventDefault();e.stopPropagation();selected=key;updateSelected();}});
  });
  document.querySelector('#resetHud').addEventListener('click',()=>{layouts[activeSlot]=structuredClone(defaults);applyLayout();});
  document.querySelector('#hudSave').addEventListener('click',()=>{try{localStorage.setItem(layoutKey,JSON.stringify(layouts));localStorage.setItem(controlLayoutKey,JSON.stringify(layouts[1]));document.querySelector('#settingsSaveStatus').textContent='Diseño HUD '+activeSlot+' guardado.';closeHud();}catch{document.querySelector('#settingsSaveStatus').textContent='No se pudo guardar el HUD.';}});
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
  const setAim=v=>{aiming=v;aimButton.classList.toggle('active',v);crosshair.classList.toggle('aiming',v);camera.fov=v&&gameSettings.aimZoom!==false?48:76;camera.updateProjectionMatrix();};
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