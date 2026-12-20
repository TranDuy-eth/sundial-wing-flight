import * as THREE from '../vendor/three.module.min.js';
import { getTerrainHeight } from './world-terrain.js';

export function createAircraftRig(tex = {}) {
const {clamp,lerp}=THREE.MathUtils,group=new THREE.Group();
const {mats,chuteTex,rivetTex,roundelTex,annunTex,annunCtx,wetTex}=createAircraftAssets(tex);
const af=buildTwinRadialGullWingSeaplane(group,mats,roundelTex),cp=buildFramedBacklitCockpitDeck(group,mats,rivetTex,annunTex,wetTex);
const drops=createSupplyDropSystem(mats,chuteTex),smoke=createTouchdownSmokeSystem();
let gearDeploy=1,firstUp=true,clock=0,cockpitMode=false,gaugeT=0,wasGround=false,puffT=0;
const amber=new THREE.Color('#ff9642'),wepBlue=new THREE.Color('#5ec8ff');
function setCockpitView(isCockpit){cockpitMode=Boolean(isCockpit);af.pilG.visible=af.canG.visible=af.bowClipG.visible=!cockpitMode;cp.cockpitG.visible=cockpitMode;}
function triggerTouchdownSmoke(worldPos){
  const host=group.parent||group;
  if(worldPos){smoke.spawn(host,worldPos,4);return;}
  for(const s of [-1,1])smoke.spawn(host,new THREE.Vector3(s*.95,-.92,.35).applyMatrix4(group.matrixWorld),3);
}
function updateAircraftVisuals(fs={},ct={},dt=.016){
  const sdt=clamp(dt,.001,.1),thr=fs.throttle??.65,spd=fs.airspeed??fs.speedMs??((fs.speedKt??95)*.5144);
  const roll=ct.roll??fs.roll??0,pitch=ct.pitch??fs.pitch??0,yaw=ct.yaw??0,flaps=ct.flaps??(fs.flapsLevel?1:0);
  const wep=Boolean(ct.wep||fs.wep),tGear=fs.gearDown===false||ct.gear===false?0:1,spin=(15+thr*48+(wep?18:0))*sdt,fadeOp=cockpitMode?.08:.14;
  mats.bladeMat.opacity=thr>.22?fadeOp:lerp(1,fadeOp,thr/.22);mats.blurMat.opacity=clamp(.42+thr*.2,.42,.62);
  af.props.forEach((p,i)=>{p.bladesG.rotation.z+=(i?-1:1)*spin;});
  mats.exMat.color.lerpColors(amber,wepBlue,wep?.72:0);mats.exMat.opacity=.12+thr*.4+(wep?.25:0);mats.shockMat.opacity=wep?.52:thr*.1;
  for(const ex of af.exCones)ex.scale.set(1,.65+thr*.7+(wep?.48:0),1);
  for(const a of af.ailPiv)a.p.rotation.x=lerp(a.p.rotation.x,roll*a.s*.48,.25);
  for(const f of af.flpPiv)f.p.rotation.x=lerp(f.p.rotation.x,flaps*.55,.18);
  af.elevPiv.rotation.x=lerp(af.elevPiv.rotation.x,-pitch*.42,.25);for(const r of af.rudPiv)r.rotation.y=lerp(r.rotation.y,-yaw*.42,.25);
  gearDeploy=firstUp||(dt>=.05&&fs.gearDown===false)?(firstUp=false,tGear):lerp(gearDeploy,tGear,Math.min(1,sdt*4.5));
  for(const gp of af.gearPiv){gp.p.rotation[gp.a]=gp.r*(1-gearDeploy);gp.p.visible=gearDeploy>.08;}
  clock+=sdt;af.tailStrobe.visible=(clock%1.2)<.14;const ta=clamp((spd-24)/52,0,.52);
  for(const tr of af.trails){
    tr.mat.opacity=ta;const arr=tr.geo.attributes.position.array;
    for(let k=0;k<24;k++){const w=.095*(1-k/23),cx=tr.s*6.95+Math.sin(clock*9+k*.4)*k*.012,cy=1.12+Math.cos(clock*7+k*.35)*k*.01,cz=.18+k*(.42+spd*.008),i0=k*6;arr[i0]=cx-w;arr[i0+1]=cy;arr[i0+2]=cz;arr[i0+3]=cx+w;arr[i0+4]=cy;arr[i0+5]=cz;}
    tr.geo.attributes.position.needsUpdate=true;
  }
  const gy=getTerrainHeight(fs.x??0,fs.z??0),onWater=(fs.y??20)<2.2&&gy<=.45&&spd>5;af.wakeG.visible=onWater;
  if(onWater){mats.wakeMat.opacity=clamp((spd-5)/28,.15,.65);af.wakeG.scale.set(1,1,.8+.12*Math.sin(clock*14)+spd*.02);}
  const onGnd=Boolean(fs.onGround),lowFlare=!onGnd&&(fs.aglFt??99)<8&&spd>18;
  if((onGnd&&!wasGround)||((onGnd||lowFlare)&&spd>16&&(puffT+=sdt)>=.07)){puffT=0;triggerTouchdownSmoke();}
  wasGround=onGnd;smoke.update(group.parent||group,sdt);
  if(cockpitMode){
    if((gaugeT+=sdt)>=.032||firstUp){gaugeT=0;renderBacklitAviationGauges(cp.gaugeCtx,fs);cp.panelTex.needsUpdate=true;renderGlareshieldAnnun(annunCtx,gearDeploy>.6,flaps>0,true);annunTex.needsUpdate=true;}
    cp.thrL.rotation.x=cp.thrR.rotation.x=-.35+thr*.7;cp.yokeG.rotation.z=-roll*.42;
  }
}
function update(fs,dt,_t,isCockpit){if(typeof isCockpit==='boolean')setCockpitView(isCockpit);updateAircraftVisuals(fs,{},dt);}
const eye=new THREE.Vector3(0,1.24,-.52);
return {
  root:group,group,cockpitCamAnchor:eye,cockpitEyeOffset:eye,chaseCamIdealOffset:new THREE.Vector3(-3.4,3.65,13.6),
  nosePropGroup:af.props[0].propG,setCockpitView,updateAircraftVisuals,update,triggerTouchdownSmoke,
  spawnSupplyDrop:drops.spawnSupplyDrop,updateSupplyDrops:drops.updateSupplyDrops,triggerDropVisual:(p)=>drops.spawnSupplyDrop(group.parent,p),
};
}

