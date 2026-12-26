import fs from 'node:fs/promises';import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createChipsMotion} from './src/motion.js';import {KEYFRAMES} from './src/keyframes.js';import {normalizeKeyframes,sampleFrame} from './src/scroll-director.js';
const b=await fs.readFile(new URL('./public/models/chips.glb',import.meta.url));
const g=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
g.scene.getObjectByName('Cylinder').visible=false;
const group=new THREE.Group();group.add(g.scene);
const motion=createChipsMotion({model:g.scene,group,clips:g.animations});
const frames=normalizeKeyframes(KEYFRAMES), anchors=Object.keys(frames).map((key,i)=>({key,y:i/6}));
for(const [profile,aspect] of [['desktop',1920/1080],['tablet',800/1024],['mobile',390/844]]) {
 let maxX=0,maxY=0;const cam=new THREE.PerspectiveCamera(41,aspect,.05,100);
 for(let i=0;i<=100;i++){
   const p=i/100,f=sampleFrame(frames,anchors,p,profile).camera;motion.step(p,0);group.updateMatrixWorld(true);
   cam.position.fromArray(f.position);cam.lookAt(new THREE.Vector3().fromArray(f.target));cam.fov=f.fov;cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
   g.scene.traverse(o=>{if(o.isMesh&&o.visible){const a=o.geometry.attributes.position,v=new THREE.Vector3();for(let j=0;j<a.count;j++){v.fromBufferAttribute(a,j).applyMatrix4(o.matrixWorld).project(cam);maxX=Math.max(maxX,Math.abs(v.x));maxY=Math.max(maxY,Math.abs(v.y));}}});
 }
 console.log(profile,'max normalized x/y',maxX.toFixed(3),maxY.toFixed(3),'(clipping if >1)');
 if(maxX>1||maxY>1)process.exitCode=1;
}
