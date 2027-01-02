import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const mount = document.querySelector('#operator3d');
let scene, camera, renderer, operator, mixer, clock;
let targetRotation = -0.12;
let toastTimer;
const defaultSettings = { graphics: 'medium', sensitivity: 5, uiSounds: true, reduceMotion: false, aimZoom: true };
let settings = { ...defaultSettings };
try { settings = { ...defaultSettings, ...JSON.parse(localStorage.getItem('neonStrikeSettings') || '{}') }; } catch {}
function saveSettings() {
  localStorage.setItem('neonStrikeSettings', JSON.stringify(settings));
  applySettings();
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
    camera = new THREE.PerspectiveCamera(40,1,.1,40);
    camera.position.set(0,1.82,5.8); camera.lookAt(0,1.12,0);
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
const modeOverlay=document.querySelector('#modeSelectOverlay');
function syncModeSelection(){document.querySelectorAll('.mode-card,.mode-choice').forEach(card=>{const active=card.dataset.mode===selectedMode;card.classList.toggle('selected',active);card.classList.toggle('active',active);if(card.classList.contains('mode-card')){card.querySelector('.mode-check')?.remove();if(active){const check=document.createElement('span');check.className='mode-check';check.textContent='✓';card.append(check)}}});document.querySelector('#modeSelectedName').textContent=selectedMode.toUpperCase();}
function openModeSelector(){syncModeSelection();modeOverlay.classList.add('open');modeOverlay.setAttribute('aria-hidden','false')}
function closeModeSelector(){modeOverlay.classList.remove('open');modeOverlay.setAttribute('aria-hidden','true')}
document.querySelector('#openModeSelect').addEventListener('click',openModeSelector);
document.querySelector('#closeModeSelect').addEventListener('click',closeModeSelector);
document.querySelectorAll('.mode-card,.mode-choice').forEach(card=>card.addEventListener('click',()=>{if(card.dataset.mode==='Supervivencia'){notify('Este modo estará disponible en una próxima actualización.');return;}selectedMode=card.dataset.mode;syncModeSelection();if(card.classList.contains('mode-choice')) return;}));
document.querySelectorAll('.mode-party-btn').forEach(btn=>btn.addEventListener('click',()=>{document.querySelectorAll('.mode-party-btn').forEach(b=>b.classList.toggle('active',b===btn));}));
document.querySelector('#modeRoomButton').addEventListener('click',()=>notify('Las salas personalizadas estarán disponibles próximamente.'));
document.querySelector('#deploySelectedMode').addEventListener('click',()=>{closeModeSelector();openModal()});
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
document.querySelectorAll('[data-settings-tab]').forEach(tab=>tab.addEventListener('click',()=>{
  const key=tab.dataset.settingsTab;
  document.querySelectorAll('[data-settings-tab]').forEach(item=>item.classList.toggle('active',item===tab));
  document.querySelectorAll('[data-settings-page]').forEach(page=>page.classList.toggle('active',page.dataset.settingsPage===key));
}));

function openSettings() {
  document.querySelector('#graphicsQuality').value = settings.graphics;
  document.querySelector('#rotationSensitivity').value = settings.sensitivity;
  document.querySelector('#settingSounds').checked = settings.uiSounds;
  document.querySelector('#settingAudio').checked = settings.uiSounds;
  document.querySelector('#reduceMotion').checked = settings.reduceMotion;
  document.querySelector('#lobbyAimZoom').checked = settings.aimZoom !== false;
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
document.querySelector('#settingSounds').addEventListener('change', e => { settings.uiSounds=e.target.checked; document.querySelector('#settingAudio').checked=e.target.checked; saveSettings(); });
document.querySelector('#settingAudio').addEventListener('change', e => { settings.uiSounds=e.target.checked; document.querySelector('#settingSounds').checked=e.target.checked; saveSettings(); });
document.querySelector('#reduceMotion').addEventListener('change', e => { settings.reduceMotion=e.target.checked; saveSettings(); });
document.querySelector('#lobbyAimZoom').addEventListener('change', e => { settings.aimZoom=e.target.checked; saveSettings(); });
document.querySelector('#settingsClose').addEventListener('click', closeSettings);

document.querySelector('#openControlEditor').addEventListener('click',()=>{window.location.href='training.html?settings=controls';});
document.querySelector('#settingsDone').addEventListener('click', closeSettings);
settingsOverlay.addEventListener('click', e => { if (e.target===settingsOverlay) closeSettings(); });
document.addEventListener('keydown', e => { if (e.key==='Escape' && settingsOverlay.classList.contains('open')) closeSettings(); });
applySettings();
document.querySelector('#modal').addEventListener('click',e=>{if(e.target===modal)modal.classList.remove('open')});
// Renderizar el operador como modelo 3D procedural de Three.js.
init3D();