function buildTwinRadialGullWingSeaplane(group,mats,roundelTex){
const {Group:G,Mesh:M,CylinderGeometry:Cyl,SphereGeometry:Sph,TorusGeometry:Tor,ConeGeometry:Con,CircleGeometry:Cir,PlaneGeometry:Pln,BufferGeometry:Buf,BufferAttribute:Attr,MeshBasicMaterial:Bas,MeshStandardMaterial:Std}=THREE;
const {ivoryMat:ivM,navyMat:nvM,vermilionMat:vmM,rescueMat:roM,whiteMat:whM,silverMat:svM,brassMat:brM,darkMat:dkM,bladeMat:blM,tireMat:trM,glassMat:glM,blurMat:buM,exMat:exM,shockMat:shM,wakeMat:wkM}=mats;
const PI=Math.PI,HPI=PI/2,PI2=PI*2,wg=makeWingGeo,cyl=(...a)=>new Cyl(...a),sph=(...a)=>new Sph(...a),tor=(...a)=>new Tor(...a),con=(...a)=>new Con(...a);
const add=(p,g,m,x=0,y=0,z=0,sh=false)=>{const o=new M(g,m);o.position.set(x,y,z);if(sh)o.castShadow=true;p.add(o);return o;};

const hullGeo=latheZ([[-2.78,.01],[-2.65,.26],[-2.45,.46],[-2.1,.62],[-1.5,.73],[-.8,.74],[-.1,.69],[.6,.58],[1.4,.44],[2.3,.28],[3.1,.15],[3.82,.01]],26),hp=hullGeo.attributes.position;
for(let i=0;i<hp.count;i++){const x=hp.getX(i),y=hp.getY(i),z=hp.getZ(i);if(y<-.14)hp.setY(i,y*.78+(z<.25?-.18*(1-Math.abs(x)*.85):.08));}
hullGeo.computeVertexNormals();

const fuseG=new G(),hullM=add(fuseG,hullGeo,ivM,0,.08,0,true);hullM.scale.set(.98,1.12,1);hullM.receiveShadow=true;
add(fuseG,latheZ([[-2.62,.18],[-2.2,.5],[-1.4,.67],[-.3,.67],[.8,.5],[1.9,.3],[3.15,.04]],20),nvM,0,-.09,0,true).scale.set(.99,.58,1);
add(fuseG,wg(1.85,.58,0,.3,.02),ivM,0,.82,-.18,true).rotation.z=HPI;
add(fuseG,tube([[0,.84,.45],[0,.66,1.7],[0,.32,3.25]],12,.052,8),vmM);

const bowClipG=new G();add(bowClipG,sph(.24,10,8),nvM,0,.06,-2.62).scale.set(1.1,.8,1.3);
add(bowClipG,cyl(.03,.03,.22,8),brM,0,.26,-2.42).rotation.x=.2;group.add(bowClipG);

const canG=new G();canG.position.set(0,.66,-.46);
add(canG,sph(.6,16,10,0,PI2,0,PI*.54),glM).scale.set(.88,.84,2.05);
for(const z of [-.52,-.05,.45])add(canG,tor(.51,.02,6,14,PI),brM,0,.02,z).scale.set(.9,.9,1);
add(canG,tube([[0,.14,-1.16],[0,.49,-.35],[0,.46,.55],[0,.18,1.12]],10,.018,6),brM);group.add(canG);

const pilG=new G();add(pilG,cyl(.21,.25,.44,10),dkM,0,.68,-.35);
add(pilG,tor(.17,.042,6,12),ivM,0,.89,-.35).rotation.x=HPI;add(pilG,sph(.15,10,8),brM,0,1.02,-.38);group.add(pilG);

const wingG=new G(),ailPiv=[],flpPiv=[],props=[],exCones=[],rudPiv=[],gearPiv=[];
const iwG=wg(1.88,2.15,.025,.13,.015),owG=wg(1.62,4.15,.02,.115,.015),tipG=wg(1.24,.72,.015,.1,.02),flpG=wg(.42,1.65,0,.09,.008),ailG=wg(.36,2.05,0,.09,.008);
const strG=wg(1.64,.22,.02,.118,.004),rndMat=new Std({map:roundelTex,roughness:.34,metalness:.12,polygonOffset:true,polygonOffsetFactor:-1});
const ponG=latheZ([[-1.45,.005],[-1.2,.14],[-.6,.25],[.2,.24],[.95,.15],[1.45,.015]],14),cowlG=latheZ([[-1.12,.34],[-1.12,.48],[-.82,.58],[-.25,.55],[.45,.41],[1.14,.04]],20);
const cylG=cyl(.072,.064,.24,8),headG=cyl(.082,.082,.07,8),bladeG=makeBladeGeo(.92);

add(group,wg(1.55,.95,0,.1,.012,true),nvM,0,.55,2.95,true).rotation.x=-.38;
add(group,wg(1.18,1.78,0,.1,.015,true),ivM,0,1.24,3.62,true).rotation.x=-.16;
add(group,wg(.95,.28,0,.105,.006,true),roM,0,1.88,3.74);
const rudP=new G();rudP.position.set(0,1.22,4.18);add(rudP,wg(.44,1.58,0,.09,.015,true),roM,0,0,.2).rotation.x=-.14;group.add(rudP);rudPiv.push(rudP);
add(group,wg(.98,3.56,0,.1,.012),ivM,0,.92,3.66,true);
const elevPiv=new G();elevPiv.position.set(0,.92,4.12);add(elevPiv,wg(.34,3.3,0,.09,.008),roM,0,0,.17);group.add(elevPiv);

for(const s of [-1,1]){
  add(fuseG,tube([[s*.5,.2,-2.25],[s*.71,.22,-.6],[s*.6,.2,.9],[s*.33,.16,2.3],[s*.09,.12,3.45]],16,.042,6),vmM);
  add(fuseG,tube([[s*.52,.27,-2.22],[s*.72,.29,-.6],[s*.61,.26,.9],[s*.34,.21,2.3]],14,.022,6),brM);
  const iw=add(wingG,iwG,ivM,s*1.12,1,-.15,true),ow=add(wingG,owG,roM,s*4.18,1.15,-.08,true);
  iw.rotation.z=s*.19;ow.rotation.z=s*-.025;iw.receiveShadow=ow.receiveShadow=true;
  add(wingG,tipG,whM,s*6.58,1.1,-.02,true).rotation.z=s*-.025;
  for(const sx of [3.22,3.58])add(wingG,strG,whM,s*sx,1.175-(sx-3.22)*.025,-.08).rotation.z=s*-.025;
  add(wingG,new Cir(.56,28),rndMat,s*5.05,1.24,-.08).rotation.set(-HPI,s*.025,0,'ZXY');
  for(const z of [-.52,.22]){add(wingG,cyl(.034,.034,2.15,8),brM,s*1.55,.48,z).rotation.z=s*-1.04;add(wingG,cyl(.03,.03,1.48,8),brM,s*4.15,.42,z);}
  add(wingG,ponG,ivM,s*4.15,-.28,-.12,true).scale.set(.92,.96,1);
  add(wingG,cyl(.22,.22,.16,12),roM,s*4.15,-.28,-.58).rotation.x=HPI;
  add(wingG,cyl(.024,.024,1.68,6),dkM,s*3.85,.42,-.12).rotation.z=s*-.38;
  const fp=new G(),ap=new G();fp.position.set(s*1.95,1.08,.78);fp.rotation.z=s*.18;ap.position.set(s*4.88,1.13,.74);ap.rotation.z=s*-.025;
  add(fp,flpG,roM,0,0,.2);add(ap,ailG,whM,0,0,.18);wingG.add(fp,ap);flpPiv.push({p:fp,s});ailPiv.push({p:ap,s});
  const nacG=new G();nacG.position.set(s*2.02,1.18,-.35);
  add(nacG,cowlG,svM,0,0,0,true);add(nacG,tor(.45,.065,8,18),roM,0,0,-1.04);
  add(nacG,cyl(.2,.22,.32,12),dkM,0,0,-.78).rotation.x=HPI;add(nacG,tor(.32,.038,8,16),brM,0,0,-.72);
  for(let c=0;c<9;c++){const cp=new G();cp.rotation.z=(c*PI2)/9;add(cp,cylG,dkM,0,.3,-.82);add(cp,headG,brM,0,.41,-.82);nacG.add(cp);}
  const propG=new G(),bladesG=new G();propG.position.set(0,0,-1.2);add(propG,latheZ([[-.38,.005],[-.26,.12],[.02,.24],[.05,.01]],14),brM);
  for(let b=0;b<3;b++){const bp=new G();bp.rotation.z=(b*PI2)/3;add(bp,bladeG,blM,0,.1,0);bladesG.add(bp);}
  propG.add(bladesG);add(propG,new Cir(1.06,24),buM,0,0,-.02);nacG.add(propG);props.push({propG,bladesG});
  const ex=add(nacG,con(.17,.85,10,1,true),exM,0,-.06,1.38);ex.rotation.x=HPI;exCones.push(ex);
  add(nacG,con(.09,.56,8,1,true),shM,0,-.06,1.24).rotation.x=HPI;group.add(nacG);
  const mgp=new G();mgp.position.set(s*.78,-.32,.35);
  add(mgp,cyl(.052,.042,.92,8),dkM,s*.16,-.44,0).rotation.z=s*.22;
  add(mgp,cyl(.26,.26,.18,12),trM,s*.28,-.86,0).rotation.z=HPI;group.add(mgp);gearPiv.push({p:mgp,a:'z',r:s*1.38});
}
group.add(fuseG,wingG);

const ngp=new G();ngp.position.set(0,-.38,-1.95);
add(ngp,cyl(.042,.038,.78,8),dkM,0,-.36,0);add(ngp,cyl(.2,.2,.14,12),trM,0,-.76,0).rotation.z=HPI;
group.add(ngp);gearPiv.push({p:ngp,a:'x',r:-1.45});

const mkStrobe=(c,x,y,z)=>{const h=new G();h.position.set(x,y,z);add(h,sph(.085,8,8),new Bas({color:c}));add(h,sph(.24,8,8),new Bas({color:c,transparent:true,opacity:.55,blending:THREE.AdditiveBlending,depthWrite:false}));group.add(h);return h;};
mkStrobe('#ff2b2b',-6.96,1.1,-.02);mkStrobe('#2dff6a',6.96,1.1,-.02);
const tailStrobe=mkStrobe('#ffffff',0,2.08,4.12),trails=[];
for(const s of [-1,1]){
  const pts=new Float32Array(144),cols=new Float32Array(144),idx=[];
  for(let i=0;i<24;i++){const f=Math.pow(1-i/23,1.5);for(let v=0;v<2;v++){const c=(i*2+v)*3;cols[c]=.85*f;cols[c+1]=.94*f;cols[c+2]=f;}if(i<23){const a=i*2,b=a+1,c=a+2,d=a+3;idx.push(a,b,c,b,d,c);}}
  const geo=new Buf();geo.setAttribute('position',new Attr(pts,3));geo.setAttribute('color',new Attr(cols,3));geo.setIndex(idx);
  const mat=new Bas({vertexColors:true,transparent:true,opacity:.42,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,depthWrite:false});
  group.add(new M(geo,mat));trails.push({geo,mat,s});
}
const wakeG=new G();wakeG.visible=false;
for(const s of [-1,1]){const w=add(wakeG,new Pln(.95,5.4),wkM,s*1.15,-.32,1.6);w.rotation.x=-HPI;w.rotation.z=s*-.22;}
group.add(wakeG);
return {fuseG,bowClipG,canG,pilG,props,exCones,ailPiv,flpPiv,elevPiv,rudPiv,gearPiv,tailStrobe,trails,wakeG};
}

