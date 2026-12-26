import * as THREE from 'three';
import {findChipMesh} from './materials.js';

// Globaler Studio-Look, unabhängig von Kamera-Keyframes und GLB-Animation.
export const DEFAULT_STUDIO = {
  // Szene = Skulptur-Parent, nicht die THREE.Scene mit Kamera und Licht.
  sceneTransform:{position:[0,0,0],rotation:[0,0,0],scale:1},
  // Weltfeste, transparente Schattenfläche; auf Wunsch folgt sie der Translation.
  ground:{enabled:true,position:[0,-1.65,0],size:30,opacity:0.65,color:'#000000',followScene:false},
  shadows:{enabled:true,resolution:1024,intensity:0.65,radius:2.5,bias:-0.00015,normalBias:0.012,range:2.5},
  studio:{enabled:true,backgroundColor:'#777674',exposure:1.05,
    key:{color:'#fffaf6',intensity:1.2,position:[-4,6,5]},
    fill:{color:'#ffffff',intensity:0.45,position:[4,1,-2]},
    softboxes:[
      {enabled:true,color:'#ffffff',width:6,height:6,intensity:2.2,position:[-5,5,4]},
      {enabled:true,color:'#ffffff',width:3.0,height:6,intensity:1.4,position:[5,2,2]},
      {enabled:true,color:'#fffaf5',width:6,height:3.5,intensity:1.9,position:[0,6,-4]},
    ]},
};
const clamp=THREE.MathUtils.clamp;
const num=(v,d,min,max)=>clamp(Number.isFinite(v)?v:d,min,max);
const bool=(v,d)=>typeof v==='boolean'?v:d;
const color=(v,d)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:d;
const vec=(v,d)=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)?v.map(x=>clamp(x,-25,25)):[...d];
const choice=(v,allowed,d)=>allowed.includes(v)?v:d;
export function normalizeStudio(input={}) {
  const d=DEFAULT_STUDIO,h=input?.shadows??{},s=input?.studio??{},t=input?.sceneTransform??{},g=input?.ground??{};
  function light(v,b){return {color:color(v?.color,b.color),intensity:num(v?.intensity,b.intensity,0,8),position:vec(v?.position,b.position)};}
  return {
    sceneTransform:{position:vec(t.position,d.sceneTransform.position),
      rotation:Array.isArray(t.rotation)&&t.rotation.length===3&&t.rotation.every(Number.isFinite)
        ?t.rotation.map(v=>clamp(v,-360,360)):[...d.sceneTransform.rotation],
      scale:num(t.scale,d.sceneTransform.scale,0.05,5)},
    ground:{enabled:bool(g.enabled,d.ground.enabled),position:vec(g.position,d.ground.position),
      size:num(g.size,d.ground.size,1,200),opacity:num(g.opacity,d.ground.opacity,0,1),
      color:color(g.color,d.ground.color),followScene:bool(g.followScene,d.ground.followScene)},
    shadows:{enabled:bool(h.enabled,d.shadows.enabled),resolution:choice(h.resolution,[256,512,1024,2048,4096],1024),
      intensity:num(h.intensity,d.shadows.intensity,0,1),radius:num(h.radius,d.shadows.radius,0,6),
      bias:num(h.bias,d.shadows.bias,-0.01,0.01),normalBias:num(h.normalBias,d.shadows.normalBias,0,0.1),range:num(h.range,d.shadows.range,1,20)},
    studio:{enabled:bool(s.enabled,true),backgroundColor:color(s.backgroundColor,d.studio.backgroundColor),exposure:num(s.exposure,d.studio.exposure,0.2,3),
      key:light(s.key,d.studio.key),fill:light(s.fill,d.studio.fill),
      softboxes:d.studio.softboxes.map((b,i)=>{const a=s.softboxes?.[i];return{
        enabled:bool(a?.enabled,b.enabled),color:color(a?.color,b.color),
        width:num(a?.width,b.width,.25,15),height:num(a?.height,b.height,.25,15),
        intensity:num(a?.intensity,b.intensity,0,8),position:vec(a?.position,b.position)
      };})}
  };
}

