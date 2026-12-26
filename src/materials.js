import * as THREE from 'three';

// Physikalische Finish-Werte; die externe materials.json hat Vorrang.
export const DEFAULT_MATERIALS = {
  rot:{color:'#b6202e',metalness:0.06,roughness:0.28,envMapIntensity:1.2,aoMapIntensity:0.65,
    clearcoat:0.8,clearcoatRoughness:0.15,ior:1.5,specularIntensity:1,rotationY:0,surfaceColorMap:'',aoMap:''},
  weiss:{color:'#f0ede7',metalness:0.04,roughness:0.32,envMapIntensity:1.0,aoMapIntensity:0.65,
    clearcoat:0.5,clearcoatRoughness:0.22,ior:1.5,specularIntensity:1,rotationY:0,surfaceColorMap:'',aoMap:''},
  gold:{color:'#d9b795',metalness:1,roughness:0.22,envMapIntensity:0.55,aoMapIntensity:0,
    clearcoat:0,clearcoatRoughness:0,ior:1.5,specularIntensity:1,rotationY:0,surfaceColorMap:'',aoMap:'',
    bakedReflectionMap:'',bakedIntensity:0.9,bakedToneMapped:false,reflectionMap:'../textures/chrome.jpg'}
};
export const MESH_NAMES={rot:'Cylinder.2',weiss:'Cylinder.003',gold:'Sphere'};

// Match original glTF names: GLTFLoader sanitizes dots in node names.
export function findChipMesh(model,key) {
  const name=MESH_NAMES[key], normalized=name.replace(/\./g,'');
  const matches=[];
  model.traverse(o=>{if(o.isMesh&&(o.name===name||o.name===normalized||o.userData?.name===name))matches.push(o);});
  if(matches.length!==1)throw new Error('CHIPS: Mesh '+name+' nicht eindeutig gefunden.');
  return matches[0];
}

export async function makeChipsMaterials({model,environment,settings={},configurationURL,textureLoader=new THREE.TextureLoader()}) {
  const result={};
  for(const key of Object.keys(MESH_NAMES)) {
    const mesh=findChipMesh(model,key);
    const data={...DEFAULT_MATERIALS[key],...settings[key]};
    const m=new THREE.MeshPhysicalMaterial({name:'CHIPS '+key, envMap:environment, side:THREE.FrontSide});
    m.color.set(/^#[0-9a-f]{6}$/i.test(data.color)?data.color:DEFAULT_MATERIALS[key].color);
    const ranges={metalness:[0,1],roughness:[0,1],envMapIntensity:[0,4],aoMapIntensity:[0,1],
      clearcoat:[0,1],clearcoatRoughness:[0,1],ior:[1,2.333],specularIntensity:[0,1]};
    for(const [f,[min,max]] of Object.entries(ranges)){
      m[f]=THREE.MathUtils.clamp(Number.isFinite(data[f])?data[f]:DEFAULT_MATERIALS[key][f],min,max);
    }
    m.envMapRotation.y=THREE.MathUtils.degToRad(THREE.MathUtils.clamp(
      Number.isFinite(data.rotationY)?data.rotationY:0,-180,180));
    // Preserve external map paths in the material JSON exported from the GUI.
    m.userData.chipsMaps={surfaceColorMap:typeof data.surfaceColorMap==='string'?data.surfaceColorMap:'',aoMap:typeof data.aoMap==='string'?data.aoMap:''};
    const mapSlots=[['surfaceColorMap','map',true],['aoMap','aoMap',false]];
    if(key==='gold'){
      m.userData.chipsMaps.reflectionMap=typeof data.reflectionMap==='string'?data.reflectionMap:'';
      m.userData.chipsMaps.bakedReflectionMap=typeof data.bakedReflectionMap==='string'?data.bakedReflectionMap:'';
      m.userData.bakedToneMapped=typeof data.bakedToneMapped==='boolean'?data.bakedToneMapped:false;
      m.emissiveIntensity=THREE.MathUtils.clamp(Number.isFinite(data.bakedIntensity)?data.bakedIntensity:DEFAULT_MATERIALS.gold.bakedIntensity,0,2);
      // Schwarz bis zum erfolgreichen Laden: keine weiß leuchtende Kugel bei fehlender Map.
      m.emissive.set(0x000000);
      mapSlots.push(['bakedReflectionMap','emissiveMap',true]);
    }
    for(const [field,prop,srgb] of mapSlots){
      const path=m.userData.chipsMaps[field];
      if(!path)continue;
      try{
        const tex=await textureLoader.loadAsync(new URL(path,configurationURL).href);
        tex.flipY=false;
        tex.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;
        tex.channel=0; // Export enthält TEXCOORD_0 für alle drei sichtbaren Meshes.
        tex.needsUpdate=true;
        m[prop]=tex;
        if(field==='bakedReflectionMap'){
          // Die fertig gerenderte, UV-gebundene C4D-Map ist eine selbstleuchtende
          // Farb-Ebene. Die unveränderte PBR-Specular-Schicht reflektiert zusätzlich JPG.
          m.emissive.set(0xffffff);
          m.toneMapped=m.userData.bakedToneMapped;
        }
      }catch(error){console.warn('CHIPS: Textur fehlt ('+key+'/'+field+'). Nutze Materialfarbe:',path,error);}
    }
    mesh.material=m;result[key]=m;
  }
  // C4D Studio-Reflektor: riesiger, weiß-emissiver Export außerhalb der Chips.
  // Nur sichtbare Chips + Kugel bleiben aktiv; keine Geometrie wird entfernt.
  model.traverse(o=>{if(o.isMesh&&o.name==='Cylinder')o.visible=false;});
  return result;
}


// Wie im früheren Chrom-Setup: JPG-Equirectangular-Map als statische
// Umgebung nur für Gold. Kein Rendern der Chip-Geometrie als Reflection.
// Bei leerem/falschem Pfad bleibt die normale Studio-Reflection aktiv.
export async function loadGoldReflection({pmrem,material,configurationURL,textureLoader=new THREE.TextureLoader()}) {
  const path=material.userData.chipsMaps?.reflectionMap;
  if(!path)return null;
  let source;
  try {
    const url=new URL(path,configurationURL).href;
    source=await textureLoader.loadAsync(url);
    source.mapping=THREE.EquirectangularReflectionMapping;
    source.colorSpace=THREE.SRGBColorSpace;
    const target=pmrem.fromEquirectangular(source);
    material.envMap=target.texture;
    material.needsUpdate=true;
    console.info('[CHIPS] Gold-Reflection geladen:',url);
    return target;
  } catch(error) {
    console.warn('[CHIPS] Gold-Reflection nicht geladen:',path,'Studio-Fallback aktiv.',error);
    return null;
  } finally {source?.dispose();}
}
