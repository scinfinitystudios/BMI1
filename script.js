import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const mount = document.querySelector('#operator3d');
let scene, camera, renderer, operator, mixer, clock;
let targetRotation = -0.12;
let toastTimer;
const defaultSettings = { graphics: 'medium', sensitivity: 5, uiSounds: true, reduceMotion: false };
let settings = { ...defaultSettings };
try { settings = { ...defaultSettings, ...JSON.parse(localStorage.getItem('neonStrikeSettings') || '{}') }; } catch {}
function saveSettings() {
  localStorage.setItem('neonStrikeSettings', JSON.stringify(settings));
  applySettings();
// Mantener la escala y posición configuradas sin alterar el flujo del Lobby.
document.querySelectorAll('.lobby-edit-target').forEach(el=>{el.style.transform='var(--lobby-control-transform)';});
  const status = document.querySelector('#settingsStatus');
  if (status) status.textContent = 'Preferencias guardadas en este dispositivo.';
}
function applySettings() {
  const ratios = { low: 0.85, medium: 1.25, high: 1.8 };
  if (renderer) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ratios[settings.graphics] || 1.25));
    if (mount) renderer.setSize(mount.clientWidth, mount.clientHeight);
  }
  document.body.classList.toggle('reduce-motion', !!settings.reduceMotion);
}
function playUiTone() {
  if (!settings.uiSounds) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sine'; osc.frequency.value = 620;
    gain.gain.setValueAtTime(0.035, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.075);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + 0.08);
    osc.onended = () => ctx.close();
  } catch {}
}