function buildFramedBacklitCockpitDeck(group,mats,rivetTex,annunTex,wetTex){
const {Group:G,Mesh:M,BoxGeometry:Box,CylinderGeometry:Cyl,SphereGeometry:Sph,TorusGeometry:Tor,PlaneGeometry:Pln,CircleGeometry:Cir,MeshStandardMaterial:Std,MeshBasicMaterial:Bas}=THREE;
const cockpitG=new G();cockpitG.visible=false;
const add=(g,m,x=0,y=0,z=0)=>{const o=new M(g,m);o.position.set(x,y,z);cockpitG.add(o);return o;};
const cyl=(...a)=>new Cyl(...a),cnv=document.createElement('canvas');cnv.width=1024;cnv.height=256;
const gaugeCtx=cnv.getContext('2d');
renderBacklitAviationGauges(gaugeCtx,{speedKt:118,altitudeFt:1200,headingDeg:36,pitch:.02,roll:0,throttle:.72,fuelPct:86});
const panelTex=new THREE.CanvasTexture(cnv);panelTex.colorSpace=THREE.SRGBColorSpace;panelTex.needsUpdate=true;

const coamMat=new Std({color:'#334133',roughness:.54,metalness:.36,bumpMap:rivetTex,bumpScale:.01});
add(new Box(.78,.165,.04),coamMat,0,1.022,-1.062).rotation.x=-.1;
add(new Pln(.74,.15),new Std({map:panelTex,emissiveMap:panelTex,emissive:'#fff',emissiveIntensity:1.05,roughness:.32,metalness:.1}),0,1.022,-1.04).rotation.x=-.1;
add(new Box(.82,.022,.095),coamMat,0,1.112,-1.052).rotation.x=-.08;
add(new Pln(.46,.03),new Bas({map:annunTex}),0,1.113,-1.003).rotation.x=-.08;
add(cyl(.005,.005,.82,10),mats.brassMat,0,1.101,-1.004).rotation.z=Math.PI/2;
for(const gx of [-.285,-.1425,0,.1425,.285])add(new Tor(.056,.005,8,20),mats.brassMat,gx,1.022,-1.036).rotation.x=-.1;

add(new Box(.07,.06,.12),mats.darkMat,.415,.96,-.96);
const mkThr=(x,km)=>{const p=new G();p.position.set(.415+x,.985,-.96);const s=new M(cyl(.005,.005,.075,6),mats.brassMat),k=new M(new Sph(.014,8,8),km);s.position.y=.036;k.position.y=.074;p.add(s,k);cockpitG.add(p);return p;};
const thrL=mkThr(-.014,mats.vermilionMat),thrR=mkThr(.014,mats.brassMat);

const yokeG=new G();yokeG.position.set(0,.915,-.93);
const bar=new M(cyl(.011,.011,.14,8),mats.darkMat);bar.rotation.z=Math.PI/2;yokeG.add(bar);
for(const s of [-1,1]){const g=new M(cyl(.012,.012,.065,8),mats.brassMat);g.position.set(s*.072,.02,.01);g.rotation.x=-.25;yokeG.add(g);}
cockpitG.add(yokeG);

for(const s of [-1,1]){add(tube([[s*.405,1.08,-1.03],[s*.335,1.5,-.84]],8,.018,8),coamMat);add(tube([[s*.39,1.08,-1.02],[s*.322,1.5,-.832]],8,.006,6),mats.brassMat);}
add(tube([[-.35,1.5,-.84],[0,1.535,-.85],[.35,1.5,-.84]],10,.018,8),coamMat);
add(cyl(.042,.046,.052,12),coamMat,0,1.505,-.86);
add(new Cir(.032,16),new Bas({map:wetTex}),0,1.505,-.833);
add(new Tor(.034,.0045,6,16),mats.brassMat,0,1.505,-.833);
group.add(cockpitG);
return {cockpitG,gaugeCtx,panelTex,thrL,thrR,yokeG};
}

