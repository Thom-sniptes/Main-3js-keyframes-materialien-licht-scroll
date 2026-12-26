// scroll-director.js — GSAP-freier Scroll-Keyframe-Editor für Three.js + Oxygen.
import * as THREE from 'three';

export const PROFILES = ['desktop', 'tablet', 'mobile'];
export const OBJECTS = []; // CHIPS: Nur Kamera-Keyframes; sämtliche Objektbewegung kommt aus GLB/Scroll.

// Die Kurve des Ziel-Keyframes bestimmt den Übergang von der vorherigen Station.
// Alte "smooth"- und "linear"-Werte bleiben vollständig kompatibel.
export const EASINGS = {
  linear: t => t,
  easeIn: t => t*t,
  easeOut: t => 1-(1-t)*(1-t),
  easeInOut: t => t<0.5 ? 2*t*t : 1-((-2*t+2)**2)/2,
  easeInCubic: t => t*t*t,
  easeOutCubic: t => 1-(1-t)**3,
  easeInOutCubic: t => t<0.5 ? 4*t*t*t : 1-((-2*t+2)**3)/2,
  easeInOutSine: t => (1-Math.cos(Math.PI*t))/2,
  smooth: t => t*t*(3-2*t),
};
const EASING_OPTIONS = {
  'Linear': 'linear',
  'Ease In': 'easeIn',
  'Ease Out': 'easeOut',
  'Ease In Out': 'easeInOut',
  'Ease In Cubic': 'easeInCubic',
  'Ease Out Cubic': 'easeOutCubic',
  'Ease In Out Cubic': 'easeInOutCubic',
  'Ease In Out Sine': 'easeInOutSine',
  'Smoothstep (bisher)': 'smooth',
};
const CHANNEL_EASINGS = {'Global übernehmen': 'inherit', ...EASING_OPTIONS};
const hasEasing = value => typeof value === 'string' && Object.prototype.hasOwnProperty.call(EASINGS,value);
const validEasing = (v, fallback, allowInherit=false) =>
  (hasEasing(v) || (allowInherit && v==='inherit')) ? v : fallback;

export function easeFactor(name, t) {
  const x = THREE.MathUtils.clamp(t,0,1);
  return (hasEasing(name) ? EASINGS[name] : EASINGS.linear)(x);
}

function channelFactor(channel, frame, t) {
  return easeFactor(channel.easing==='inherit' || !hasEasing(channel.easing)
    ? frame.easing : channel.easing,t);
}


const vec = (v, fallback) =>
  Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)
    ? [...v] : [...fallback];

const number = (v, fallback) => Number.isFinite(v) ? v : fallback;
const clampNumber = (value, fallback, min, max) => THREE.MathUtils.clamp(number(value,fallback),min,max);
export const BACKGROUND_TYPES = {'Einfarbig':'none','Radial (Studio)':'radial','Vertikal':'vertical','Horizontal':'horizontal'};
const gradientTypes = ['radial','vertical','horizontal'];
const validBackgroundType = (v,fallback) => Object.values(BACKGROUND_TYPES).includes(v) ? v : fallback;
const makeGround = () => ({enabled:true, position:[0,-2,0], opacity:0.25, radius:2.5, easing:'inherit'});
const makeBackground = () => ({
  type:'radial', strength:0.25, light:0.75, dark:0.35,
  centerX:70, centerY:35, size:120, easing:'inherit',
});
// Zusätzliche kamerabezogene Rotation, in Grad am Rand des Canvas.
const makeCursor = () => ({enabled:true,pitch:3,yaw:5,roll:1.2,damping:6,easing:'inherit'});
const makePose = () => ({position:[0,0,0], rotation:[0,0,0], scale:[1,1,1], easing:'inherit'});
const baseFrame = (defaults={}) => ({
  easing:'linear',
  camera: {position:[0,0,8], target:[0,0,0], fov:45, easing:'inherit'},
  ...Object.fromEntries(OBJECTS.map(k => [k, makePose()])),
  ground:{...makeGround(),...defaults.ground},
  background:{...makeBackground(),...defaults.background},
  cursor:{...makeCursor(),...defaults.cursor},
});

function mergeFrame(base, patch = {}, inheritChannelEasing = true) {
  const out = {
    easing: validEasing(patch.easing, base.easing),
    camera: {
      position: vec(patch.camera?.position, base.camera.position),
      target: vec(patch.camera?.target, base.camera.target),
      fov: THREE.MathUtils.clamp(number(patch.camera?.fov, base.camera.fov), 1, 179),
      easing: validEasing(patch.camera?.easing, inheritChannelEasing ? base.camera.easing : 'inherit',true),
    },
  };
  for (const key of OBJECTS) {
    out[key] = {
      position: vec(patch[key]?.position, base[key].position),
      rotation: vec(patch[key]?.rotation, base[key].rotation),
      scale: vec(patch[key]?.scale, base[key].scale).map(v => Math.max(0,v)),
      easing: validEasing(patch[key]?.easing, inheritChannelEasing ? base[key].easing : 'inherit',true),
    };
  }
  const ground=patch.ground ?? {};
  const background=patch.background ?? {};
  const cursor=patch.cursor ?? {};
  const inheritedEasing=key=>inheritChannelEasing ? base[key].easing : 'inherit';
  out.ground={
    enabled: typeof ground.enabled==='boolean' ? ground.enabled : base.ground.enabled,
    position: vec(ground.position,base.ground.position),
    opacity: clampNumber(ground.opacity,base.ground.opacity,0,1),
    radius: clampNumber(ground.radius,base.ground.radius,0,5),
    easing: validEasing(ground.easing,inheritedEasing('ground'),true),
  };
  out.background={
    type: validBackgroundType(background.type,base.background.type),
    strength: clampNumber(background.strength,base.background.strength,0,1),
    light: clampNumber(background.light,base.background.light,0,1),
    dark: clampNumber(background.dark,base.background.dark,0,1),
    centerX: clampNumber(background.centerX,base.background.centerX,0,100),
    centerY: clampNumber(background.centerY,base.background.centerY,0,100),
    size: clampNumber(background.size,base.background.size,25,200),
    easing: validEasing(background.easing,inheritedEasing('background'),true),
  };
  out.cursor={
    enabled: typeof cursor.enabled==='boolean' ? cursor.enabled : base.cursor.enabled,
    pitch: clampNumber(cursor.pitch,base.cursor.pitch,-20,20),
    yaw: clampNumber(cursor.yaw,base.cursor.yaw,-20,20),
    roll: clampNumber(cursor.roll,base.cursor.roll,-20,20),
    damping: clampNumber(cursor.damping,base.cursor.damping,1,20),
    easing: validEasing(cursor.easing,inheritedEasing('cursor'),true),
  };
  return out;
}

// Alte Dateien: Tablet/Mobile erben zunächst Desktop der gleichen Station.
// Neue Dateien: inheritPrevious erbt pro Profil die vorherige Station.
export function normalizeKeyframes(config,defaults={}) {
  const result = {};
  let prev = null;
  for (const [section, variants] of Object.entries(config)) {
    const desktop = mergeFrame(prev?.desktop ?? baseFrame(defaults), variants.desktop, false);
    const resolve = profile => {
      const patch = variants[profile] ?? {};
      if (patch.inheritPrevious === true) {
        return mergeFrame(prev?.[profile] ?? desktop, patch, false);
      }
      return mergeFrame(desktop, patch);
    };
    result[section] = {desktop, tablet:resolve('tablet'), mobile:resolve('mobile')};
    prev = result[section];
  }
  if (!Object.keys(result).length) throw new Error('Keine WebGL-Keyframes definiert.');
  return result;
}