function material(color, roughness=.72, metalness=.12) {
  return new THREE.MeshStandardMaterial({color, roughness, metalness});
}
function box(parent, size, position, mat, rotation=[0,0,0]) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
  mesh.position.set(...position); mesh.rotation.set(...rotation); mesh.castShadow=true; mesh.receiveShadow=true; parent.add(mesh); return mesh;
}
function cylinder(parent, rt, rb, h, position, mat, segments=10) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,segments),mat);
  mesh.position.set(...position); mesh.castShadow=true; parent.add(mesh); return mesh;
}
function buildOperator() {
  const root = new THREE.Group();
  const armor = material('#263b4c',.78,.2), dark=material('#101a25'), black=material('#080e15'), accent=material('#27dbe8',.35,.55), cloth=material('#46515a'), visor=material('#101f2b',.22,.65), skin=material('#9b7561');
  // torso and tactical vest
  box(root,[.78,1.05,.39],[0,1.65,0],armor);
  box(root,[.69,.73,.13],[0,1.68,-.225],dark);
  box(root,[.16,.57,.035],[-.2,1.68,-.3],cloth);
  box(root,[.16,.57,.035],[.2,1.68,-.3],cloth);
  box(root,[.22,.16,.05],[0,1.93,-.31],accent);
  box(root,[.23,.19,.16],[0,1.48,-.3],dark);
  // shoulders and arms
  for (const s of [-1,1]) {
    const shoulder=box(root,[.34,.36,.38],[s*.52,2.02,0],dark,[0,0,s*-.12]);
    box(root,[.29,.55,.3],[s*.62,1.62,0],armor,[0,0,s*-.12]);
    box(root,[.28,.2,.31],[s*.65,1.36,0],cloth);
    box(root,[.29,.18,.31],[s*.66,1.22,0],dark);
    box(root,[.28,.12,.34],[s*.52,2.12,-.01],accent,[0,0,s*-.12]);
  }
  // neck, head, helmet and face shield
  cylinder(root,.14,.14,.2,[0,2.25,0],skin,8);
  box(root,[.43,.48,.39],[0,2.52,0],skin);
  box(root,[.49,.2,.44],[0,2.77,.01],dark);
  box(root,[.47,.12,.43],[0,2.69,0],armor);
  box(root,[.36,.18,.025],[0,2.52,-.205],visor);
  box(root,[.17,.025,.012],[0,2.52,-.224],accent);
  // backpack
  box(root,[.53,.75,.25],[0,1.73,.31],dark);
  box(root,[.12,.45,.08],[0,1.8,.47],accent);
  // waist and legs
  box(root,[.72,.22,.39],[0,1.08,0],dark);
  for (const s of [-1,1]) {
    box(root,[.3,.65,.34],[s*.2,.69,0],armor,[0,0,s*.025]);
    box(root,[.33,.19,.37],[s*.2,.77,-.19],cloth);
    box(root,[.27,.48,.3],[s*.2,.25,0],dark);
    box(root,[.34,.17,.48],[s*.2,.07,-.06],black);
    box(root,[.11,.2,.08],[s*.2,.45,-.19],accent);
  }
  // compact futuristic rifle held across chest
  const rifle = new THREE.Group();
  box(rifle,[.92,.12,.13],[0,0,0],black,[0,0,-.08]);
  box(rifle,[.38,.17,.17],[-.18,.02,0],armor);
  box(rifle,[.24,.07,.09],[.37,.04,0],dark);
  box(rifle,[.25,.06,.06],[-.12,-.11,0],dark,[0,0,.35]);
  box(rifle,[.18,.07,.15],[.05,.1,0],accent);
  rifle.position.set(.32,1.78,-.48); rifle.rotation.z=-.28; root.add(rifle);
  root.position.y=-.04;
  return root;
}
function init3D() {
  if (!mount || !window.WebGLRenderingContext) return;
  try {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(35,1,.1,40);
    camera.position.set(0,1.85,5.2); camera.lookAt(0,1.25,0);
    renderer = new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,({low:.85,medium:1.25,high:1.8}[settings.graphics]||1.25)));
    renderer.setSize(mount.clientWidth,mount.clientHeight);
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.2;
    mount.appendChild(renderer.domElement);
    scene.add(new THREE.HemisphereLight(0xa7d8eb,0x17202c,2.1));
    const key=new THREE.DirectionalLight(0xe3f6ff,3.2); key.position.set(3,5,5); scene.add(key);
    const rim=new THREE.PointLight(0x19d7eb,22,8); rim.position.set(-2,2.7,-2); scene.add(rim);
    const warm=new THREE.PointLight(0xff673e,8,6); warm.position.set(2,1,2); scene.add(warm);

    // No mostrar RAVEN como sustituto: el visor espera el modelo GLB real.
    operator = new THREE.Group();
    scene.add(operator);
    const label = document.querySelector('#operatorName');
    if (label) label.textContent = 'KUNOICHI';

    const loader = new GLTFLoader();

    const attachOperatorModel = (gltf, animated, sourceUrl) => {
      const model = gltf.scene;
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      if (!Number.isFinite(size.y) || size.y < 0.05) {
        throw new Error('El modelo no tiene dimensiones válidas.');
      }
      const scale = 2.15 / size.y;
      model.scale.setScalar(scale);
      model.position.set(-center.x*scale, -bounds.min.y*scale-.04, -center.z*scale);
      model.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
          if (child.material) {
            child.material.needsUpdate = true;
          }
        }
      });
      operator.add(model);

      if (animated && gltf.animations && gltf.animations.length) {
        mixer = new THREE.AnimationMixer(model);
        const idleClip = gltf.animations.find((clip) => clip.name === 'Idle_Elite') || gltf.animations[0];
        mixer.clipAction(idleClip).reset().play();
        console.info('NEON STRIKE: animación activa', idleClip.name, '·', idleClip.duration, 's');
      }
      console.info('NEON STRIKE: modelo cargado desde', sourceUrl, 'dimensiones:', size);
    };

    const fallbackUrl = new URL('./kunoichi-light.glb', import.meta.url).href;
    // Usar primero el GLB original completo: el rig experimental está mostrando solo las piernas.
    const modelUrl = fallbackUrl;

    loader.load(modelUrl, (gltf) => {
      try {
        attachOperatorModel(gltf, false, modelUrl);
      } catch (error) {
        console.error('No se pudo preparar el modelo animado; se usará el modelo de respaldo:', error);
        loader.load(fallbackUrl, (fallback) => {
          try {
            attachOperatorModel(fallback, false, fallbackUrl);
            if (label) label.textContent = 'KUNOICHI';
          } catch (fallbackError) {
            if (label) label.textContent = 'ERROR DE MODELO';
            console.error('También falló el modelo de respaldo:', fallbackError);
          }
        }, undefined, (fallbackError) => {
          if (label) label.textContent = 'ERROR DE CARGA';
          console.error('No se pudo cargar el modelo de respaldo:', fallbackUrl, fallbackError);
        });
      }
    }, (progress) => {
      if (progress.total) console.info('Kunoichi:', Math.round(progress.loaded/progress.total*100)+'%');
    }, (error) => {
      console.error('Error cargando el modelo animado:', modelUrl, error);
      loader.load(fallbackUrl, (fallback) => {
        try {
          attachOperatorModel(fallback, false, fallbackUrl);
          if (label) label.textContent = 'KUNOICHI';
        } catch (fallbackError) {
          if (label) label.textContent = 'ERROR DE MODELO';
          console.error('También falló el modelo de respaldo:', fallbackError);
        }
      }, undefined, (fallbackError) => {
        if (label) label.textContent = 'ERROR DE CARGA';
        console.error('No se pudo cargar el modelo de respaldo:', fallbackUrl, fallbackError);
      });
    });

    clock=new THREE.Clock();
    const resize=()=>{if(!renderer)return;const w=mount.clientWidth,h=mount.clientHeight;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h)};
    new ResizeObserver(resize).observe(mount);
    const animate=()=>{
      requestAnimationFrame(animate);
      const delta=clock.getDelta();
      operator.rotation.y += (targetRotation - operator.rotation.y)*0.035;
      renderer.render(scene,camera);
    };
    animate();
  } catch (e) {
    console.error('No se pudo iniciar el visor 3D:',e);
    mount.innerHTML='<div class="fallback-operator">NS</div>';
  }
}
function notify(message) {
  playUiTone(); const el=document.querySelector('#toast'); el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2600);
}
let selectedMode='Combate por equipos';
document.querySelectorAll('.mode-card').forEach(card=>card.addEventListener('click',()=>{
  if(card.dataset.mode==='Supervivencia'){notify('Este modo estará disponible en una próxima actualización.');return;}
  selectedMode=card.dataset.mode;
  document.querySelectorAll('.mode-card').forEach(c=>{c.classList.remove('selected');c.querySelector('.mode-check')?.remove()});
  card.classList.add('selected');const check=document.createElement('span');check.className='mode-check';check.textContent='✓';card.append(check);
  document.querySelector('.mode-count').textContent=String([...document.querySelectorAll('.mode-card')].indexOf(card)+1).padStart(2,'0')+' — 04';
}));
const modal=document.querySelector('#modal');
function openModal(){document.querySelector('#modalText').textContent='Modo seleccionado: '+selectedMode+'.';document.querySelector('#confirmPlay').textContent=selectedMode==='Campo de entrenamiento'?'INICIAR ENTRENAMIENTO':'CONFIRMAR';modal.classList.add('open')}
document.querySelector('#quickPlay').addEventListener('click',openModal);
document.querySelector('#closeModal').addEventListener('click',()=>modal.classList.remove('open'));
document.querySelector('#cancelModal').addEventListener('click',()=>modal.classList.remove('open'));
document.querySelector('#confirmPlay').addEventListener('click',()=>{modal.classList.remove('open');if(selectedMode==='Campo de entrenamiento'){window.location.href='training.html';}else{notify('Este modo estará disponible próximamente.');}});
document.querySelector('#detailsButton').addEventListener('click',()=>notify('Operador KUNOICHI · Clase de asalto'));
document.querySelector('#profileButton').addEventListener('click',()=>notify('Perfil de RECRUIT_01 · Nivel 12'));
document.querySelector('.plus').addEventListener('click',()=>notify('La tienda de créditos estará disponible próximamente.'));
document.querySelectorAll('.nav-item').forEach(item=>item.addEventListener('click',()=>{
  const page=item.dataset.page;
  if(page==='inicio'){document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));item.classList.add('active');window.scrollTo({top:0,behavior:'smooth'});return;} if(page==='ajustes'){openSettings();return;}
  document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));item.classList.add('active');
  const names={operadores:'Operadores',arsenal:'Arsenal',pase:'Pase de batalla',tienda:'Tienda',ajustes:'Ajustes'};
  notify(names[page]+' · Sección en desarrollo');
}));
document.querySelector('#rotateLeft').addEventListener('click',()=>{targetRotation-=.14 + settings.sensitivity*.112; playUiTone()});
document.querySelector('#rotateRight').addEventListener('click',()=>{targetRotation+=.14 + settings.sensitivity*.112; playUiTone()});
const settingsOverlay = document.querySelector('#settingsOverlay');
function openSettings() {
  document.querySelector('#graphicsQuality').value = settings.graphics;
  document.querySelector('#rotationSensitivity').value = settings.sensitivity;
  document.querySelector('#uiSounds').checked = settings.uiSounds;
  document.querySelector('#reduceMotion').checked = settings.reduceMotion;
  updateSensitivityLabel();
  settingsOverlay.classList.add('open');
  settingsOverlay.setAttribute('aria-hidden','false');
  document.querySelector('#settingsClose').focus();
}
function closeSettings() {
  settingsOverlay.classList.remove('open');
  settingsOverlay.setAttribute('aria-hidden','true');
}
function updateSensitivityLabel() {
  const value = Number(document.querySelector('#rotationSensitivity').value);
  document.querySelector('#sensitivityValue').textContent = (value < 4 ? 'Baja' : value > 7 ? 'Alta' : 'Normal') + ' · ' + (value/5).toFixed(1) + '×';
}
document.querySelector('#graphicsQuality').addEventListener('change', e => { settings.graphics=e.target.value; saveSettings(); });
document.querySelector('#rotationSensitivity').addEventListener('input', e => { settings.sensitivity=Number(e.target.value); updateSensitivityLabel(); saveSettings(); });
document.querySelector('#uiSounds').addEventListener('change', e => { settings.uiSounds=e.target.checked; saveSettings(); });
document.querySelector('#reduceMotion').addEventListener('change', e => { settings.reduceMotion=e.target.checked; saveSettings(); });
document.querySelector('#settingsClose').addEventListener('click', closeSettings);