function renderGlareshieldAnnun(ctx,gear,flaps,ils){
ctx.fillStyle='#182019';ctx.fillRect(0,0,512,48);ctx.strokeStyle='#475749';ctx.lineWidth=2;ctx.strokeRect(2,2,508,44);
const items=[{x:10,w:156,lbl:'3 GREEN GEAR',on:gear,bg:'#0b3820',fg:'#4ade80'},{x:178,w:156,lbl:'FLAPS FULL',on:flaps,bg:'#0c3042',fg:'#38bdf8'},{x:346,w:156,lbl:'ILS LOC',on:ils,bg:'#3f2806',fg:'#fbbf24'}];
ctx.font='bold 18px monospace';ctx.textAlign='center';ctx.textBaseline='middle';
for(const it of items){ctx.fillStyle=it.on?it.bg:'#101511';ctx.fillRect(it.x,7,it.w,34);ctx.strokeStyle=it.on?it.fg:'#334136';ctx.lineWidth=2;ctx.strokeRect(it.x,7,it.w,34);ctx.fillStyle=it.on?it.fg:'#526356';ctx.fillText(it.lbl,it.x+it.w/2,25);}
}

function renderBacklitAviationGauges(ctx,fs={}){
const cy=128,r=92,PI=Math.PI,PI2=PI*2;
const rect=(c,x,y,w,h)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h);},arc=(x,y,rad,f)=>{ctx.beginPath();ctx.arc(x,y,rad,0,PI2);f?ctx.fill():ctx.stroke();};
const ln=(a,b,c,d)=>{ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.stroke();},txt=(c,t,x,y,sz=19)=>{ctx.fillStyle=c;ctx.font=`bold ${sz}px monospace`;ctx.fillText(t,x,y);},st=(c,w)=>{ctx.strokeStyle=c;ctx.lineWidth=w;};
rect('#1b221c',0,0,1024,256);st('#334035',3);ctx.strokeRect(4,4,1016,248);
const spd=Math.round(fs.speedKt??118),alt=Math.round(fs.altitudeFt??1200),hdg=Math.round(fs.headingDeg??36);
const pitch=fs.pitch??0,roll=fs.roll??0,thr=fs.throttle??.72,fuel=Math.round(fs.fuelPct??86),rpm=Math.round(35+thr*65+(fs.wep?12:0));
const dial=(cx,col,ang,top,bot,bCol='#f8fafc')=>{
  st(col,2.5);for(let t=0;t<12;t++){const a=(t/12)*PI2-PI/2;ln(cx+Math.cos(a)*(r-16),cy+Math.sin(a)*(r-16),cx+Math.cos(a)*(r-7),cy+Math.sin(a)*(r-7));}
  if(ang!==null){st(col,4);ln(cx,cy,cx+Math.cos(ang)*(r-18),cy+Math.sin(ang)*(r-18));}
  txt(col,top,cx,cy-24);txt(bCol,bot,cx,cy+44,22);
};
[118,315,512,709,906].forEach((cx,i)=>{
  ctx.fillStyle='#090e12';arc(cx,cy,r,true);st('#d4a348',4);arc(cx,cy,r,false);ctx.textAlign='center';
  if(i===0)dial(cx,'#5eead4',((Math.min(220,Math.max(0,spd))/220)*1.65-1.32)*PI,'AIRSPEED',`${spd} KT`);
  else if(i===1)dial(cx,'#fbbf24',(((alt%1000)/1000)*2-.5)*PI,'ALTITUDE',`${alt} FT`);
  else if(i===2){
    ctx.save();ctx.beginPath();ctx.arc(cx,cy,r-6,0,PI2);ctx.clip();ctx.translate(cx,cy);ctx.rotate(-roll);
    const pOff=Math.max(-55,Math.min(55,pitch*110));
    rect('#1b6ca8',-r,-r*2+pOff,r*2,r*2);rect('#73441f',-r,pOff,r*2,r*2);
    st('#f8fafc',2.5);ln(-r,pOff,r,pOff);for(const dy of [-30,-15,15,30])ln(-20,pOff+dy,20,pOff+dy);
    ctx.restore();st('#ffb830',4);
    ctx.beginPath();ctx.moveTo(cx-32,cy);ctx.lineTo(cx-10,cy);ctx.lineTo(cx,cy+8);ctx.lineTo(cx+10,cy);ctx.lineTo(cx+32,cy);ctx.stroke();
  }else if(i===3){
    dial(cx,'#93c5fd',null,'',`${String(hdg).padStart(3,'0')}°`);
    txt('#93c5fd','N',cx,cy-52,18);txt('#93c5fd','S',cx,cy+64,18);txt('#93c5fd','W',cx-58,cy+6,18);txt('#93c5fd','E',cx+58,cy+6,18);
    const a=((hdg*PI)/180)-PI/2;st('#f87171',4);ln(cx,cy,cx+Math.cos(a)*(r-24),cy+Math.sin(a)*(r-24));
  }else dial(cx,'#4ade80',((Math.min(120,rpm)/120)*1.5-1.25)*PI,`RPM ${rpm}%`,`FUEL ${fuel}%`,fuel<20?'#f87171':'#fbbf24');
  ctx.fillStyle='#f59e0b';arc(cx,cy,5,true);
});
}