const clone = value => JSON.parse(JSON.stringify(value));
const own = (obj,key) => Object.prototype.hasOwnProperty.call(obj ?? {},key);
const CHANNELS = ['camera'];
const fieldsFor = key => ({
  camera:['position','target','fov'],
  ground:['enabled','position','opacity','radius'],
  background:['type','strength','light','dark','centerX','centerY','size'],
  cursor:['enabled','pitch','yaw','roll','damping'],
}[key] ?? ['position','rotation','scale']);
// JSON-Konfigurationen werden nur geparst, niemals als JavaScript ausgeführt.
// Auch ein älterer GUI-Export "export const KEYFRAMES = {...};" ist kompatibel.
export function parseKeyframesJSON(text,requiredSections=[]) {
  const cleaned=String(text).replace(/^\uFEFF/,'').trim();
  const payload=cleaned.replace(/^export\s+const\s+KEYFRAMES\s*=\s*/,'').replace(/;\s*$/,'');
  const config=JSON.parse(payload);
  const object=value=>value!==null && typeof value==='object' && !Array.isArray(value);
  if (!object(config) || !Object.keys(config).length) {
    throw new Error('Keyframe-Datei muss ein nicht-leeres Section-Objekt enthalten.');
  }
  for (const [section,profiles] of Object.entries(config)) {
    if (['__proto__','constructor','prototype'].includes(section) ||
      !object(profiles) || !PROFILES.some(profile=>own(profiles,profile))) {
      throw new Error('Ungültiger Section-/Profil-Schlüssel: '+section);
    }
    for (const profile of PROFILES) {
      if (!own(profiles,profile)) continue;
      const frame=profiles[profile];
      if (!object(frame)) throw new Error('Ungültiges Profil: '+section+'/'+profile);
      for (const channel of CHANNELS) {
        if (own(frame,channel) && !object(frame[channel])) {
          throw new Error('Ungültiger Keyframe-Kanal: '+section+'/'+profile+'/'+channel);
        }
      }
    }
  }
  const missing=[...new Set(requiredSections)].filter(key=>!own(config,key));
  if (missing.length) throw new Error('Fehlende Sections: '+missing.join(', '));
  // Normalisierung als zusätzlicher Kompatibilitätscheck (Werte bleiben roh).
  normalizeKeyframes(config);
  return config;
}

export async function loadExternalKeyframes(url,fallback,{
  requiredSections=[],timeoutMs=8000,fetcher=globalThis.fetch,
}={}) {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeoutMs);
  try {
    const requestUrl=new URL(url,globalThis.location?.href);
    // Bei jedem Seitenaufruf frische Daten, auch hinter üblichen CDN-Caches.
    requestUrl.searchParams.set('_v',String(Date.now()));
    const response=await fetcher(requestUrl.href,{
      cache:'no-store',
      signal:controller.signal,
      headers:{Accept:'application/json, text/plain;q=0.9'},
    });
    if (!response.ok) throw new Error('HTTP '+response.status);
    const keyframes=parseKeyframesJSON(await response.text(),requiredSections);
    console.info('[WebGL] Externe Keyframes geladen:',url);
    return {keyframes,source:'keyframes.json'};
  } catch (error) {
    console.warn('[WebGL] Externe Keyframes nicht geladen; verwende keyframes.js.',url,error);
    return {keyframes:fallback,source:'keyframes.js (Fallback)'};
  } finally {
    clearTimeout(timer);
  }
}

