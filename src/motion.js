import * as THREE from 'three';

export const DEFAULT_MOTION = {
  groupRotation: {enabled:true, axis:'y', start:0, end:360},
  objectAnimation: {mode:'scroll', start:0, end:1, speed:1},
};
const clamp = THREE.MathUtils.clamp;
const finite=(v,f)=>Number.isFinite(v)?v:f;
export function normalizeMotion(data={}) {
  const r=data?.groupRotation??{}, a=data?.objectAnimation??{};
  return {
    groupRotation:{enabled:typeof r.enabled==='boolean'?r.enabled:true,
      axis:['x','y','z'].includes(r.axis)?r.axis:'y',
      start:clamp(finite(r.start,0),-3600,3600),end:clamp(finite(r.end,360),-3600,3600)},
    objectAnimation:{mode:['scroll','once','pingpong','off'].includes(a.mode)?a.mode:'scroll',
      start:clamp(finite(a.start,0),0,1),end:clamp(finite(a.end,1),0,1),
      speed:clamp(finite(a.speed,1),0.05,4)}
  };
}
export function createChipsMotion({model,group,clips,settings}) {
  const options=normalizeMotion(settings);
  const base=group.quaternion.clone();
  const axis=new THREE.Vector3(), q=new THREE.Quaternion();
  const mixer=new THREE.AnimationMixer(model);
  const duration=Math.max(0,...clips.map(c=>c.duration));
  const actions=clips.map(clip=>mixer.clipAction(clip).setLoop(THREE.LoopOnce,1));
  actions.forEach(action=>{action.clampWhenFinished=true;action.play();action.paused=true;});
  let elapsed=0, lastMode=null, lastProgress=NaN;
  function sample(progress) {
    for(const action of actions) {
      // Pausierte Actions behalten den expliziten Zeitwert. update(0) wertet
      // die exportierten Tracks aus, ohne Zeit weiterlaufen zu lassen.
      action.enabled=true;action.paused=true;
      action.time=clamp(progress,0,1)*action.getClip().duration;
    }
    mixer.update(0);
  }
  sample(0);
  function step(progress,dt,{reducedMotion=false,hidden=false}={}) {
    const p=clamp(progress,0,1), r=options.groupRotation, a=options.objectAnimation;
    axis.set(r.axis==='x'?1:0,r.axis==='y'?1:0,r.axis==='z'?1:0);
    group.quaternion.copy(base);
    if(r.enabled) group.quaternion.multiply(q.setFromAxisAngle(axis,THREE.MathUtils.degToRad(THREE.MathUtils.lerp(r.start,r.end,p))));
    if(lastMode!==a.mode){elapsed=0;lastProgress=NaN;lastMode=a.mode;}
    let phase=0, active=false;
    if(a.mode==='scroll') phase=p;
    else if(a.mode==='once'||a.mode==='pingpong'){
      if(!hidden&&!reducedMotion&&duration>0) elapsed+=Math.max(0,dt)*a.speed;
      let normalized=duration>0?elapsed/duration:0;
      if(a.mode==='once'){phase=clamp(normalized,0,1);active=normalized<1;}
      else {let cycle=normalized%2;phase=cycle<=1?cycle:2-cycle;active=true;}
      active=active&&!hidden&&!reducedMotion&&duration>0;
    }
    const value=a.mode==='off'?0:THREE.MathUtils.lerp(a.start,a.end,phase);
    if(!Number.isFinite(lastProgress)||Math.abs(lastProgress-value)>1e-8){sample(value);lastProgress=value;}
    return active;
  }
  function addGUI(gui,requestRender,download) {
    const folder=gui.addFolder('Globale Bewegung (unabhängig von Kamera)');
    const r=folder.addFolder('Gruppenrotation · gesamte Seitenhöhe');
    const changed=()=>requestRender();
    r.add(options.groupRotation,'enabled').name('Aktiv').onChange(changed);
    r.add(options.groupRotation,'axis',['x','y','z']).name('Achse').onChange(changed);
    r.add(options.groupRotation,'start',-1080,1080,1).name('Start °').onChange(changed);
    r.add(options.groupRotation,'end',-1080,1080,1).name('Ende °').onChange(changed);
    const a=folder.addFolder('C4D-Objektanimation');
    a.add(options.objectAnimation,'mode',{Scroll:'scroll','Einmal abspielen':'once',Pendel:'pingpong',Aus:'off'}).name('Modus').onChange(changed);
    a.add(options.objectAnimation,'start',0,1,0.01).name('Clip Start (0–1)').onChange(changed);
    a.add(options.objectAnimation,'end',0,1,0.01).name('Clip Ende (0–1)').onChange(changed);
    a.add(options.objectAnimation,'speed',0.05,4,0.05).name('Tempo (Zeitmodi)').onChange(changed);
    a.add({duration},'duration').name('GLB-Dauer (Sek.)').disable();
    a.add({restart(){elapsed=0;lastProgress=NaN;requestRender();}},'restart').name('Clip neu starten');
    folder.add({download(){download(JSON.stringify(options,null,2)+'\n','motion.json');}},'download').name('motion.json herunterladen');
    folder.close();
  }
  return {options,duration,sample,step,addGUI};
}