function createAircraftAssets(tex){
const {CanvasTexture:CT,RepeatWrapping:RW,SRGBColorSpace:SRGB,MeshStandardMaterial:Std,MeshBasicMaterial:Bas,MeshPhysicalMaterial:Phy,AdditiveBlending:AB,DoubleSide:DS}=THREE;
const mk=(w,h,draw,srgb=false)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'));const t=new CT(c);if(srgb)t.colorSpace=SRGB;t.needsUpdate=true;return t;};
const rivetTex=mk(256,256,(x)=>{x.fillStyle='#808080';x.fillRect(0,0,256,256);x.strokeStyle='#626262';x.lineWidth=1.5;for(let i=0;i<=256;i+=64){x.beginPath();x.moveTo(i,0);x.lineTo(i,256);x.stroke();x.beginPath();x.moveTo(0,i);x.lineTo(256,i);x.stroke();}x.fillStyle='#b0b0b0';for(let p=0;p<256;p+=64)for(let k=8;k<256;k+=16){x.fillRect(p+3,k,2,2);x.fillRect(k,p+3,2,2);}});
rivetTex.wrapS=rivetTex.wrapT=RW;rivetTex.repeat.set(3,2);
const blurTex=mk(256,256,(x)=>{const g=x.createRadialGradient(128,128,10,128,128,124);g.addColorStop(0,'rgba(240,245,252,0)');g.addColorStop(.2,'rgba(235,242,250,.54)');g.addColorStop(.65,'rgba(218,226,238,.36)');g.addColorStop(.86,'rgba(246,210,115,.58)');g.addColorStop(1,'rgba(220,228,236,0)');x.fillStyle=g;x.fillRect(0,0,256,256);x.strokeStyle='rgba(245,205,100,.6)';x.lineWidth=5;x.beginPath();x.arc(128,128,114,0,Math.PI*2);x.stroke();});
const chuteTex=mk(256,64,(x)=>{for(let i=0;i<8;i++){x.fillStyle=i%2?'#faf3e3':'#ee4b2b';x.fillRect(i*32,0,32,64);}},true);
const roundelTex=mk(256,256,(x)=>{x.fillStyle='#18324f';x.beginPath();x.arc(128,128,120,0,Math.PI*2);x.fill();x.strokeStyle='#d8a648';x.lineWidth=14;x.beginPath();x.arc(128,128,106,0,Math.PI*2);x.stroke();x.fillStyle='#faf3e3';x.beginPath();x.arc(128,128,66,0,Math.PI*2);x.fill();x.fillStyle='#d8a648';x.beginPath();for(let i=0;i<8;i++){const a=(i*Math.PI)/4,r=i%2?22:58;x[i?'lineTo':'moveTo'](128+Math.cos(a)*r,128+Math.sin(a)*r);}x.closePath();x.fill();},true);
const wetTex=mk(128,128,(x)=>{x.fillStyle='#0c1b2a';x.fillRect(0,0,128,128);x.strokeStyle='#93c5fd';x.lineWidth=3;for(let i=0;i<8;i++){const a=(i*Math.PI)/4;x.beginPath();x.moveTo(64+Math.cos(a)*42,64+Math.sin(a)*42);x.lineTo(64+Math.cos(a)*56,64+Math.sin(a)*56);x.stroke();}x.fillStyle='#fbbf24';x.fillRect(62,10,4,24);x.fillStyle='#e0f2fe';x.font='bold 26px monospace';x.textAlign='center';x.fillText('036',64,72);},true);
const annC=document.createElement('canvas');annC.width=512;annC.height=48;const annunCtx=annC.getContext('2d');
renderGlareshieldAnnun(annunCtx,true,true,true);
const annunTex=new CT(annC);annunTex.colorSpace=SRGB;annunTex.needsUpdate=true;
const liv=tex?.livery||tex?.wingLivery||null;if(liv){liv.wrapS=liv.wrapT=RW;liv.colorSpace=SRGB;}
const rStd=(c,r=.36,m=.14,b=.01,ex={})=>new Std({color:c,roughness:r,metalness:m,envMapIntensity:1.25,...(b?{bumpMap:rivetTex,bumpScale:b}:{}),...ex});
const aBas=(c,op)=>new Bas({color:c,transparent:true,opacity:op,blending:AB,side:DS,depthWrite:false});
return {
  rivetTex,chuteTex,roundelTex,annunTex,annunCtx,wetTex,
  mats:{
    ivoryMat:rStd(liv?'#fcfaf4':'#faf3e3',.36,.14,.012,{map:liv,envMapIntensity:1.3}),
    navyMat:rStd('#18324f',.36,.14),vermilionMat:rStd('#dd4a32',.34,.14,.009),
    rescueMat:rStd('#ee4b2b',.36,.14,.01),whiteMat:rStd('#f8fafc',.34,.12,.006),
    silverMat:rStd('#dce4ee',.24,.82,.006,{envMapIntensity:1.55}),
    brassMat:rStd('#d8a648',.24,.84,0,{envMapIntensity:1.5}),darkMat:rStd('#252a33',.42,.72,0),
    bladeMat:rStd('#252a33',.42,.72,0,{transparent:true,opacity:1}),tireMat:new Std({color:'#17191e',roughness:.88,metalness:.06}),
    glassMat:new Phy({color:'#8ad0ea',roughness:.06,metalness:.08,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:1.8,transparent:true,opacity:.56}),
    blurMat:new Bas({map:blurTex,transparent:true,opacity:.48,side:DS,depthWrite:false}),
    exMat:aBas('#ff9642',.34),shockMat:aBas('#8ae2ff',0),wakeMat:aBas('#eaf6ff',.45),
  },
};
}