export function createChipsStudio({renderer,scene,placement=null,settings={},
  createPMREM=()=>new THREE.PMREMGenerator(renderer)
}) {
  const options=normalizeStudio(settings);
  const studio=new THREE.Scene();
  const studioPMREM=createPMREM();
  let studioTarget=null,staticGoldTarget=null;
  let model=null,materials=null,meshes=[];
  let studioDirty=true,shadowDirty=true,lastPose=null;
  let lastStudio='',lastLight='',lastShadow='',lastTransform='',lastGround='',destroyed=false;
  const stats={reflection:'Statisch',shadowPasses:0};
  const key=new THREE.DirectionalLight(),fill=new THREE.DirectionalLight();
  scene.add(key,fill,key.target,fill.target);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.ShadowMaterial({
    color:0x000000,opacity:options.ground.opacity,transparent:true,depthWrite:false,toneMapped:false,
  }));
  ground.name='CHIPS Shadow Ground';
  ground.rotation.x=-Math.PI/2;
  ground.castShadow=false;scene.add(ground);
  const stageOffset=new THREE.Vector3();
  key.shadow.autoUpdate=false;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.type=THREE.PCFShadowMap;
  const cardGeometry=new THREE.PlaneGeometry(1,1);
  const cards=options.studio.softboxes.map(()=>{
    const card=new THREE.Mesh(cardGeometry,new THREE.MeshBasicMaterial({toneMapped:false,side:THREE.DoubleSide}));
    studio.add(card);return card;
  });

  function placeLight(light,config){
    light.color.set(config.color);light.intensity=config.intensity;
    light.position.fromArray(config.position);
    // Ein exakt im Ursprung liegendes Licht hätte keine Richtung.
    if(light.position.lengthSq()<1e-6)light.position.set(0,0,0.001);
  }
  function applyTransform(){
    const t=options.sceneTransform;
    stageOffset.fromArray(t.position);
    if(placement){
      placement.position.copy(stageOffset);
      placement.rotation.set(...t.rotation.map(THREE.MathUtils.degToRad));
      placement.scale.setScalar(t.scale);
      placement.updateMatrixWorld(true);
    }
    shadowDirty=true;
  }
  function applyGround(){
    const g=options.ground;
    ground.position.fromArray(g.position);
    if(g.followScene)ground.position.add(stageOffset);
    ground.scale.set(g.size,g.size,1);
    ground.material.color.set(g.color);
    ground.material.opacity=g.opacity;
    ground.visible=options.shadows.enabled&&g.enabled&&g.opacity>0;
    ground.receiveShadow=ground.visible;
    ground.updateMatrixWorld(true);
    shadowDirty=true;
  }
  function applyLights(){
    const s=options.studio;
    renderer.toneMappingExposure=s.exposure;
    placeLight(key,s.key);placeLight(fill,s.fill);
    // Licht und Shadow-Frustum bleiben auf die verschobene Skulptur ausgerichtet.
    for(const light of [key,fill]){
      light.position.add(stageOffset);light.target.position.copy(stageOffset);
      light.target.updateMatrixWorld(true);light.updateMatrixWorld(true);
    }
  }
  function applyCards(){
    const s=options.studio;
    studio.background=new THREE.Color(s.backgroundColor);
    cards.forEach((card,i)=>{
      const c=s.softboxes[i];card.visible=s.enabled&&c.enabled;
      card.scale.set(c.width,c.height,1);card.position.fromArray(c.position);
      if(card.position.lengthSq()<1e-6)card.position.set(0,0,0.001);
      card.lookAt(0,0,0);
      card.material.color.set(c.color).multiplyScalar(c.intensity);
    });
  }
  function assignEnv(material,texture){
    if(material&&material.envMap!==texture){material.envMap=texture;material.needsUpdate=true;}
  }
  function fallbackTexture(){return staticGoldTarget?.texture??studioTarget?.texture??null;}
  function useFallback(){assignEnv(materials?.gold,fallbackTexture());}
  function rebuildStudio(){
    applyCards();
    studio.updateMatrixWorld(true);
    const previous=studioTarget;
    studioTarget=studioPMREM.fromScene(studio,.035,.1,100,{size:256});
    scene.environment=studioTarget.texture;
    studio.environment=studioTarget.texture;
    assignEnv(materials?.rot,studioTarget.texture);
    assignEnv(materials?.weiss,studioTarget.texture);
    useFallback();
    previous?.dispose();
    studioDirty=false;
  }
  function applyShadows(){
    const h=options.shadows;
    renderer.shadowMap.enabled=h.enabled;
    key.castShadow=h.enabled;
    applyGround();
    for(const o of meshes){o.castShadow=h.enabled;o.receiveShadow=h.enabled;}
    const sh=key.shadow;
    if(sh.mapSize.x!==h.resolution){
      sh.map?.dispose();sh.map=null;
      sh.mapPass?.dispose();sh.mapPass=null;
      sh.mapSize.set(h.resolution,h.resolution);
    }
    const c=sh.camera;
    Object.assign(c,{left:-h.range,right:h.range,top:h.range,bottom:-h.range,near:.1,far:65});
    c.updateProjectionMatrix();
    sh.intensity=h.intensity;sh.radius=h.radius;sh.bias=h.bias;sh.normalBias=h.normalBias;
    shadowDirty=true;
  }
  function poseChanged(){
    model.updateWorldMatrix(true,true);
    const pose=meshes.flatMap(o=>o.matrixWorld.elements);
    if(lastPose&&pose.every((v,i)=>Math.abs(v-lastPose[i])<=1e-6))return false;
    lastPose=pose;return true;
  }
  // Statischer Studio-HDR-Pass nur bei Start oder bearbeiteter Softbox.
  applyTransform();applyLights();rebuildStudio();applyShadows();
  lastStudio=JSON.stringify([options.studio.enabled,options.studio.backgroundColor,options.studio.softboxes]);
  lastLight=JSON.stringify([options.studio.key,options.studio.fill,options.studio.exposure]);
  lastShadow=JSON.stringify(options.shadows);
  lastTransform=JSON.stringify(options.sceneTransform);
  lastGround=JSON.stringify(options.ground);

  function attach({model:source,materials:mat,staticGoldTarget:oldMap=null}){
    model=source;materials=mat;staticGoldTarget=oldMap;
    meshes=['rot','weiss','gold'].map(k=>findChipMesh(model,k));
    for(const o of meshes)o.material.shadowSide=THREE.DoubleSide;
    useFallback();
    stats.reflection=staticGoldTarget?'JPG (statisch)':'Studio (statisch)';
    applyShadows();shadowDirty=true;
  }
  function beforeRender(){
    if(destroyed||!materials)return;
    const s=options.studio,h=options.shadows;
    const transformSignature=JSON.stringify(options.sceneTransform);
    if(transformSignature!==lastTransform){
      applyTransform();applyLights();applyGround();lastTransform=transformSignature;
    }
    const groundSignature=JSON.stringify(options.ground);
    if(groundSignature!==lastGround){applyGround();lastGround=groundSignature;}
    const studioSignature=JSON.stringify([s.enabled,s.backgroundColor,s.softboxes]);
    if(studioSignature!==lastStudio){studioDirty=true;lastStudio=studioSignature;}
    const lightSignature=JSON.stringify([s.key,s.fill,s.exposure]);
    if(lightSignature!==lastLight){applyLights();shadowDirty=true;lastLight=lightSignature;}
    const shadowSignature=JSON.stringify(h);
    if(shadowSignature!==lastShadow){applyShadows();lastShadow=shadowSignature;}
    if(studioDirty)rebuildStudio();
    // Gold bleibt immer bei der JPG-Map, unabhängig von Bewegung oder alten
    // localReflections-Einträgen in studio.json. Keine Cubemap-Updates.
    if(h.enabled&&poseChanged())shadowDirty=true;
    if(h.enabled&&shadowDirty){
      renderer.shadowMap.needsUpdate=true;key.shadow.needsUpdate=true;
      stats.shadowPasses++;shadowDirty=false;
    }
  }
  function addGUI(gui,requestRender,download){
    const folder=gui.addFolder('Premium Studio (global)');
    const changed=()=>requestRender();
    const save={download(){download(JSON.stringify(options,null,2)+'\n','studio.json');}};
    const vectors=(parent,obj,field,min,max,step)=>{
      const f=parent.addFolder(field==='rotation'?'Rotation (Grad)':'Position XYZ');
      ['X','Y','Z'].forEach((label,i)=>f.add(obj[field],String(i),min,max,step).name(label).onChange(changed));
      return f;
    };
    const t=gui.addFolder('Szenenposition (global)');
    vectors(t,options.sceneTransform,'position',-25,25,.01);
    vectors(t,options.sceneTransform,'rotation',-360,360,.1);
    t.add(options.sceneTransform,'scale',.05,5,.01).name('Skalierung').onChange(changed);
    t.add({reset(){
      options.sceneTransform.position.splice(0,3,0,0,0);
      options.sceneTransform.rotation.splice(0,3,0,0,0);
      options.sceneTransform.scale=1;
      t.controllersRecursive().forEach(c=>c.updateDisplay());changed();
    }},'reset').name('Position zurücksetzen');
    t.add(save,'download').name('studio.json speichern');
    t.close();
    const g=folder.addFolder('Schattenfläche / Boden');
    g.add(options.ground,'enabled').name('Fläche aktiv').onChange(changed);
    g.add(options.ground,'followScene').name('Folgt Szenenposition').onChange(changed);
    vectors(g,options.ground,'position',-25,25,.01);
    g.add(options.ground,'size',1,200,.5).name('Flächengröße').onChange(changed);
    g.add(options.ground,'opacity',0,1,.01).name('Deckkraft').onChange(changed);
    g.addColor(options.ground,'color').name('Schattenfarbe').onChange(changed);
    g.close();
    folder.add(stats,'reflection').name('Gold-Reflection').disable();
    const h=folder.addFolder('Dynamic Shadows');
    h.add(options.shadows,'enabled').name('Aktiv').onChange(changed);
    h.add(options.shadows,'resolution',[256,512,1024,2048,4096]).name('Shadow-Auflösung').onChange(changed);
    h.add(options.shadows,'intensity',0,1,.01).name('Schattenintensität').onChange(changed);
    h.add(options.shadows,'radius',0,6,.1).name('Weichheit (PCF)').onChange(changed);
    h.add(options.shadows,'range',1,20,.1).name('Shadow-Bereich').onChange(changed);
    h.add(options.shadows,'bias',-.003,.003,.00001).name('Bias').onChange(changed);
    h.add(options.shadows,'normalBias',0,.1,.001).name('Normal Bias').onChange(changed);
    h.add(stats,'shadowPasses').name('Shadow-Updates').listen().disable();
    const s=folder.addFolder('Studio Lighting');
    s.add(options.studio,'enabled').name('Softboxen aktiv').onChange(changed);
    s.addColor(options.studio,'backgroundColor').name('Reflexions-Hintergrund').onFinishChange(changed);
    s.add(options.studio,'exposure',.2,3,.01).name('Exposure').onChange(changed);
    function positions(f,obj,finish=false){
      ['X','Y','Z'].forEach((label,i)=>{
        const c=f.add(obj.position,String(i),-12,12,.1).name(label);
        (finish?c.onFinishChange(changed):c.onChange(changed));
      });
    }
    for(const [key,label] of [['key','Hauptlicht'],['fill','Fülllicht']]){
      const f=s.addFolder(label),v=options.studio[key];
      f.addColor(v,'color').name('Farbe').onChange(changed);
      f.add(v,'intensity',0,8,.01).name('Stärke').onChange(changed);positions(f,v);
      f.close();
    }
    options.studio.softboxes.forEach((box,i)=>{
      const f=s.addFolder('Softbox '+(i+1));
      f.add(box,'enabled').name('Aktiv').onChange(changed);
      f.addColor(box,'color').name('Farbe').onFinishChange(changed);
      f.add(box,'intensity',0,8,.01).name('Stärke').onFinishChange(changed);
      f.add(box,'width',.25,15,.1).name('Breite').onFinishChange(changed);
      f.add(box,'height',.25,15,.1).name('Höhe').onFinishChange(changed);
      positions(f,box,true);f.close();
    });
    folder.add(save,'download').name('studio.json herunterladen');
    folder.close();
  }
  function destroy(){
    if(destroyed)return;destroyed=true;
    staticGoldTarget?.dispose();studioTarget?.dispose();
    studioPMREM.dispose();
    key.shadow.dispose();
    scene.remove(key,fill,key.target,fill.target,ground);ground.geometry.dispose();ground.material.dispose();cardGeometry.dispose();cards.forEach(c=>c.material.dispose());
  }
  return {options,stats,ground,attach,beforeRender,addGUI,destroy,get environment(){return studioTarget.texture;}};
}
