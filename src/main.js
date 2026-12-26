// CHIPS – GLB-Animation + unabhängige Scrollrotation + Kamera-Keyframes
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KEYFRAMES } from './keyframes.js';
import { createScrollDirector, loadExternalKeyframes } from './scroll-director.js';
import { createChipsMotion, DEFAULT_MOTION } from './motion.js';
import { makeChipsMaterials, DEFAULT_MATERIALS, loadGoldReflection } from './materials.js';
import { createChipsStudio, DEFAULT_STUDIO } from './studio.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const canvas=document.querySelector('#webgl-chips');
if (!canvas) throw new Error('CHIPS: Canvas #webgl-chips fehlt.');
const root=canvas.closest('.chips-scroll-szene,.scroll-szene') ?? document.body;
const debug=new URLSearchParams(location.search).get('debug3d')==='1';
// Production: JSON-Dateien neben dem Vite-Bundle. Die GLB liegt einen Ordner darüber.
const productionConfig=(name)=>new URL(name,import.meta.url).href;
const configURL=name=>import.meta.env.DEV
  ? new URL(import.meta.env.BASE_URL+'assets/'+name,location.href).href : productionConfig(name);
const modelURL=import.meta.env.DEV
  ? new URL(import.meta.env.BASE_URL+'models/chips.glb',location.href).href
  : new URL('../models/chips.glb',import.meta.url).href;

// ==================================================
// KAMERA-PARALLAX – zusätzlich zu den Scroll-Keyframes
// Winkel in Grad; 0 = keine Bewegung. negative Werte kehren die Richtung um.
// Kann alternativ im motion.json-Abschnitt "mouseCamera" gespeichert werden.
// ==================================================
const DEFAULT_MOUSE_CAMERA = {
  enabled: true,
  horizontal: 5.0,     // maximaler horizontaler Kameraschwenk (Grad)
  vertical: 3.0,       // maximaler vertikaler Kameraschwenk (Grad)
  damping: 7.0,        // höher = reagiert schneller
  focusDistance: 0,    // 0 = Abstand zum Szenenursprung automatisch abschätzen
};