// Reiner JSON-Download aus dem GUI, ohne Server-Schreibzugriff.
export function downloadKeyframesJSON(json,filename='keyframes.json') {
  const blob=new Blob([json],{type:'application/json;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download=filename;
  link.style.display='none';
  try {
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
}

// Globale Materialien bleiben unabhängig von Section, Profil und Keyframe-Datei.
const MATERIAL_LABELS = {rot:'Roter Chip', weiss:'Heller Chip', gold:'Goldene Kugel'};
const MATERIAL_FIELDS = [
  ['metalness','Metallanteil',0,1,0.01],
  ['roughness','Rauheit / Glanz',0,1,0.005],
  ['envMapIntensity','Spiegelungshelligkeit',0,4,0.01],
  ['bakedIntensity','Baked Map / Stärke',0,2,0.01],
  ['aoMapIntensity','AO / Kontaktschatten',0,1,0.01],
  ['clearcoat','Klarlack',0,1,0.01],
  ['clearcoatRoughness','Klarlack-Rauheit',0,1,0.01],
  ['ior','IOR',1,2.333,0.01],
  ['specularIntensity','Dielektrische Glanzstärke',0,1,0.01],
  ['rotationY','Reflection Map Y (°)',-180,180,1],
];

export function createMaterialStore(materials={}) {
  const entries = Object.entries(MATERIAL_LABELS)
    .filter(([key])=>materials[key]?.isMeshStandardMaterial)
    .map(([key,label])=>({key,label,material:materials[key]}));
  function capture() {
    return Object.fromEntries(entries.map(({key,material:m})=>{
      const data={color:'#'+m.color.getHexString(),...m.userData.chipsMaps};
      for (const [field] of MATERIAL_FIELDS) {

        if(field==='bakedIntensity'){
          if(key==='gold'&&m.userData.chipsMaps?.bakedReflectionMap){
            data.bakedIntensity=m.emissiveIntensity;
            data.bakedToneMapped=Boolean(m.userData.bakedToneMapped);
          }
        } else if(field==='rotationY') {
          if(m.envMap && m.envMapRotation) {
            const angle=THREE.MathUtils.radToDeg(m.envMapRotation.y);
            data.rotationY=Number((((angle+180)%360+360)%360-180).toFixed(4));
          }
        } else if(Number.isFinite(m[field])) data[field]=m[field];
      }
      return [key,data];
    }));
  }
  const factory=capture();
  function apply(settings) {
    if(!settings || typeof settings!=='object' || Array.isArray(settings)) return false;
    let applied=false;
    for(const {key,material:m} of entries) {
      // Alte gemeinsame Kunststoff-JSON: getrennte Finish-Werte übernehmen.
      // Kein gemeinsamer Farbton oder physikalischer Klarlack auf Rot/Weiß.
      let data=settings[key];
      if((key==='rot'||key==='weiss') && materials.rot && materials.weiss && settings.plastik && typeof settings.plastik==='object' && !Array.isArray(settings.plastik)){
        const old=settings.plastik;
        const prefix=key==='rot'?'red':'white';
        const migrated={};
        for(const field of ['metalness','roughness']){
          const split=prefix+field[0].toUpperCase()+field.slice(1);
          if(Number.isFinite(old[split])) migrated[field]=old[split];
          else if(key==='weiss' && Number.isFinite(old[field])) migrated[field]=old[field];
        }
        if(Number.isFinite(old.envMapIntensity)) migrated.envMapIntensity=old.envMapIntensity;
        data={...migrated,...(data && typeof data==='object' && !Array.isArray(data)?data:{})};
      }
      if(!data || typeof data!=='object' || Array.isArray(data)) continue;
      if(typeof data.color==='string' && /^#[0-9a-f]{6}$/i.test(data.color)) {
        m.color.set(data.color);
        applied=true;
      }
      if(key==='gold'&&m.userData.chipsMaps?.bakedReflectionMap&&typeof data.bakedToneMapped==='boolean'){
        m.userData.bakedToneMapped=data.bakedToneMapped;
        m.toneMapped=m.emissiveMap?data.bakedToneMapped:true;
        m.needsUpdate=true;
        applied=true;
      }
      for(const [field,,min,max] of MATERIAL_FIELDS) {
        if(!own(data,field) || !Number.isFinite(data[field])) continue;

        const value=THREE.MathUtils.clamp(data[field],min,max);
        if(field==='bakedIntensity'){
          if(key==='gold'&&m.userData.chipsMaps?.bakedReflectionMap){
            m.emissiveIntensity=value;
            applied=true;
          }
        } else if(field==='rotationY') {
          if(m.envMap && m.envMapRotation) {
            m.envMapRotation.y=THREE.MathUtils.degToRad(value);
            applied=true;
          }
        } else if(Number.isFinite(m[field])) {
          // PhysicalMaterial-Setter aktualisieren Shader bei 0/ >0 automatisch.
          m[field]=value;
          applied=true;
        }
      }
    }
    return applied;
  }
  let resetValues=factory;
  return {entries,capture,apply,
    saveResetPoint(){resetValues=capture();},
    reset(){apply(resetValues);},
    exportJSON(){return JSON.stringify(capture(),null,2)+'\n';}
  };
}

export async function loadMaterialSettings(url,store,{fetcher=globalThis.fetch,timeoutMs=5000,signal}={}) {
  const controller=new AbortController();
  const abort=()=>controller.abort();
  if(signal?.aborted) abort();
  else signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,timeoutMs);
  try {
    const requestUrl=new URL(url,globalThis.location?.href);
    requestUrl.searchParams.set('_v',String(Date.now()));
    const response=await fetcher(requestUrl.href,{
      cache:'no-store',signal:controller.signal,headers:{Accept:'application/json'},
    });
    if(!response.ok) throw new Error('HTTP '+response.status);
    const data=await response.json();
    if(controller.signal.aborted) return false;
    if(!store.apply(data)) throw new Error('Keine gültigen Materialwerte.');
    store.saveResetPoint();
    console.info('[WebGL] Externe Materialien geladen:',url);
    return true;
  } catch(error) {
    if(!signal?.aborted) console.warn('[WebGL] materials.json nicht geladen; verwende die Materialwerte aus main.js.',error);
    return false;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort',abort);
  }
}

export function addMaterialGUI(gui,store,requestRender,{copy,source='main.js'}={}) {
  if(!store.entries.length) return null;
  const folder=gui.addFolder('Materialien (global)');
  const status={source};
  folder.add(status,'source').name('Material-Quelle').disable();
  const bindings=[];
  const update=()=>{
    const values=store.capture();
    for(const {data,key,field,controller} of bindings) {
      data[field]=values[key][field];
      controller.updateDisplay();
    }
  };
  for(const {key,label} of store.entries) {
    const sub=folder.addFolder(label);
    const data=store.capture()[key];
    const change=(field,value)=>{
      store.apply({[key]:{[field]:value}});
      requestRender();
    };
    const bind=(controller,field,label)=>{
      controller.name(label).onChange(v=>change(field,v));
      bindings.push({data,key,field,controller});
    };
    bind(sub.addColor(data,'color'),'color',key==='plastik'?'Farbton (Textur)':'Farbe');
    for(const [field,label,min,max,step] of MATERIAL_FIELDS) {
      if(!own(data,field)) continue;
      bind(sub.add(data,field,min,max,step),field,field==='envMapIntensity'&&key==='gold'?'JPG / Spiegelungsstärke':label);
    }
    if(own(data,'bakedToneMapped'))bind(sub.add(data,'bakedToneMapped'),'bakedToneMapped','Baked Map / Tone Mapping');
    const actions={copy(){copy?.(JSON.stringify(store.capture()[key],null,2));}};
    sub.add(actions,'copy').name('Material als JSON kopieren');
    sub.close();
  }
  const actions={
    copy(){copy?.(store.exportJSON());},
    download(){downloadKeyframesJSON(store.exportJSON(),'materials.json');},
    reset(){store.reset();update();requestRender();},
  };
  folder.add(actions,'copy').name('Alle Materialien als JSON kopieren');
  folder.add(actions,'download').name('materials.json herunterladen');
  folder.add(actions,'reset').name('Materialien zurücksetzen');
  folder.close();
  return folder;
}

const same = (a,b) => Array.isArray(a) && Array.isArray(b)
  ? a.length===b.length && a.every((v,i)=>v===b[i]) : a===b;

// Migration älterer vollständiger Keyframes: unveränderte Folgewerten werden
// vererbbar, ohne die vorhandene Darstellung zu verändern. Explizite neue
// Keyframes werden auch dann behalten, wenn der Wert dem Vorgänger entspricht.
export function createKeyframeStore(config,defaults={}) {
  const initial = normalizeKeyframes(config,defaults);
  const patches = {};
  let previous = null;
  for (const [section, variants] of Object.entries(initial)) {
    patches[section] = {};
    for (const profile of PROFILES) {
      const frame=variants[profile], input=config[section]?.[profile];
      const sparse=input?.inheritPrevious === true;
      const patch={inheritPrevious:true,easing:frame.easing};
      for (const key of CHANNELS) {
        patch[key]={easing:frame[key].easing};
        for (const field of fieldsFor(key)) {
          if (!previous || (sparse
            ? own(input?.[key],field)
            : !same(frame[key][field],previous[profile][key][field]))) {
            patch[key][field]=clone(frame[key][field]);
          }
        }
      }
      patches[section][profile]=patch;
    }
    previous=variants;
  }
  const factory=clone(patches), frames={};
  function refresh() { Object.assign(frames,normalizeKeyframes(patches,defaults)); }
  refresh();
  return {
    frames,
    patches,
    has(section,profile,key,field) {
      return own(patches[section][profile][key],field);
    },
    set(section,profile,key,field,value) {
      patches[section][profile][key][field]=clone(value);
      refresh();
    },
    clear(section,profile,key,field) {
      // Der erste Keyframe bleibt die eigenständige Basis jedes Profils.
      if (section===Object.keys(patches)[0]) return;
      delete patches[section][profile][key][field];
      refresh();
    },
    setEasing(section,profile,key,value) {
      const patch=patches[section][profile];
      if (key) patch[key].easing=value;
      else patch.easing=value;
      refresh();
    },
    snapshot(section,profile,key=null) {
      const frame=frames[section][profile];
      return clone(key ? frame[key] : {easing:frame.easing,camera:frame.camera});
    },
    paste(section,profile,snapshot,key=null) {
      const patch=patches[section][profile];
      // Kopierte sichtbare Werte werden am Ziel explizite Keyframes.
      if (key) patch[key]=clone(snapshot);
      else patches[section][profile]={inheritPrevious:true,...clone(snapshot)};
      refresh();
    },
    reset(section,profile) {
      patches[section][profile]=clone(factory[section][profile]);
      refresh();
    },
    exportJSON() {
      return JSON.stringify(patches,null,2)+'\n';
    },
    exportCode() {
      return 'export const KEYFRAMES = '+JSON.stringify(patches,null,2)+';\n';
    },
  };
}

const mix = THREE.MathUtils.lerp;
const mixVec = (a,b,t) => a.map((v,i) => mix(v,b[i],t));

// Gradwerte numerisch interpolieren: dadurch sind auch 360°+ absichtlich möglich.
export function interpolateFrame(a,b,t) {
  const f = THREE.MathUtils.clamp(t,0,1);
  const c = channelFactor(b.camera,b,f);
  const out = {
    easing: b.easing,
    camera: {
      position: mixVec(a.camera.position,b.camera.position,c),
      target: mixVec(a.camera.target,b.camera.target,c),
      fov: mix(a.camera.fov,b.camera.fov,c),
      easing: b.camera.easing,
    },
  };
  for (const key of OBJECTS) {
    const u = channelFactor(b[key],b,f);
    out[key] = {
      position: mixVec(a[key].position,b[key].position,u),
      rotation: mixVec(a[key].rotation,b[key].rotation,u),
      scale: mixVec(a[key].scale,b[key].scale,u),
      easing: b[key].easing,
    };
  }
  const g=channelFactor(b.ground,b,f);
  const ag=a.ground, bg=b.ground;
  out.ground={
    enabled: g<=0 ? ag.enabled : g>=1 ? bg.enabled : ag.enabled || bg.enabled,
    position: mixVec(ag.position,bg.position,g),
    opacity: g<=0 ? ag.opacity : g>=1 ? bg.opacity :
      mix(ag.enabled?ag.opacity:0,bg.enabled?bg.opacity:0,g),
    radius: mix(ag.radius,bg.radius,g),
    easing:bg.easing,
  };
  const k=channelFactor(b.background,b,f);
  const from=a.background,to=b.background;
  out.background={
    type:k<0.5 ? from.type : to.type,
    strength:mix(from.strength,to.strength,k),
    light:mix(from.light,to.light,k),
    dark:mix(from.dark,to.dark,k),
    centerX:mix(from.centerX,to.centerX,k),
    centerY:mix(from.centerY,to.centerY,k),
    size:mix(from.size,to.size,k),
    easing:to.easing,
    // Die Gradienten-Typen werden weich überblendet, nicht abrupt gewechselt.
    blend:Object.fromEntries(gradientTypes.map(type=>[type,
      mix(from.type===type?from.strength:0,to.type===type?to.strength:0,k)])),
  };
  const q=channelFactor(b.cursor,b,f);
  const ac=a.cursor,bc=b.cursor;
  const mixAngle=key=>q<=0 ? ac[key] : q>=1 ? bc[key] :
    mix(ac.enabled?ac[key]:0,bc.enabled?bc[key]:0,q);
  out.cursor={
    enabled:q<=0 ? ac.enabled : q>=1 ? bc.enabled : ac.enabled || bc.enabled,
    pitch:mixAngle('pitch'), yaw:mixAngle('yaw'), roll:mixAngle('roll'),
    damping:mix(ac.damping,bc.damping,q), easing:bc.easing,
  };
  return out;
}

export function sampleFrame(frames, anchors, scrollY, profile) {
  const keys = Object.keys(frames);
  if (!anchors.length) return frames[keys[0]][profile];
  if (scrollY <= anchors[0].y) return frames[anchors[0].key][profile];
  for (let i=1;i<anchors.length;i++) {
    const left=anchors[i-1], right=anchors[i];
    if (scrollY < right.y) {
      return interpolateFrame(frames[left.key][profile], frames[right.key][profile],
        (scrollY-left.y)/Math.max(1,right.y-left.y));
    }
  }
  return frames[anchors.at(-1).key][profile];
}

// Kamera und Objekte verwenden eigene lokale Koordinaten.
// Der exportierte GLB-Drehpunkt jeder Gruppe wird beibehalten.
export function createMotionGroup(parent, objects, name, pivot = objects[0].position) {
  const group = new THREE.Group();
  group.name = name;
  group.position.copy(pivot);
  parent.add(group);
  parent.updateWorldMatrix(true,true);
  for (const object of objects) group.attach(object);
  return group;
}

// Adaptiver orthografischer Schattenbereich für das feste Hauptlicht.
// Pro Mesh werden einmal acht lokale Bounding-Box-Ecken vorbereitet. Während
// der Animation transformieren wir nur diese Punkte, keine einzelnen Vertices.
// Der empfangende 200x200-Boden selbst wird NICHT in den XY-Bereich aufgenommen:
// bei DirectionalLight haben Schattenprojektionen dieselben Lichtkoordinaten.
export function createShadowFitter({
  model, light, ground=null, range=4, minRange=1, margin=0.25,
  rangeStep=0.25, shrinkThreshold=0.75,
}) {
  if (!light?.isDirectionalLight || !light.shadow?.camera?.isOrthographicCamera) {
    throw new Error('Adaptive Schattenkamera benötigt ein DirectionalLight.');
  }
  const camera=light.shadow.camera;
  model.updateWorldMatrix(true,true);
  light.updateWorldMatrix(true,false);
  light.target.updateWorldMatrix(true,false);
  const basePosition=light.getWorldPosition(new THREE.Vector3());
  const target=light.target.getWorldPosition(new THREE.Vector3());
  const direction=target.clone().sub(basePosition);
  if (direction.lengthSq()<1e-10) throw new Error('Lichtposition und Lichtziel sind identisch.');
  direction.normalize();
  // Referenz-Pose bleibt während der Animation fest. Auch bei einer nötigen
  // Verlängerung des Lichtabstands wird die Lichtrichtung nicht verändert.
  const referenceView=new THREE.Matrix4().lookAt(basePosition,target,camera.up)
    .setPosition(basePosition).invert();
  const records=[];
  model.traverse(mesh=>{
    if (!mesh.isMesh || !mesh.geometry) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const box=mesh.geometry.boundingBox;
    if (!box || box.isEmpty()) return;
    const corners=[];
    for (const x of [box.min.x,box.max.x]) {
      for (const y of [box.min.y,box.max.y]) {
        for (const z of [box.min.z,box.max.z]) corners.push(new THREE.Vector3(x,y,z));
      }
    }
    records.push({mesh,corners});
  });
  const world=new THREE.Vector3(), local=new THREE.Vector3();
  const floorPosition=new THREE.Vector3(), movedLight=new THREE.Vector3();
  let half=Math.max(minRange,range);
  let lastShift=0;
  let lastProjection=null;
  const ceilStep=(value,step)=>Math.ceil(value/step)*step;
  const floorStep=(value,step)=>Math.floor(value/step)*step;
  const visible=mesh=>{
    for (let node=mesh;node;node=node.parent) if (!node.visible) return false;
    return true;
  };

  function update() {
    // Nach den aktuellen Keyframe-Transformationen, vor dem WebGL-Render.
    model.updateWorldMatrix(true,true);
    const floorActive=ground?.visible && ground.receiveShadow && Math.abs(direction.y)>1e-5;
    const floorY=floorActive ? ground.getWorldPosition(floorPosition).y : 0;
    let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
    let activeMeshes=0;
    for (const {mesh,corners} of records) {
      if (!mesh.castShadow || !visible(mesh)) continue;
      activeMeshes++;
      for (const corner of corners) {
        world.copy(corner).applyMatrix4(mesh.matrixWorld);
        local.copy(world).applyMatrix4(referenceView);
        minX=Math.min(minX,local.x);maxX=Math.max(maxX,local.x);
        minY=Math.min(minY,local.y);maxY=Math.max(maxY,local.y);
        minZ=Math.min(minZ,local.z);maxZ=Math.max(maxZ,local.z);
        if (floorActive) {
          // Entlang der Lichtstrahlen bis zur Bodenhöhe. In Lichtkoordinaten
          // ändert sich nur Z; der Boden benötigt also keine größere XY-Map.
          const distance=(floorY-world.y)/direction.y;
          if (distance>0) minZ=Math.min(minZ,local.z-distance);
        }
      }
    }
    if (!activeMeshes || !Number.isFinite(minX+minY+minZ+maxX+maxY+maxZ)) return false;

    const rawHalf=Math.max(maxX-minX,maxY-minY)/2;
    const mapPixels=Math.max(1,Math.min(light.shadow.mapSize.x,light.shadow.mapSize.y));
    // Reserve für PCF-Taps, NormalBias und Texel-Snapping. Der relative
    // Sicherheitsrand verhindert auch bei großen Skalierungen abgeschnittene Kanten.
    const filterPad=(2*rawHalf/mapPixels)*(Math.max(1,light.shadow.radius)+2);
    const pad=Math.max(margin,rawHalf*0.1,filterPad,Math.abs(light.shadow.normalBias)*2)+0.01;
    const required=Math.max(minRange,rawHalf+pad);
    if (required>half || required<half*shrinkThreshold) {
      half=ceilStep(required,rangeStep);
    }
    const texelX=2*half/Math.max(1,light.shadow.mapSize.x);
    const texelY=2*half/Math.max(1,light.shadow.mapSize.y);
    // Auf ganze Shadow-Map-Texel einrasten, damit der Schatten bei langsamen
    // Bewegungen weniger flimmert. Größe nur in Stufen / mit Hysterese ändern.
    const centerX=Math.round(((minX+maxX)/2)/texelX)*texelX;
    const centerY=Math.round(((minY+maxY)/2)/texelY)*texelY;

    // Tiefe an Geometrie und projizierten Bodenschatten anpassen. Falls ein
    // Keyframe die Skulptur hinter das ursprüngliche Licht bewegt, das Licht
    // ausschließlich entlang seiner Achse zurücksetzen, nicht umorientieren.
    const depthPad=Math.max(0.5,(maxZ-minZ)*0.05,Math.abs(light.shadow.normalBias)*2);
    const shift=Math.max(0,ceilStep(maxZ+depthPad+0.25,0.5));
    if (shift!==lastShift) {
      movedLight.copy(basePosition).addScaledVector(direction,-shift);
      if (light.parent) light.parent.worldToLocal(movedLight);
      light.position.copy(movedLight);
      light.updateWorldMatrix(true,false);
      lastShift=shift;
    }
    const near=Math.max(0.1,floorStep(shift-maxZ-depthPad,0.25));
    const far=Math.max(near+1,ceilStep(shift-minZ+depthPad,0.25));
    const projection=[centerX-half,centerX+half,centerY+half,centerY-half,near,far];
    const changed=!lastProjection || projection.some((v,i)=>v!==lastProjection[i]);
    if (changed) {
      [camera.left,camera.right,camera.top,camera.bottom,camera.near,camera.far]=projection;
      camera.updateProjectionMatrix();
      lastProjection=projection;
    }
    // Der Renderer aktualisiert anschließend die Shadow-Matrizen wie bisher.
    return changed;
  }
  return {
    update,
    get range(){return half;},
    get meshCount(){return records.length;},
  };
}

// CSS-Hintergrund: Basisfarbe bleibt im Oxygen-Designsystem. Nur transparente
// helle/dunkle Verläufe darüber werden animiert; kein zusätzlicher WebGL-Pass.
const rounded = value => String(Math.round(value*1000)/1000);
export function backgroundImage(config) {
  const layers=[];
  for (const type of gradientTypes) {
    const strength=config.blend?.[type] ?? (config.type===type ? config.strength : 0);
    if (strength<=0.0001) continue;
    const light=rounded(strength*config.light);
    const dark=rounded(strength*config.dark);
    const stops='rgba(255,255,255,'+light+') 0%, transparent 52%, rgba(0,0,0,'+dark+') 100%';
    if (type==='radial') {
      layers.push('radial-gradient(ellipse '+rounded(config.size)+'% '+rounded(config.size)+'% at '+
        rounded(config.centerX)+'% '+rounded(config.centerY)+'%, '+stops+')');
    } else {
      layers.push('linear-gradient('+(type==='vertical'?'180deg':'90deg')+', '+stops+')');
    }
  }
  return layers.join(', ') || 'none';
}

export function createCSSBackground(root) {
  // Vorhandenen leeren, direkten Oxygen-Div nutzen; ansonsten automatisch
  // einen eigenen Hintergrund erzeugen (auch im lokalen Vite-Test).
  const existing=[...root.children].find(el=>
    el.classList.contains('webgl-gradient') && el.childElementCount===0 &&
    !el.textContent.trim());
  const element=existing ?? document.createElement('div');
  const generated=!existing;
  const previousStyle=element.getAttribute('style');
  const previousIsolation=root.style.getPropertyValue('isolation');
  const previousPriority=root.style.getPropertyPriority('isolation');
  if (generated) {
    element.className='webgl-gradient webgl-generated-background';
    element.setAttribute('aria-hidden','true');
    root.prepend(element);
  }
  root.style.setProperty('isolation','isolate');
  Object.assign(element.style,{
    position:'fixed', inset:'0', width:'100%', height:'100%',
    margin:'0', padding:'0', zIndex:'-1', pointerEvents:'none',
    display:'block', visibility:'visible', opacity:'1',
    backgroundColor:'var(--ts26-bg, #f7f6f2)',
    backgroundImage:'none', backgroundRepeat:'no-repeat', backgroundSize:'cover',
    backgroundPosition:'center', border:'0',
  });
  let lastImage=null;
  return {
    element,
    apply(config) {
      const image=backgroundImage(config);
      if (image!==lastImage) {
        element.style.backgroundImage=image;
        lastImage=image;
      }
    },
    destroy() {
      if (generated) element.remove();
      else if (previousStyle===null) element.removeAttribute('style');
      else element.setAttribute('style',previousStyle);
      if (previousIsolation) root.style.setProperty('isolation',previousIsolation,previousPriority);
      else root.style.removeProperty('isolation');
    },
  };
}

export function applyStudioFrame(frame,ground,keyLight,background) {
  if (ground) {
    const settings=frame.ground;
    ground.position.fromArray(settings.position);
    ground.material.opacity=settings.opacity;
    ground.visible=settings.enabled && settings.opacity>0;
  }
  // Ein einziges Hauptlicht und eine Shadow Map bleiben gemeinsam in Benutzung.
  // Der Radius wirkt deshalb auch auf die Eigenschatten der Skulptur.
  if (keyLight?.shadow) keyLight.shadow.radius=frame.ground.radius;
  background?.apply(frame.background);
}

// Cursor-Offset getrennt von den eigentlichen Keyframes: Die Ausgangsrotation
// wird in jedem Frame neu gesetzt. Dadurch gibt es keine kumulative Rotation.
export function createCursorMotion() {
  const pointer=new THREE.Vector2();
  const angles=new THREE.Vector3(), target=new THREE.Vector3();
  const euler=new THREE.Euler(0,0,0,'YXZ');
  const cameraWorld=new THREE.Quaternion(), parentWorld=new THREE.Quaternion();
  const basis=new THREE.Quaternion(), inverse=new THREE.Quaternion();
  const offset=new THREE.Quaternion();
  const rad=THREE.MathUtils.degToRad;
  const clamp=THREE.MathUtils.clamp;
  const epsilon=0.0005; // Grad, danach exakt am Ziel und kein weiterer Renderframe

  function move(x,y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    const nx=clamp(x,-1,1), ny=clamp(y,-1,1);
    if (pointer.x===nx && pointer.y===ny) return false;
    pointer.set(nx,ny);
    return true;
  }
  const enabled=settings=>settings?.enabled &&
    (settings.pitch!==0 || settings.yaw!==0 || settings.roll!==0);

  function step(settings,dt,master,camera,reducedMotion=false) {
    if (reducedMotion) {
      // Nutzerpräferenz hat Vorrang; keine weitere Cursor-Animation.
      angles.set(0,0,0);
      return false;
    }
    if (enabled(settings)) {
      // Vertikale Bewegung: Neigung X; horizontal: Yaw Y und dezenter Roll Z.
      target.set(pointer.y*settings.pitch,pointer.x*settings.yaw,-pointer.x*settings.roll);
    } else target.set(0,0,0);
    const lambda=settings?.damping ?? 6;
    let pending=false;
    for (const axis of ['x','y','z']) {
      const current=THREE.MathUtils.damp(angles[axis],target[axis],lambda,dt);
      if (Math.abs(current-target[axis])<epsilon) angles[axis]=target[axis];
      else {angles[axis]=current;pending=true;}
    }
    if (angles.lengthSq()>0) {
      euler.set(rad(angles.x),rad(angles.y),rad(angles.z),'YXZ');
      offset.setFromEuler(euler);
      // Kameraachsen -> Welt -> lokaler Raum des Master-Elternobjekts.
      // So bleibt die Neigung auch bei stark gedrehten Scroll-Keyframes
      // visuell an den Bildschirmachsen ausgerichtet.
      camera.getWorldQuaternion(cameraWorld);
      if (master.parent) master.parent.getWorldQuaternion(parentWorld);
      else parentWorld.identity();
      basis.copy(parentWorld).invert().multiply(cameraWorld);
      inverse.copy(basis).invert();
      offset.premultiply(basis).multiply(inverse);
      master.quaternion.premultiply(offset).normalize();
    }
    return pending;
  }
  return {
    move,
    reset:()=>move(0,0),
    enabled,
    get active(){return angles.lengthSq()>0;},
    step,
  };
}

function applyFrame(frame,camera,objects,bases) {
  camera.position.fromArray(frame.camera.position);
  const target = new THREE.Vector3().fromArray(frame.camera.target);
  if (camera.position.distanceToSquared(target) > 0.000001) camera.lookAt(target);
  if (camera.fov !== frame.camera.fov) {
    camera.fov = frame.camera.fov;
    camera.updateProjectionMatrix();
  }
  for (const key of OBJECTS) {
    const object=objects[key], base=bases[key], pose=frame[key];
    const e = new THREE.Euler(...pose.rotation.map(THREE.MathUtils.degToRad), 'XYZ');
    object.position.copy(base.position).add(new THREE.Vector3().fromArray(pose.position));
    object.quaternion.copy(base.quaternion).multiply(new THREE.Quaternion().setFromEuler(e));
    object.scale.copy(base.scale).multiply(new THREE.Vector3().fromArray(pose.scale));
    // Vermeidet singuläre Normalmatrizen und Schatten bei Skalierung 0.
    object.visible=base.visible && pose.scale.every(value=>value>0);
  }
}

export function createScrollDirector({
  renderer, scene, camera, canvas, root, objects, keyframes,
  ground=null, keyLight=null, background=null, shadowFitter=null, defaults={cursor:{enabled:false}},
  keyframeSource='keyframes.js',
  materials={}, materialSettingsURL=null, materialSourceLabel='main.js', motionController=null,qualityController=null,
  debug = false, damping = 6, maxPixelRatio = 1.5,
  breakpoints = {mobile: 768, desktop: 1024},
}) {
  for (const key of OBJECTS) {
    if (!objects[key]?.isObject3D) throw new Error('Keyframe-Objekt fehlt: '+key);
  }
  const store = createKeyframeStore(keyframes,defaults);
  const frames = store.frames;
  const keys = Object.keys(frames);
  const bases = Object.fromEntries(OBJECTS.map(key => [key, {
    position:objects[key].position.clone(),
    quaternion:objects[key].quaternion.clone(),
    scale:objects[key].scale.clone(),
    visible:objects[key].visible,
  }]));
  const state = {
    mode:'Scroll',
    section:keys[0],
    profile:'Auto',
    preview:25,
  };

  let anchors=[], anchorElements=[], animationFrame=null, previousTime=0;
  let currentY=window.scrollY, targetY=window.scrollY;
  let gui=null, rebuildEditor=null, disposed=false;
  let detectedProfile=autoProfile();
  const cursorMotion=createCursorMotion();
  const motionPreference=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let reducedMotion=Boolean(motionPreference?.matches);
  let cursorSettings=frames[keys[0]][selectedProfile()].cursor;
  let cursorRect=null;
  const maxY = () => Math.max(0, (document.scrollingElement || document.documentElement).scrollHeight-window.innerHeight);
  const getY = () => THREE.MathUtils.clamp(window.scrollY,0,maxY());

  function autoProfile() {
    return window.innerWidth < breakpoints.mobile
      ? 'mobile' : window.innerWidth < breakpoints.desktop ? 'tablet' : 'desktop';
  }
  function selectedProfile() {
    return state.profile === 'Auto' ? autoProfile() : state.profile;
  }

  function findAnchors() {
    const labelled = [...root.querySelectorAll('[data-webgl-keyframe]')];
    const seen = new Set();
    let elements = labelled.filter(el => {
      const key=el.dataset.webglKeyframe;
      if (!frames[key] || seen.has(key)) {
        console.warn('[WebGL] Unbekannter oder doppelter Keyframe:',key);
        return false;
      }
      seen.add(key);
      return true;
    }).map(el => ({el,key:el.dataset.webglKeyframe}));

    // Optionaler Fallback für deine bereits vorhandenen webgl-anchor-Elemente.
    if (!labelled.length) {
      const existing = [...root.querySelectorAll('.webgl-anchor')];
      if (existing.length === keys.length) {
        elements = existing.map((el,i) => ({el,key:keys[i]}));
        console.info('[WebGL] Verwende webgl-anchor in DOM-Reihenfolge.');
      }
    }
    const missing = keys.filter(key => !elements.some(a => a.key === key));
    if (missing.length) console.warn('[WebGL] Fehlende Section-Attribute:', missing.join(', '));
    return elements;
  }

  function measureAnchors() {
    const y = window.scrollY, limit = maxY();
    anchors = anchorElements.map(({el,key}) => ({
      key, y:THREE.MathUtils.clamp(el.getBoundingClientRect().top + y,0,limit),
    })).sort((a,b) => a.y-b.y);
  }

  function previousSection(key) {
    const ordered=anchors.map(a=>a.key);
    const order=ordered.includes(key) ? ordered : keys;
    const i=order.indexOf(key);
    return i>0 ? order[i-1] : key;
  }

  function draw(time) {
    animationFrame=null;
    if (disposed) return;
    const dt=Math.max(0,Math.min((time-previousTime)/1000,0.1));
    previousTime=time;

    const profile=selectedProfile();
    let frame;
    if (state.mode === 'Keyframe') {
      frame=frames[state.section][profile];
    } else if (state.mode === 'Übergang') {
      const first=frames[previousSection(state.section)][profile];
      const last=frames[state.section][profile];
      frame=interpolateFrame(first,last,state.preview/100);
    } else {
      targetY=getY();
      currentY=damping>0 ? THREE.MathUtils.damp(currentY,targetY,damping,dt) : targetY;
      if (Math.abs(currentY-targetY)<0.3) currentY=targetY;
      frame=sampleFrame(frames,anchors,currentY,profile);
    }
    applyFrame(frame,camera,objects,bases);
    cursorSettings=frame.cursor;
    // Der Mixer verändert ausschließlich seine GLB-Objekte, die globale Rotation sitzt außerhalb davon.
    const anchorY=key=>anchors.find(a=>a.key===key)?.y ?? 0;
    const previewY=state.mode==='Keyframe' ? anchorY(state.section) : state.mode==='Übergang' ? THREE.MathUtils.lerp(anchorY(previousSection(state.section)),anchorY(state.section),state.preview/100) : currentY;
    const progress=maxY()>0 ? THREE.MathUtils.clamp(previewY/maxY(),0,1) : 0;
    const motionPending=motionController?.step(progress,dt,{reducedMotion,hidden:document.hidden}) ?? false;
    applyStudioFrame(frame,ground,keyLight,background);
    if (renderer.shadowMap?.enabled!==false && keyLight?.castShadow) shadowFitter?.update();
    const moving=(state.mode==='Scroll' && currentY!==targetY)||motionPending;
    qualityController?.beforeRender({time,moving});
    renderer.render(scene,camera);

    if ((state.mode==='Scroll' && currentY!==targetY) || motionPending) {
      animationFrame=requestAnimationFrame(draw);
    }
  }

  function requestRender() {
    if (disposed || animationFrame!==null) return;
    previousTime=performance.now();
    animationFrame=requestAnimationFrame(draw);
  }

  function onScroll() {
    targetY=getY();
    if (state.mode==='Scroll') requestRender();
  }

  function measureCursorArea() {
    cursorRect=canvas.getBoundingClientRect?.() ?? {
      left:0,top:0,width:canvas.clientWidth,height:canvas.clientHeight,
    };
  }

  function resetCursor() {
    const changed=cursorMotion.reset();
    if (changed && (cursorMotion.active || cursorMotion.enabled(cursorSettings))) requestRender();
  }

  function onPointerMove(event) {
    // Touch-Scrolling und Gesten bleiben vollständig unbeeinflusst.
    // Auf Hybridgeräten funktioniert eine angeschlossene Maus weiterhin.
    if (event.pointerType!=='mouse' || event.isPrimary===false || reducedMotion) return;
    if (event.target?.closest?.('.lil-gui')) {
      resetCursor();
      return;
    }
    const rect=cursorRect;
    if (!rect || rect.width<=0 || rect.height<=0) return;
    const x=(event.clientX-rect.left)/rect.width*2-1;
    const y=(event.clientY-rect.top)/rect.height*2-1;
    if (Math.abs(x)>1 || Math.abs(y)>1) {
      resetCursor();
      return;
    }
    if (cursorMotion.move(x,y) && (cursorMotion.enabled(cursorSettings) || cursorMotion.active)) requestRender();
  }

  function onPointerOut(event) {
    if (event.pointerType==='mouse' && !event.relatedTarget) resetCursor();
  }

  function onPointerCancel(event) {
    if (event.pointerType==='mouse') resetCursor();
  }

  function onVisibilityChange() {
    if (document.hidden) resetCursor();
    else requestRender();
  }

  function onMotionPreference(event) {
    reducedMotion=Boolean(event.matches);
    cursorMotion.reset();
    requestRender();
  }

  function resize() {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if (!w || !h) return;
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,maxPixelRatio));
    renderer.setSize(w,h,false);
    measureCursorArea();
    measureAnchors();
    currentY=targetY=getY();
    const profile=autoProfile();
    if (profile!==detectedProfile) {
      detectedProfile=profile;
      if (state.profile==='Auto') rebuildEditor?.();
    }
    requestRender();
  }

  function refreshLayout() {
    if (disposed) return;
    measureAnchors();
    measureCursorArea();
    targetY=getY();
    requestRender();
  }

  anchorElements=findAnchors();
  measureAnchors();

  const observer = new ResizeObserver(refreshLayout);
  observer.observe(root);
  for (const {el} of anchorElements) observer.observe(el);
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',resize,{passive:true});
  window.addEventListener('load',refreshLayout);
  window.addEventListener('pointermove',onPointerMove,{passive:true,capture:true});
  window.addEventListener('pointerout',onPointerOut,{passive:true});
  window.addEventListener('pointercancel',onPointerCancel,{passive:true});
  window.addEventListener('blur',resetCursor);
  document.addEventListener?.('visibilitychange',onVisibilityChange);
  if (motionPreference?.addEventListener) motionPreference.addEventListener('change',onMotionPreference);
  else motionPreference?.addListener?.(onMotionPreference);
  resize();

  // Optional: eine separate JSON-Datei für sämtliche globalen Materialien.
  // Kein Zugriff auf Keyframes, und kein kontinuierlicher Renderloop.
  const materialStore=createMaterialStore(materials);
  const materialAbort=new AbortController();
  const materialReady=materialSettingsURL && materialStore.entries.length
    ? loadMaterialSettings(materialSettingsURL,materialStore,{signal:materialAbort.signal}).then(loaded=>{
        if(loaded && !disposed) requestRender();
        return loaded?'materials.json':'main.js (Fallback)';
      })
    : Promise.resolve(materialSourceLabel);

  // lil-gui wird nur im Debug-Modus geladen.
  if (debug) {
    Promise.all([import('three/addons/libs/lil-gui.module.min.js'),materialReady]).then(([{GUI},materialSource]) => {
      if (disposed) return;
      gui = new GUI({title:'CHIPS · Kamera & Materialien',width:320});
      gui.domElement.style.zIndex='2147483000';
      let editor=null;

      const status = {viewport:autoProfile(), clipboard:'Leer',source:keyframeSource};
      let clipboard=null;
      let syncControls=[];
      let pasteButtons=[];
      const updateControls=()=>syncControls.forEach(sync=>sync());
      const updatePasteButtons=()=>pasteButtons.forEach(({controller,key})=>{
        if (clipboard && clipboard.key===key) controller.enable();
        else controller.disable();
      });
      const modeController = gui.add(state,'mode',['Scroll','Keyframe','Übergang']).name('Modus')
        .onChange(() => {
          if (state.mode==='Scroll') currentY=targetY=getY();
          requestRender();
        });

      gui.add(state,'section',keys).name('Section').onChange(() => {
        state.mode='Keyframe';
        modeController.updateDisplay();
        rebuildEditor();
        requestRender();
      });

      gui.add(state,'profile',['Auto',...PROFILES]).name('Responsive').onChange(() => {
        rebuildEditor();
        requestRender();
      });

      gui.add(status,'source').name('Keyframe-Quelle').disable();
      const viewportController=gui.add(status,'viewport').name('Aktiver Editor').disable();
      const clipboardController=gui.add(status,'clipboard').name('Zwischenablage').disable();

      function previewTransition() {
        state.mode='Übergang';
        modeController.updateDisplay();
        requestRender();
      }
      gui.add(state,'preview',0,100,1).name('Übergang %').onChange(previewTransition);

      function lockFrame() {
        state.mode='Keyframe';
        modeController.updateDisplay();
        requestRender();
      }

      function active() {
        return {section:state.section,profile:selectedProfile()};
      }

      function readField(key,field) {
        const {section,profile}=active();
        return frames[section][profile][key][field];
      }

      function writeField(key,field,value) {
        const {section,profile}=active();
        store.set(section,profile,key,field,value);
        updateControls();
        lockFrame();
      }

      function ownership(parent,key,field) {
        const {section,profile}=active();
        const value={own:store.has(section,profile,key,field)};
        const controller=parent.add(value,'own').name('Eigener Keyframe');
        if (section===keys[0]) controller.disable();
        controller.onChange(checked=>{
          const {section,profile}=active();
          if (checked) store.set(section,profile,key,field,readField(key,field));
          else store.clear(section,profile,key,field);
          updateControls();lockFrame();
        });
        syncControls.push(()=>{
          const {section,profile}=active();
          value.own=store.has(section,profile,key,field);
          controller.updateDisplay();
        });
      }

      function vector(parent,label,key,field,min,max,step) {
        const folder=parent.addFolder(label);
        ownership(folder,key,field);
        const value={};
        const controllers=[];
        ['X','Y','Z'].forEach((axis,i)=>{
          value[axis]=readField(key,field)[i];
          controllers.push(folder.add(value,axis,min,max,step).onChange(v=>{
            const next=[...readField(key,field)];
            next[i]=v;
            writeField(key,field,next);
          }));
        });
        if (field==='scale') {
          value.uniform=readField(key,field)[0];
          const uniform=folder.add(value,'uniform',min,max,step).name('Einheitlich (XYZ)')
            .onChange(v=>writeField(key,field,[v,v,v]));
          syncControls.push(()=>{
            const scale=readField(key,field);
            value.uniform=scale[0];
            uniform.updateDisplay();
            uniform.name(scale.every(v=>v===scale[0])?'Einheitlich (XYZ)':'Einheitlich setzen');
          });
        }
        syncControls.push(()=>{
          ['X','Y','Z'].forEach((axis,i)=>{value[axis]=readField(key,field)[i]});
          controllers.forEach(c=>c.updateDisplay());
        });
        return folder;
      }

      function scalar(parent,label,key,field,min,max,step) {
        const folder=parent.addFolder(label);
        ownership(folder,key,field);
        const value={number:readField(key,field)};
        const controller=folder.add(value,'number',min,max,step).name(label)
          .onChange(v=>writeField(key,field,v));
        syncControls.push(()=>{
          value.number=readField(key,field);
          controller.updateDisplay();
        });
        return folder;
      }

      function choice(parent,label,key,field,options=null) {
        const folder=parent.addFolder(label);
        ownership(folder,key,field);
        const value={value:readField(key,field)};
        const controller=(options ? folder.add(value,'value',options) : folder.add(value,'value'))
          .name(label).onChange(v=>writeField(key,field,v));
        syncControls.push(()=>{
          value.value=readField(key,field);
          controller.updateDisplay();
        });
        return folder;
      }

      function easing(parent,key=null) {
        const get=()=>{
          const {section,profile}=active();
          const frame=frames[section][profile];
          return key ? frame[key].easing : frame.easing;
        };
        const value={easing:get()};
        const controller=parent.add(value,'easing',key?CHANNEL_EASINGS:EASING_OPTIONS)
          .name(key?'Easing':'Easing global').onChange(v=>{
            const {section,profile}=active();
            store.setEasing(section,profile,key,v);
            updateControls();previewTransition();
          });
        syncControls.push(()=>{value.easing=get();controller.updateDisplay()});
      }

      function clipboardActions(parent,key=null) {
        const label=key ? ({camera:'Kamera',ground:'Boden',background:'Hintergrund',cursor:'Cursor'}[key] ?? key) : 'Keyframe';
        const actions={
          copy(){
            const {section,profile}=active();
            clipboard={key,value:store.snapshot(section,profile,key)};
            status.clipboard=section+' / '+profile+' / '+label;
            clipboardController.updateDisplay();
            updatePasteButtons();
          },
          paste(){
            if (!clipboard || clipboard.key!==key) return;
            const {section,profile}=active();
            store.paste(section,profile,clipboard.value,key);
            updateControls();lockFrame();
          },
        };
        parent.add(actions,'copy').name(label+' kopieren');
        const controller=parent.add(actions,'paste').name(label+' einfügen');
        pasteButtons.push({controller,key});
      }

      rebuildEditor = () => {
        editor?.destroy();
        syncControls=[];
        pasteButtons=[];
        const profile=selectedProfile();
        status.viewport=profile;
        viewportController.updateDisplay();

        editor=gui.addFolder(state.section+' · '+profile);
        clipboardActions(editor);
        easing(editor);

        const cam=editor.addFolder('Kamera');
        clipboardActions(cam,'camera');
        easing(cam,'camera');
        vector(cam,'Position','camera','position',-30,30,0.01);
        vector(cam,'Blickziel','camera','target',-20,20,0.01).close();
        scalar(cam,'FOV','camera','fov',10,110,1);

        for (const key of OBJECTS) {
          const label={gesamt:'Gesamtszene',chrom:'Chrom',stein:'Stein',plastik:'Kunststoff (Rot + Weiß)'}[key];
          const folder=editor.addFolder(label);
          clipboardActions(folder,key);
          easing(folder,key);
          vector(folder,'Position',key,'position',-15,15,0.01);
          vector(folder,'Rotation °',key,'rotation',-1080,1080,0.5);
          vector(folder,'Skalierung',key,'scale',0,5,0.01);
          folder.close();
        }
        updateControls();
        updatePasteButtons();
      };

      async function copy(text) {
        console.log(text);
        try {
          await navigator.clipboard.writeText(text);
          console.info('[WebGL] Daten kopiert.');
        } catch {
          console.info('[WebGL] Kopieren nicht erlaubt. Code aus Konsole kopieren.');
        }
      }
      const actions = {
        jump() {
          const anchor=anchors.find(a=>a.key===state.section);
          if (anchor) window.scrollTo({top:anchor.y,behavior:'smooth'});
        },
        copyCurrent() {
          const frame=frames[state.section][selectedProfile()];
          copy(JSON.stringify({easing:frame.easing,camera:frame.camera},null,2));
        },
        copyAll() { copy(store.exportCode()); },
        copyAllJSON() { copy(store.exportJSON()); },
        downloadJSON() { downloadKeyframesJSON(store.exportJSON()); },
        reset() {
          store.reset(state.section,selectedProfile());
          updateControls();lockFrame();
        },
      };
      gui.add(actions,'jump').name('Zum Abschnitt scrollen');
      gui.add(actions,'copyCurrent').name('Keyframe als JSON kopieren');
      gui.add(actions,'copyAll').name('Alle KEYFRAMES kopieren (JS)');
      gui.add(actions,'copyAllJSON').name('Alle Keyframes als JSON kopieren');
      gui.add(actions,'downloadJSON').name('keyframes.json herunterladen');
      gui.add(actions,'reset').name('Aktiven Keyframe zurücksetzen');
      rebuildEditor();
      addMaterialGUI(gui,materialStore,requestRender,{copy,source:materialSource});
      motionController?.addGUI(gui,requestRender,downloadKeyframesJSON);
      qualityController?.addGUI(gui,requestRender,downloadKeyframesJSON);
      requestRender();
    }).catch(error=>console.error('[WebGL] GUI konnte nicht geladen werden:',error));
  }

  return {
    frames,
    requestRender,
    refreshLayout,
    destroy() {
      disposed=true;
      materialAbort.abort();
      if (animationFrame!==null) cancelAnimationFrame(animationFrame);
      observer.disconnect();
      window.removeEventListener('scroll',onScroll);
      window.removeEventListener('resize',resize);
      window.removeEventListener('load',refreshLayout);
      window.removeEventListener('pointermove',onPointerMove,true);
      window.removeEventListener('pointerout',onPointerOut);
      window.removeEventListener('pointercancel',onPointerCancel);
      window.removeEventListener('blur',resetCursor);
      document.removeEventListener?.('visibilitychange',onVisibilityChange);
      if (motionPreference?.removeEventListener) motionPreference.removeEventListener('change',onMotionPreference);
      else motionPreference?.removeListener?.(onMotionPreference);
      gui?.destroy();
      background?.destroy?.();
      qualityController?.destroy();
    },
  };
}
