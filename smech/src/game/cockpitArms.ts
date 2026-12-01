import * as THREE from 'three';
import type { VehicleConfig } from './vehicles';
import type { WeaponId } from './types';
import {
  createBeveledBox,
  enhanceCurvedSurfaceMaterial,
  getBrushedMetalNormalTexture,
} from './saltlineVisuals';

export interface HardpointArm {
  root: THREE.Group;
  tip: THREE.Object3D;
  rotor?: THREE.Group;
  breech?: THREE.Group;
  indicator?: THREE.Mesh;
  coils?: THREE.Mesh[];
  updateCharge?: (charge: number, time: number) => void;
  setHeat?: (heat: number) => void;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** First-person hardpoints. Local forward is -Z, with the breech towards the pilot. */
export function makeHardpoint(id: WeaponId | null, cfg: VehicleConfig): HardpointArm {
  const root=new THREE.Group(), tip=new THREE.Object3D();
  root.name=`hardpoint:${id ?? 'empty'}`; root.add(tip);
  let rotor: THREE.Group | undefined;
  let breech: THREE.Group | undefined;
  let indicator: THREE.Mesh | undefined;
  let coils: THREE.Mesh[] | undefined;
  let updateCharge: ((charge: number, time: number) => void) | undefined;

  if(!id){root.visible=false;return {root,tip,rotor};}
  const normalMap = getBrushedMetalNormalTexture();
  const mat = (color: THREE.ColorRepresentation, metalness = 0.68, roughness = 0.36) =>
    enhanceCurvedSurfaceMaterial(
      new THREE.MeshStandardMaterial({
        color,
        metalness,
        roughness,
        normalMap,
        normalScale: new THREE.Vector2(0.22, 0.22),
      }),
      0.26,
    );
  const alloy=mat(cfg.armorColor, 0.70, 0.34), steel=mat(0x66747b, 0.82, 0.30), dark=mat(0x222c33, 0.75, 0.42), copper=mat(0xad633a, 0.85, 0.26), bone=mat(0xadc5c9, 0.62, 0.36);
  const lamp=new THREE.MeshStandardMaterial({color:cfg.accent,emissive:cfg.accent,emissiveIntensity:1.8,toneMapped:false});
  const ember=new THREE.MeshStandardMaterial({color:0xffb271,emissive:0xff5a18,emissiveIntensity:2.0,toneMapped:false});
  const mesh=(geo:THREE.BufferGeometry,m:THREE.Material,x:number,y:number,z:number,parent:THREE.Object3D=root)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);parent.add(o);return o};
  const box=(w:number,h:number,d:number,x:number,y:number,z:number,m:THREE.Material,parent:THREE.Object3D=root)=>mesh(createBeveledBox(w,h,d),m,x,y,z,parent);
  const tube=(r:number,end:number,len:number,x:number,y:number,z:number,m:THREE.Material,n=22,parent:THREE.Object3D=root)=>{const o=mesh(new THREE.CylinderGeometry(end,r,len,n),m,x,y,z,parent);o.rotation.x=-Math.PI/2;return o};
  const hoop=(r:number,t:number,z:number,m:THREE.Material,parent:THREE.Object3D=root)=>mesh(new THREE.TorusGeometry(r,t,10,24),m,0,0,z,parent);
  const rib=(z:number,parent:THREE.Object3D=root)=>box(.48,.046,.065,0,.206,z,dark,parent);
  const tipAt=(z:number,x=0,y=0)=>tip.position.set(x,y,z);
  // Armored forearm cradle + hydraulic recoil pistons below the canopy sill
  box(.42,.34,1.68,0,-.15,.44,dark);
  box(.46,.11,1.12,0,-.29,.34,steel);
  for(const sx of [-.21,.21]){
    tube(.038,.038,1.05,sx,-.04,.32,copper,10);
  }
  switch(id){
    case 'autocannon': {
      tube(.38,.31,1.02,0,0,-.08,alloy,18);
      box(.44,.16,.78,0,.22,-.04,dark);
      tube(.22,.22,.56,0,-.28,.08,copper,14);
      rotor=new THREE.Group();root.add(rotor);
      for(let i=0;i<6;i++){
        const a=i*2*Math.PI/6;
        tube(.072,.068,1.38,.162*Math.cos(a),.162*Math.sin(a),-1.15,steel,12,rotor);
      }
      for(const z of [-.66,-1.18,-1.64])tube(.235,.235,.085,0,0,z,dark,16,rotor);
      box(.34,.09,.58,0,.32,-.06,steel);
      indicator=box(.08,.026,.36,0,.372,-.06,lamp);
      tipAt(-1.85);break;
    }
    case 'cannon': {
      breech = new THREE.Group(); root.add(breech);
      box(.56,.42,1.2,0,0,-.14,alloy,breech);
      box(.46,.14,.86,0,-.24,-.06,dark,breech);
      for(const z of [.25,.05,-.15,-.35])rib(z,breech);
      tube(.26,.24,.36,0,0,-.78,dark,18,breech);
      tube(.21,.165,1.02,0,0,-1.08,steel,20,breech);
      tube(.24,.24,.34,0,0,-1.18,alloy,18,breech);
      const brake=box(.40,.33,.47,0,0,-1.65,dark,breech);
      for(const z of [-1.52,-1.69])box(.41,.045,.068,0,.13,z,steel,breech);
      for(const sx of [-.18,.18])tube(.052,.052,.78,sx,-.19,-.68,copper,10,breech);
      indicator=box(.075,.048,.54,-.21,.228,.02,lamp,breech);
      tipAt(brake.position.z-.245);
      updateCharge = (charge: number) => {
        const c = clamp01(charge);
        const cycle = Math.sin((1 - c) * Math.PI);
        breech!.position.z = cycle * 0.28;
        breech!.rotation.x = -cycle * 0.05;
        lamp.emissiveIntensity = c * 2.2;
        lamp.color.setRGB(c, c * 0.85, c * 0.35);
        lamp.emissive.copy(lamp.color);
      };
      break;
    }
    case 'scatter': {
      // Broad twin-row six-barrel breacher bank with brass shells & heat shroud
      box(.82,.38,.8,0,-.02,-.14,alloy);
      box(.74,.14,.62,0,-.23,-.52,dark);
      for(const y of [-.13,.13])for(const x of [-.26,0,.26]){
        tube(.142,.138,.94,x,y,-.80,dark,14);
        tube(.144,.152,.13,x,y,-1.22,copper,14);
      }
      for(const x of [-.23,0,.23])tube(.084,.084,.5,x,.23,-.05,copper,12);
      indicator=box(.18,.032,.34,0,.21,-.42,lamp);
      tipAt(-1.30);break;
    }
    case 'flame': {
      box(.52,.34,.68,0,-.02,.04,alloy);
      tube(.22,.155,1.33,0,0,-.60,dark,16);
      for(const x of [-.24,.24]){
        tube(.145,.145,.86,x,.045,-.06,copper,14);
        for(const z of [-.34,.21])tube(.156,.156,.085,x,.045,z,dark,14);
      }
      tube(.15,.29,.47,0,0,-1.36,copper,16);
      hoop(.24,.034,-1.51,ember);
      hoop(.29,.034,-1.59,dark);
      const pilot=mesh(new THREE.OctahedronGeometry(.13),ember,.15,.15,-1.59);pilot.scale.z=1.6;
      tipAt(-1.64);
      updateCharge = (charge: number) => {
        const c = clamp01(charge);
        ember.emissiveIntensity = c * 2.2;
        ember.emissive.copy(ember.color).multiplyScalar(c);
      };
      break;
    }
    case 'coil': case 'cryo': {
      const len=id==='coil'?2.12:1.85;
      box(.52,.36,.72,0,0,.02,alloy);
      tube(.135,.048,len,0,0,-len/2,bone,16);
      for(const x of [-.22,.22]) {
        box(.095,.23,1.52,x,0,-.65,alloy);
        box(.058,.028,1.16,x,.128,-.7,lamp);
      }
      for(let i=0;i<5;i++){
        const z=-.31-i*.30;
        hoop(.22-i*.018,.034,z,steel);
        hoop(.22-i*.018,.02,z-.057,lamp);
      }
      tipAt(-len);break;
    }
    case 'cryoball': {
      tube(.35,.35,.92,0,0,-.18,bone,18);
      tube(.25,.31,.72,0,0,-.91,alloy,18);
      indicator=hoop(.29,.046,-1.24,lamp);
      for(const x of [-.22,0,.22]){
        tube(.094,.094,.68,x,.28,-.19,lamp,12);
        for(const z of [.1,-.45])tube(.108,.108,.095,x,.28,z,steel,12);
      }
      tipAt(-1.30);
      updateCharge = (charge: number) => {
        const c = clamp01(charge);
        lamp.emissiveIntensity = c * 2.4;
        lamp.color.setHSL(0.55, 0.9, 0.48 * c);
        lamp.emissive.copy(lamp.color);
      };
      break;
    }
    case 'turret': {
      // Compact traverse-and-fire sentry pod, distinct from the gun barrels.
      box(.92,.44,1.02,0,-.02,-.16,alloy);
      tube(.36,.42,.34,0,.13,-.35,dark,12);
      for(const side of [-1,1]) {
        box(.22,.66,.76,side*.48,.03,-.29,steel);
        box(.12,.42,.68,side*.61,.02,-.31,dark);
        tube(.13,.13,.22,side*.53,.08,-.55,lamp,10);
        box(.08,.09,.34,side*.48,.29,-.25,lamp);
      }
      box(.62,.16,.66,0,.31,-.12,dark);
      tube(.21,.24,.38,0,-.07,-.65,dark,12);
      tube(.12,.10,1.18,0,-.07,-1.31,steel,12);
      tube(.18,.14,.28,0,-.07,-1.98,dark,10);
      hoop(.148,.028,-2.13,lamp);
      const optic=new THREE.Mesh(new THREE.SphereGeometry(.12,10,8),lamp);
      optic.position.set(0,.19,-.72);root.add(optic);
      for(const side of [-1,1]) {
        tube(.055,.055,.94,side*.27,-.28,-1.29,dark,8);
      }
      tipAt(-2.18);break;
    }
    case 'emp': {
      const electric=new THREE.MeshStandardMaterial({color:0x84e9ff,emissive:0x29bce8,emissiveIntensity:1.8});
      box(.58,.42,1.12,0,0,-.22,dark);tube(.13,.10,1.6,0,0,-.97,electric,10);
      for(const x of [-.23,.23]){box(.10,.23,1.55,x,0,-.92,alloy);box(.055,.025,1.22,x,.14,-.92,electric)}
      const hoopList: THREE.Mesh[] = [];
      for(const z of [-.65,-1.1,-1.5]) {
        const h = hoop(.25,.035,z,electric.clone());
        hoopList.push(h);
      }
      coils = hoopList;
      indicator = box(.055, .025, 1.22, 0, .24, -.92, electric);
      tipAt(-1.78);
      updateCharge = (charge: number) => {
        const c = clamp01(charge);
        hoopList.forEach((coil, idx) => {
          const segStart = idx / hoopList.length;
          const segEnd = (idx + 1) / hoopList.length;
          const cVal = clamp01((c - segStart) / (segEnd - segStart));
          const cMat = coil.material as THREE.MeshStandardMaterial;
          cMat.emissiveIntensity = cVal * 2.5;
          cMat.color.setRGB(0.05 + 0.45 * cVal, 0.3 + 0.6 * cVal, 0.5 + 0.5 * cVal);
          cMat.emissive.copy(cMat.color);
          coil.scale.setScalar(0.92 + 0.12 * cVal);
        });
        electric.emissiveIntensity = c * 2.2;
        electric.emissive.copy(electric.color).multiplyScalar(c);
      };
      break;
    }
  }
  const setHeat = (rawHeat: number) => {
    const h = Math.max(0, Math.min(1.25, rawHeat));
    if (h <= 0.15) {
      steel.emissiveIntensity = 0;
      return;
    }
    const t = Math.min(1, (h - 0.15) / 0.85);
    steel.emissive.setRGB(Math.pow(t, 0.85), Math.pow(t, 2.1) * 0.42, Math.pow(t, 3.6) * 0.08);
    steel.emissiveIntensity = t * 2.1;
  };
  return {root,tip,rotor,breech,indicator,coils,updateCharge,setHeat};
}

/** Fit to the *unzoomed* frustum so narrow screens retain a clear center lane. */
export function poseHardpoint(
  root: THREE.Group,
  index: number,
  aspect: number,
  fov: number,
  recoil: number,
  swayX = 0,
  swayY = 0,
  strideThump = 0,
  _charge = 1.0,
  _time = 0
) {
  const k = Math.tan((fov * Math.PI) / 360) / Math.tan((70 * Math.PI) / 360);
  const lateral = Math.min(aspect, 2.2);
  root.scale.setScalar(0.68 * k * Math.min(1, aspect / 0.95));
  root.position.set(
    (index ? 1 : -1) * 1.13 * lateral * k + swayX * 0.7,
    -1.42 * k + swayY * 0.7 + strideThump * 0.35 + recoil * 0.05,
    -2.48 + recoil * 0.35
  );
  root.rotation.x = recoil * 0.22 - swayY * 0.9 + strideThump * 0.15;
  root.rotation.y = swayX * 0.9 + (index ? -1 : 1) * recoil * 0.035;
  root.rotation.z = -swayX * 0.5 + (index ? 1 : -1) * recoil * 0.045;
}