function createMouseCamera({canvas,camera,settings={}}){
  const n=(v,f,min,max)=>THREE.MathUtils.clamp(Number.isFinite(v)?v:f,min,max);
  const options={
    enabled:typeof settings?.enabled==='boolean'?settings.enabled:DEFAULT_MOUSE_CAMERA.enabled,
    horizontal:n(settings?.horizontal,DEFAULT_MOUSE_CAMERA.horizontal,-20,20),
    vertical:n(settings?.vertical,DEFAULT_MOUSE_CAMERA.vertical,-20,20),
    damping:n(settings?.damping,DEFAULT_MOUSE_CAMERA.damping,1,25),
    focusDistance:n(settings?.focusDistance,DEFAULT_MOUSE_CAMERA.focusDistance,0,60),
  };
  const target=new THREE.Vector2(),current=new THREE.Vector2();
  const pivot=new THREE.Vector3(),offset=new THREE.Vector3();
  const forward=new THREE.Vector3(),right=new THREE.Vector3(),up=new THREE.Vector3();
  let render=()=>{},connected=false;

  function move(x,y){
    if(target.x===x&&target.y===y)return;
    target.set(x,y);render();
  }
  function reset(){move(0,0);}
  function onPointerMove(event){
    // Touch bleibt unverändert. GUI-Bedienung beeinflusst die Kamera nicht.
    if(!options.enabled||event.pointerType!=='mouse'||event.isPrimary===false)return;
    if(event.target?.closest?.('.lil-gui')){reset();return;}
    const r=canvas.getBoundingClientRect();
    if(r.width<=0||r.height<=0){reset();return;}
    const x=(event.clientX-r.left)/r.width*2-1;
    const y=1-(event.clientY-r.top)/r.height*2;
    if(Math.abs(x)>1||Math.abs(y)>1){reset();return;}
    move(x,y);
  }
  function onPointerOut(event){
    if(event.pointerType==='mouse'&&!event.relatedTarget)reset();
  }
  function onPointerCancel(event){if(event.pointerType==='mouse')reset();}
  function onVisibilityChange(){if(document.hidden)reset();}

  function connect(requestRender){
    if(connected)return;
    connected=true;render=requestRender;
    window.addEventListener('pointermove',onPointerMove,{passive:true,capture:true});
    window.addEventListener('pointerout',onPointerOut,{passive:true});
    window.addEventListener('pointercancel',onPointerCancel,{passive:true});
    window.addEventListener('blur',reset);
    document.addEventListener('visibilitychange',onVisibilityChange);
  }
  function destroy(){
    if(!connected)return;
    connected=false;
    window.removeEventListener('pointermove',onPointerMove,true);
    window.removeEventListener('pointerout',onPointerOut);
    window.removeEventListener('pointercancel',onPointerCancel);
    window.removeEventListener('blur',reset);
    document.removeEventListener('visibilitychange',onVisibilityChange);
    render=()=>{};
  }

  // Wird NACH der regulären Keyframe-Kamera und VOR dem Rendern aufgerufen.
  // Dadurch immer relativ zur frischen Keyframe-Pose: keine kumulative Rotation.
  function step(dt,{reducedMotion=false,hidden=false}={}){
    if(!options.enabled||reducedMotion||hidden){
      target.set(0,0);current.set(0,0);return false;
    }
    const a=1-Math.exp(-Math.max(0,dt)*Math.max(1,options.damping));
    current.lerp(target,a);
    const epsilon=0.0005;
    if(current.distanceToSquared(target)<epsilon*epsilon)current.copy(target);
    const pending=!current.equals(target);
    if(current.lengthSq()===0)return pending;

    // Bildschirmachsen der aktuellen Kamera, nicht globale Weltachsen.
    forward.set(0,0,-1).applyQuaternion(camera.quaternion);
    right.set(1,0,0).applyQuaternion(camera.quaternion);
    up.set(0,1,0).applyQuaternion(camera.quaternion);
    const distance=options.focusDistance>0?options.focusDistance:
      Math.max(0.5,camera.position.length());
    pivot.copy(camera.position).addScaledVector(forward,distance);
    offset.copy(camera.position).sub(pivot);
    const yaw=THREE.MathUtils.degToRad(current.x*options.horizontal);
    const pitch=THREE.MathUtils.degToRad(-current.y*options.vertical);
    offset.applyAxisAngle(up,yaw);
    right.applyAxisAngle(up,yaw);
    offset.applyAxisAngle(right,pitch);
    camera.position.copy(pivot).add(offset);
    camera.lookAt(pivot);

    // Nach dem Einpendeln beendet der vorhandene Director seinen RAF-Loop.
    return pending;
  }
  function addGUI(gui,requestRender){
    const folder=gui.addFolder('Maus-Kamera / Parallax (global)');
    const changed=()=>{
      if(!options.enabled){target.set(0,0);current.set(0,0);}
      requestRender();
    };
    folder.add(options,'enabled').name('Aktiv').onChange(changed);
    folder.add(options,'horizontal',-15,15,0.1).name('Horizontal °').onChange(changed);
    folder.add(options,'vertical',-15,15,0.1).name('Vertikal °').onChange(changed);
    folder.add(options,'damping',1,25,0.1).name('Weichheit / Nachziehen').onChange(changed);
    folder.add(options,'focusDistance',0,30,0.1).name('Fokusdistanz (0 = Auto)').onChange(changed);
    folder.close();
  }
  return {options,connect,destroy,step,addGUI,reset};
}

async function json(url,fallback) {
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),6000);
  try{
    const u=new URL(url);u.searchParams.set('_v',String(Date.now()));
    const r=await fetch(u,{cache:'no-store',signal:controller.signal});
    if(!r.ok)throw Error('HTTP '+r.status);
    const data=await r.json();
    if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Ungültiges JSON');
    return {data,loaded:true};
  }catch(e){console.warn('CHIPS: Nutze Fallback für '+url,e);return {data:fallback,loaded:false};}
  finally{clearTimeout(timer);}
}