const controlHub=document.querySelector('#controlHub');
const lobbyLayoutKey='neonStrikeLobbyControlLayout';
const lobbyDefaults={quickPlay:{x:0,y:0,size:100},detailsButton:{x:0,y:0,size:100},profileButton:{x:0,y:0,size:100},rotateLeft:{x:0,y:0,size:100},rotateRight:{x:0,y:0,size:100},navItems:{x:0,y:0,size:100},modeCards:{x:0,y:0,size:100}};
let lobbyControlLayout=JSON.parse(JSON.stringify(lobbyDefaults));
try{lobbyControlLayout={...lobbyControlLayout,...JSON.parse(localStorage.getItem(lobbyLayoutKey)||'{}')};}catch{}
const lobbyTargets={quickPlay:()=>[document.querySelector('#quickPlay')],detailsButton:()=>[document.querySelector('#detailsButton')],profileButton:()=>[document.querySelector('#profileButton')],rotateLeft:()=>[document.querySelector('#rotateLeft')],rotateRight:()=>[document.querySelector('#rotateRight')],navItems:()=>[...document.querySelectorAll('.sidebar .nav-item:not(.settings)')],modeCards:()=>[...document.querySelectorAll('.mode-card')]};
const lobbyTarget=document.querySelector('#lobbyControlTarget'),lobbySize=document.querySelector('#lobbyControlSize'),lobbySizeValue=document.querySelector('#lobbyControlSizeValue'),lobbyEdit=document.querySelector('#lobbyEditMode'),lobbyStatus=document.querySelector('#lobbyControlStatus');
let lobbyEditing=false,dragState=null;
function applyLobbyControlLayout(){
  Object.entries(lobbyTargets).forEach(([key,get])=>get().forEach(el=>{if(!el)return;const v=lobbyControlLayout[key]||lobbyDefaults[key];el.style.setProperty('--lobby-control-transform',`translate(${v.x}px,${v.y}px) scale(${v.size/100})`);el.classList.add('lobby-edit-target');}));
}
function setLobbyTarget(){
  const key=lobbyTarget.value,v=lobbyControlLayout[key]||lobbyDefaults[key];lobbySize.value=v.size;lobbySizeValue.textContent=v.size+'%';
  document.querySelectorAll('.lobby-edit-target').forEach(el=>el.classList.remove('lobby-edit-selected'));
  lobbyTargets[key]().forEach(el=>el?.classList.add('lobby-edit-selected'));
}
function openControlHub(){controlHub.classList.add('open');controlHub.setAttribute('aria-hidden','false');document.querySelector('#lobbyEditorTools').hidden=false;document.querySelector('#gameEditorInfo').hidden=true;document.querySelector('#editLobbyTab').classList.add('active');document.querySelector('#editGameTab').classList.remove('active');setLobbyTarget();}
function closeControlHub(){controlHub.classList.remove('open');controlHub.setAttribute('aria-hidden','true');lobbyEdit.checked=false;setLobbyEditing(false);}
function setLobbyEditing(on){lobbyEditing=on;document.body.classList.toggle('lobby-controls-editing',on);if(!on)dragState=null;lobbyStatus.textContent=on?'Arrastra el elemento seleccionado. Puedes cambiar de elemento desde la lista.':'Selecciona un elemento y activa el modo de edición para moverlo.';}
document.querySelector('#openControlEditor').addEventListener('click',openControlHub);
document.querySelector('#controlHubClose').addEventListener('click',closeControlHub);
controlHub.addEventListener('click',e=>{if(e.target===controlHub)closeControlHub();});
document.querySelector('#editLobbyTab').addEventListener('click',()=>{document.querySelector('#lobbyEditorTools').hidden=false;document.querySelector('#gameEditorInfo').hidden=true;document.querySelector('#editLobbyTab').classList.add('active');document.querySelector('#editGameTab').classList.remove('active');});
document.querySelector('#editGameTab').addEventListener('click',()=>{document.querySelector('#lobbyEditorTools').hidden=true;document.querySelector('#gameEditorInfo').hidden=false;document.querySelector('#editGameTab').classList.add('active');document.querySelector('#editLobbyTab').classList.remove('active');setLobbyEditing(false);lobbyEdit.checked=false;});
document.querySelector('#openGameControls').addEventListener('click',()=>{window.location.href='training.html?settings=controls';});
lobbyTarget.addEventListener('change',setLobbyTarget);
lobbySize.addEventListener('input',()=>{lobbyControlLayout[lobbyTarget.value].size=Number(lobbySize.value);lobbySizeValue.textContent=lobbySize.value+'%';applyLobbyControlLayout();setLobbyTarget();});
lobbyEdit.addEventListener('change',()=>setLobbyEditing(lobbyEdit.checked));
document.addEventListener('pointerdown',e=>{
 if(!lobbyEditing||!controlHub.classList.contains('open'))return;
 const key=lobbyTarget.value,els=lobbyTargets[key]();
 const el=els.find(node=>node===e.target||node.contains(e.target));
 if(!el)return;
 e.preventDefault();e.stopPropagation();const v=lobbyControlLayout[key];
 dragState={id:e.pointerId,key,startX:e.clientX,startY:e.clientY,x:v.x,y:v.y,el};
 try{el.setPointerCapture(e.pointerId);}catch{}
},true);
document.addEventListener('pointermove',e=>{
 if(!dragState||dragState.id!==e.pointerId)return;
 const key=dragState.key,v=lobbyControlLayout[key];v.x=dragState.x+e.clientX-dragState.startX;v.y=dragState.y+e.clientY-dragState.startY;applyLobbyControlLayout();
},true);
document.addEventListener('pointerup',e=>{if(dragState?.id===e.pointerId)dragState=null;},true);
document.addEventListener('click',e=>{if(lobbyEditing&&controlHub.classList.contains('open')){e.preventDefault();e.stopImmediatePropagation();}},true);
document.querySelector('#lobbyControlSave').addEventListener('click',()=>{try{localStorage.setItem(lobbyLayoutKey,JSON.stringify(lobbyControlLayout));lobbyStatus.textContent='Distribución del Lobby guardada correctamente.';lobbyEdit.checked=false;setLobbyEditing(false);}catch{lobbyStatus.textContent='No se pudo guardar la configuración.';}});
document.querySelector('#lobbyControlReset').addEventListener('click',()=>{lobbyControlLayout=JSON.parse(JSON.stringify(lobbyDefaults));applyLobbyControlLayout();setLobbyTarget();lobbyStatus.textContent='Distribución original restaurada. Pulsa Guardar para conservarla.';});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&controlHub.classList.contains('open'))closeControlHub();});
applyLobbyControlLayout();setLobbyTarget();

document.querySelector('#settingsDone').addEventListener('click', closeSettings);
settingsOverlay.addEventListener('click', e => { if (e.target===settingsOverlay) closeSettings(); });
document.addEventListener('keydown', e => { if (e.key==='Escape' && settingsOverlay.classList.contains('open')) closeSettings(); });
applySettings();
document.querySelector('#modal').addEventListener('click',e=>{if(e.target===modal)modal.classList.remove('open')});
// Renderizar el operador como modelo 3D procedural de Three.js.
init3D();