function createTouchdownSmokeSystem(){
const puffs=[],geo=new THREE.SphereGeometry(.42,8,6);
return {
spawn(scene,pos,n=3){if(!scene||!pos)return;for(let i=0;i<n;i++){const mat=new THREE.MeshBasicMaterial({color:'#f4f9ff',transparent:true,opacity:.58,depthWrite:false}),m=new THREE.Mesh(geo,mat);m.position.set(pos.x+(Math.random()-.5)*.6,pos.y+.15,pos.z+(Math.random()-.5)*.6);scene.add(m);puffs.push({m,mat,age:0,vx:(Math.random()-.5)*1.4,vy:.7+Math.random()*.9,vz:(Math.random()-.5)*1.4});}},
update(scene,dt){for(let i=puffs.length-1;i>=0;i--){const p=puffs[i];p.age+=dt;p.m.position.x+=p.vx*dt;p.m.position.y+=p.vy*dt;p.m.position.z+=p.vz*dt;const s=1+p.age*2.6;p.m.scale.set(s,s*.8,s);p.mat.opacity=Math.max(0,.58*(1-p.age/1.1));if(p.age>=1.1){if(scene)scene.remove(p.m);p.mat.dispose();puffs.splice(i,1);}}}
};
}

function createSupplyDropSystem(mats,chuteTex){
const {Group:G,Mesh:M,BoxGeometry:Box,SphereGeometry:Sph,BufferGeometry:Buf,Float32BufferAttribute:FAttr,LineSegments:LSeg,LineBasicMaterial:LMat,MeshStandardMaterial:Std,MeshBasicMaterial:Bas}=THREE;
const active=[],m=(g,mat,y=0)=>{const o=new M(g,mat);o.position.y=y;return o;};
const step=(d,dt)=>{
  d.age+=dt;
  if(!d.landed){
    d.vy=Math.max(-13.5,d.vy-9.8*dt);d.group.position.y+=d.vy*dt;d.group.rotation.z=Math.sin(d.age*2.8)*.12;
    const gy=Math.max(0,getTerrainHeight(d.group.position.x,d.group.position.z));
    if(d.group.position.y<=gy+.65){d.group.position.y=gy+.65;d.group.rotation.z=0;d.landed=true;d.chute.scale.set(1.2,.25,1.2);d.chute.position.y=1.1;}
  }
  if(d.smoke){const s=1+.18*Math.sin(d.age*4.5);d.smoke.scale.set(s,s*1.2,s);}
};
return {
  spawnSupplyDrop(scene,pos,initialAge=0){
    if(!scene||!pos)return null;
    const drop=new G();drop.position.set(pos.x,pos.y-1.5,pos.z);
    const chute=m(new Sph(2.6,16,8,0,Math.PI*2,0,Math.PI*.52),new Std({map:chuteTex,side:THREE.DoubleSide,roughness:.8}),3.8);
    const sm=m(new Sph(.95,10,8),new Bas({color:'#2dff9a',transparent:true,opacity:.42,blending:THREE.AdditiveBlending,depthWrite:false}),1.35);
    const sp=[];for(const [cx,cz] of [[-.68,-.68],[.68,-.68],[.68,.68],[-.68,.68]])sp.push(cx,.62,cz,cx*3.1,3.8,cz*3.1);
    const sg=new Buf();sg.setAttribute('position',new FAttr(sp,3));
    drop.add(m(new Box(1.6,1.3,1.6),new Std({color:'#d89b3c',roughness:.68})),m(new Box(1.66,1.36,.18),mats.darkMat),m(new Box(.18,1.36,1.66),mats.darkMat),chute,new LSeg(sg,new LMat({color:'#e5e0d5'})),m(new Sph(.38,8,8),new Bas({color:'#2dff9a'}),.85),sm);
    scene.add(drop);
    const e={group:drop,chute,smoke:sm,vy:-2.5,landed:false,age:0};
    if(initialAge>0){const n=Math.max(1,Math.ceil(initialAge/.1));for(let i=0;i<n;i++)step(e,initialAge/n);}
    active.push(e);return e;
  },
  updateSupplyDrops(scene,dt=.016){
    const sdt=THREE.MathUtils.clamp(dt,.001,.1);
    for(let i=active.length-1;i>=0;i--){const d=active[i];step(d,sdt);if(d.age>35&&scene){scene.remove(d.group);active.splice(i,1);}}
  },
};
}