async function start(){
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'});
  renderer.setClearColor(0x000000,0);
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.05;
  renderer.shadowMap.enabled=false; // Studio-Controller aktiviert die optionale Shadow Map.
  const scene=new THREE.Scene();
  scene.background=null;
  const camera=new THREE.PerspectiveCamera(41,1,0.05,100);
  camera.position.set(0,0.15,5.4);camera.lookAt(0,0,0);

  // Externe Studio-Konfiguration, separat von den Material- und Kamera-JSONs.
  const studioResult=await json(configURL('studio.json'),DEFAULT_STUDIO);
  // Globaler Transform-Parent: unabhängig vom GLB-Mixer und der Scrollrotation.
  const placement=new THREE.Group();placement.name='CHIPS Szenenposition';scene.add(placement);
  const groups=new THREE.Group();groups.name='CHIPS Scroll Rotation';placement.add(groups);
  const quality=createChipsStudio({renderer,scene,placement,settings:studioResult.data});
  const labels=[...root.querySelectorAll('[data-webgl-keyframe]')].map(e=>e.dataset.webglKeyframe).filter(Boolean);
  const materialsURL=configURL('materials.json');
  // Draco-komprimierte GLB: Decoder relativ zum Modell laden (Dev + Production).
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath(new URL('../draco/', modelURL).href);
  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);
  const [gltf,kf,materialResult,motionResult]=await Promise.all([
    gltfLoader.loadAsync(modelURL).finally(() => dracoLoader.dispose()),
    loadExternalKeyframes(configURL('keyframes.json'),KEYFRAMES,{requiredSections:labels}),
    json(materialsURL,DEFAULT_MATERIALS),
    json(configURL('motion.json'),DEFAULT_MOTION),
  ]);
  if(!gltf.animations.length)throw Error('CHIPS: Keine GLB-Animationen vorhanden.');
  // Die ursprüngliche Hierarchie wird unverändert an den zusätzlichen Parent gehängt.
  groups.add(gltf.scene);
  const materials=await makeChipsMaterials({model:gltf.scene,environment:quality.environment,
    settings:materialResult.data,configurationURL:materialsURL});
  const motion=createChipsMotion({model:gltf.scene,group:groups,clips:gltf.animations,settings:motionResult.data});
  // Statische JPG-Reflection als zusätzliche PBR-Schicht über der gebackenen Gold-Map.
  // Ohne JPG verfällt Gold auf die normale Studio-Reflection, nie auf CubeCamera.
  const staticPMREM=new THREE.PMREMGenerator(renderer);
  let staticGoldTarget=null;
  try {
    staticGoldTarget=await loadGoldReflection({pmrem:staticPMREM,material:materials.gold,configurationURL:materialsURL});
  } finally {staticPMREM.dispose();}
  quality.attach({model:gltf.scene,materials,staticGoldTarget});

  // Mausbewegung als zweite, unabhängige Ebene über der Scroll-Kamera.
  const mouseCamera=createMouseCamera({canvas,camera,settings:motionResult.data.mouseCamera});
  // Der bestehende motion.json-Export speichert damit auch die Maus-Einstellungen.
  motion.options.mouseCamera=mouseCamera.options;
  const motionWithMouse={
    step(progress,dt,context){
      const objectPending=motion.step(progress,dt,context);
      const cameraPending=mouseCamera.step(dt,context);
      return objectPending||cameraPending;
    },
    addGUI(gui,requestRender,download){
      motion.addGUI(gui,requestRender,download);
      mouseCamera.addGUI(gui,requestRender);
    }
  };
  const qualityWithMouse={
    beforeRender:quality.beforeRender,
    addGUI:quality.addGUI,
    destroy(){mouseCamera.destroy();quality.destroy();}
  };
  const director=createScrollDirector({renderer,scene,camera,canvas,root,objects:{},
    keyframes:kf.keyframes,keyframeSource:kf.source,materials,
    materialSourceLabel:materialResult.loaded?'materials.json':'main.js (Fallback)',
    motionController:motionWithMouse,qualityController:qualityWithMouse,
    defaults:{cursor:{enabled:false},ground:{enabled:false},background:{type:'none',strength:0}},
    debug,damping:6,maxPixelRatio:1,breakpoints:{mobile:768,desktop:1024}});
  mouseCamera.connect(director.requestRender);
  // Diagnose/Editor nur bei ?debug3d=1, kein dauerhaftes globales API.
  if(debug)window.CHIPS={director,scene,camera,motion,model:gltf.scene,materials,renderer,quality,mouseCamera,placement,ground:quality.ground};
  console.info('[CHIPS]',gltf.animations.length+' Clip(s)',motion.duration+' Sekunden',kf.source);
}
start().catch(e=>console.error('[CHIPS] Szene konnte nicht gestartet werden:',e));