function nacaShape(ch,cb=.02,mp=.4,th=.12,n=13){
const up=[],lo=[];
for(let i=0;i<=n;i++){
  const x=.5*(1-Math.cos((i/n)*Math.PI)),yt=5*th*(.2969*Math.sqrt(x)-.126*x-.3516*x*x+.2843*x*x*x-.1015*x*x*x*x);
  let yc=0,dyc=0;
  if(cb>0){const k=x<mp?mp:1-mp,d=cb/(k*k);yc=d*((x<mp?0:1-2*mp)+2*mp*x-x*x);dyc=2*d*(mp-x);}
  const a=Math.atan(dyc);up.push([(x-yt*Math.sin(a)-.5)*ch,(yc+yt*Math.cos(a))*ch]);lo.push([(x+yt*Math.sin(a)-.5)*ch,(yc-yt*Math.cos(a))*ch]);
}
const s=new THREE.Shape();s.moveTo(up[n][0],up[n][1]);
for(let i=n-1;i>=0;i--)s.lineTo(up[i][0],up[i][1]);
for(let i=1;i<=n;i++)s.lineTo(lo[i][0],lo[i][1]);
s.closePath();return s;
}
function makeWingGeo(ch,sp,cb=.02,th=.12,bv=.015,fin=false){
const g=new THREE.ExtrudeGeometry(nacaShape(ch,cb,.4,th,fin?12:13),{depth:sp,bevelEnabled:bv>0,bevelThickness:bv,bevelSize:bv,bevelSegments:2,curveSegments:12});
g.translate(0,0,-sp*.5);if(fin)g.rotateX(-Math.PI/2);g.rotateY(-Math.PI/2);g.computeVertexNormals();return g;
}
function latheZ(st,segs=28){const g=new THREE.LatheGeometry(st.map(([z,r])=>new THREE.Vector2(Math.max(1e-4,r),-z)),segs);g.rotateX(-Math.PI/2);g.computeVertexNormals();return g;}
function makeBladeGeo(len=1){
const g=new THREE.ExtrudeGeometry(nacaShape(.16,.015,.35,.16,8),{depth:len,steps:10,bevelEnabled:false});g.rotateX(-Math.PI/2);const p=g.attributes.position;
for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),t=THREE.MathUtils.clamp(y/len,0,1),tp=Math.sin(t*Math.PI*.85)*.85+.35,tw=.52-t*.36,cx=x*tp,cz=z*tp;p.setX(i,cx*Math.cos(tw)-cz*Math.sin(tw));p.setZ(i,cx*Math.sin(tw)+cz*Math.cos(tw));}
g.computeVertexNormals();return g;
}
function tube(pts,ts,r,rs){return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x,y,z])=>new THREE.Vector3(x,y,z))),ts,r,rs,false);}
