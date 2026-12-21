import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
const $=id=>document.getElementById(id),canvas=$('stage'),film=$('film'),pi=Math.PI,tau=pi*2
const preview=window.self!==window.top && window.name==='project-preview-santa-orbit'
document.documentElement.classList.toggle('preview',preview)
const render=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
render.setPixelRatio(Math.min(devicePixelRatio,2))
render.toneMapping=T.ACESFilmicToneMapping;render.toneMappingExposure=1.08
const world=new T.Scene(),cam=new T.OrthographicCamera(-70,70,70,-70,.1,1500)
cam.position.z=500
// A studio dome with broad overhead strips, dark flags and a cool rim.
let hdr=new Float32Array(512*256*4)
for(let j=0;j<256;j++)for(let i=0;i<512;i++){
 const u=i/512,v=j/256
 const soft=(x,y,w,h)=>Math.exp(-(((u-x)/w)**4+((v-y)/h)**4))
 let k=.16+.3*v+3*soft(.28,.74,.085,.12)+5*soft(.58,.67,.025,.32)+2.6*soft(.82,.49,.06,.19)+3*soft(.03,.52,.022,.29)+.85*soft(.35,.18,.26,.026)
 hdr.set([k,k*.99,k*1.04,1],(j*512+i)*4)
}
let env=new T.DataTexture(hdr,512,256,T.RGBAFormat,T.FloatType);env.mapping=T.EquirectangularReflectionMapping;env.needsUpdate=true
world.environment=new T.PMREMGenerator(render).fromEquirectangular(env).texture
function light(x,y,z,c,p){let l=new T.DirectionalLight(c,p);l.position.set(x,y,z);world.add(l)}
light(-5,9,7,0xffebc9,2.1);light(7,2,3,0x9acfff,1.2);light(-2,4,-5,0x8cefff,2.6);light(-5,-6,2,0xe4ae76,.55)
const mat=(color,metalness=.25,roughness=.36,extra={})=>new T.MeshStandardMaterial({color,metalness,roughness,...extra})
const blue=mat(0x102951,.5,.33),enamel=mat(0x081a36,.34,.3),deep=mat(0x040e21,.25,.43),rim=mat(0x284774,.59,.29),gold=mat(0xf4b956,.78,.27),glint=mat(0xffdb8a,.7,.26),bronze=mat(0xa9631e,.72,.32),turq=mat(0x37ddd4,.3,.28,{emissive:0x0a5e60,emissiveIntensity:.47}),ice=mat(0xffefc6,.2,.34),black=mat(0x090d13,.1,.5),silver=mat(0xabb4c0,.65,.33),grey=mat(0x505c6b),orange=mat(0xf76013),red=mat(0xb82a1d),pcb=mat(0x124544)
function group(p,x=0,y=0,z=0){let g=new T.Group();p.add(g);g.position.set(x,y,z);return g}
const root=group(world),shell=group(root),screen=group(root),tray=group(root),lid=group(root),inlays=group(lid),screws=group(lid),nuts=group(shell),face=group(shell)
function mesh(p,geo,m,x=0,y=0,z=0){let o=new T.Mesh(geo,m);o.position.set(x,y,z);p.add(o);return o}
function box(p,m,x,y,z,w,h,d,r=.3){return mesh(p,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),m,x,y,z)}
function disk(p,m,r,z,h,x=0,y=0){return mesh(p,new T.CylinderGeometry(r,r,h,r>20?160:48).rotateX(pi/2),m,x,y,z)}
const cad = ORBIT_MESHES
let cell=group(tray,9,-9,-8.2),spk=group(tray,0,22.5,-7.7),base=group(tray),plugs=group(tray)
const binary=(str,C)=>new C(Uint8Array.from(atob(str),c=>c.charCodeAt(0)).buffer)
for(let [name,parent] of Object.entries({Housing:shell,Face:face,Carrier:base,Back:lid,Hardware:screws})){
 for(let [color,verts,indices] of cad[name]){
  let g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(binary(verts,Float32Array),3))
  g.setIndex(new T.BufferAttribute(binary(indices,Uint32Array),1))
  let flat=g.toNonIndexed();flat.computeVertexNormals()
  let m={'#102951':parent===base?rim:blue,'#EDB652':gold,'#37DCD1':turq,'#FFF1CF':ice,'#C6CFDC':silver.clone(),'#585F6E':mat(0x94a4bd,.57,.38)}[color]
  // Give the floors of the 0.8 mm pockets a soft contact shadow in the rear view.
  if(parent===lid && m===blue){
   const pos=flat.getAttribute('position'),tones=new Float32Array(pos.count*3).fill(1)
   for(let i=0;i<pos.count;i+=3){
    const depths=[0,1,2].map(j=>pos.getZ(i+j))
    if(depths.every(z=>Math.abs(z+15.3)<.001))tones.fill(.16,i*3,i*3+9)
    else if(depths.some(z=>Math.abs(z+15.3)<.001))tones.fill(.36,i*3,i*3+9)
    else if(depths.every(z=>Math.abs(z+13.9)<.001))tones.fill(.44,i*3,i*3+9)
   }
   flat.setAttribute('color',new T.BufferAttribute(tones,3))
   m=m.clone();m.vertexColors=true
  }
  // Distinguish the recessed housing floor, nut stops and the carrier spacers.
  if((parent===shell && m===blue)||parent===base){
   const pos=flat.getAttribute('position'),tones=new Float32Array(pos.count*3).fill(1)
   for(let i=0;i<pos.count;i+=3){
    const depths=[0,1,2].map(j=>pos.getZ(i+j))
    const on=z=>depths.every(d=>Math.abs(d-z)<.002)
    if(parent===shell){
     if(on(13.5))tones.fill(.13,i*3,i*3+9)
     else if(on(12.1))tones.fill(.31,i*3,i*3+9)
     else if(on(-2.5))tones.fill(1.8,i*3,i*3+9)
     else if(on(-.9)||on(.9))tones.fill(.22,i*3,i*3+9)
    }else if(on(-9.1))tones.fill(1.85,i*3,i*3+9)
    else if(on(-4.3))tones.fill(.72,i*3,i*3+9)
   }
   flat.setAttribute('color',new T.BufferAttribute(tones,3))
   m=m.clone();m.vertexColors=true
  }
  if(parent===screws && color==='#585F6E'){
   const pos=flat.getAttribute('position'),tones=new Float32Array(pos.count*3).fill(1)
   for(let i=0;i<pos.count;i+=3){
    const depths=[0,1,2].map(j=>pos.getZ(i+j))
    if(depths.every(z=>Math.abs(z+11.7)<.001))tones.fill(.012,i*3,i*3+9)
    else if(depths.some(z=>Math.abs(z+11.7)<.001))tones.fill(.08,i*3,i*3+9)
   }
   flat.setAttribute('color',new T.BufferAttribute(tones,3))
   m.vertexColors=true
  }
  mesh(color==='#C6CFDC'?nuts:parent===lid && (m===turq||m===ice)?inlays:parent,flat,m);g.dispose()
 }
}
// The dashed lines follow the screw axes through cover, carrier and housing.
const guideMat=new T.LineDashedMaterial({color:0xc8f8ff,dashSize:2,gapSize:2,transparent:true,opacity:.5})
const guides=group(root)
for(const [x,y] of [[-28,21],[-28,-21],[28,21],[15,-32]]){
 const line=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(x,y,-184),new T.Vector3(x,y,67)]),guideMat)
 line.computeLineDistances();guides.add(line)
}
disk(screen,black,25.5,6.05,12.1)
let still=new T.TextureLoader().load(ORBIT_POSTER),movie=new T.VideoTexture(film)
for(let t of [still,movie])t.colorSpace=T.SRGBColorSpace
let glass=new T.MeshBasicMaterial({map:still,toneMapped:false})
mesh(screen,new T.CircleGeometry(21.88,160),glass,0,0,12.12)
film.addEventListener('loadeddata',()=>glass.map=movie);film.play().catch(()=>{})
disk(screen,grey,24.5,-.01,.04)
for(let x of [-6.7,6.7])box(plugs,ice,-18,x,-4.5,12,10,9)

cell.rotation.z=pi/2;screen.rotation.z=pi/2
box(cell,silver,0,0,0,30,40,7.8,1.6);box(cell,bronze,0,17,0,30.3,5.7,8,.7)
box(cell,ice,0,-1,-4,24,21,.15,0)
function print(p,str,y,z,w,h,color='#122236'){
 let c=document.createElement('canvas');c.width=640;c.height=140
 let ctx=c.getContext('2d');ctx.fillStyle=color;ctx.textAlign='center';ctx.font='bold 92px Arial';ctx.fillText(str,320,104,620)
 let tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace
 mesh(p,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,transparent:true}),0,y,z).rotation.y=pi
}
print(cell,'LiPo  803040',4,-4.11,20,4.2);print(cell,'1000 mAh',-1,-4.11,20,4.2);print(cell,'3.7 V   3.7 Wh',-6,-4.11,18,3.8)

box(spk,black,0,0,0,30,20,6.8,2.5);box(spk,grey,0,0,-3.4,26,16,.5,.2)
for(let i=-5;i<=5;i++)box(spk,black,2*i,0,-3.7,1.2,13-.23*i*i,.37,.16)
// Batch rigid detail by material to keep the moving preview light.
function batch(p){
 p.updateWorldMatrix(true,true)
 let inv=p.matrixWorld.clone().invert(),by=new Map(),rm=[]
 p.traverse(o=>{if(!o.isMesh||o.material.map)return
 let geom=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
 geom.applyMatrix4(inv.clone().multiply(o.matrixWorld))
 if(!by.has(o.material))by.set(o.material,[])
 by.get(o.material).push(geom);rm.push(o)})
 rm.forEach(o=>{o.removeFromParent();o.geometry.dispose()})
 for(let [m,list] of by){mesh(p,mergeGeometries(list),m);list.forEach(g=>g.dispose())}
}
for(let obj of [screen,cell,spk,plugs])batch(obj)
import {harness} from './harness.js'
const wiring=harness(T,tray,group,mesh,base,plugs,cell,spk,screen)
import {access} from './hardware.js'
const hw=access(T,root,lid,tray,screen,shell,nuts)
function fasteners(){
 select('Back');hw.show(true);resize()
}
$('hardBtn').onclick=()=>hw.active?select('Back'):fasteners()
$('showCaps').onclick=fasteners
$('exitHardware').onclick=()=>select('Back')
$('flip').onclick=()=>{goal.y+=pi;goal.x=0}
let paths={Wiring:'M4 3v6a4 4 0 0 0 4 4h8a4 4 0 0 1 4 4v4M10 3v3a2 2 0 0 0 2 2h6M2 3h4M8 3h4M18 6v4M18 21h4',Front:'M12 3a9 9 0 1 0 .01 0M12 6l1.5 4.5L18 12l-4.5 1.5L12 18l-1.5-4.5L6 12l4.5-1.5Z',Side:'M9 4h6q2 0 2 2v12q0 2-2 2H9q-2 0-2-2V6Q7 4 9 4ZM11 4v16',Back:'M12 3a9 9 0 1 0 .01 0M8 10v4M12 8v8M16 10v4',Inside:'M3 7l9-4 9 4-9 4ZM3 12l9 4 9-4M3 17l9 4 9-4',Exploded:'M2 6l5-3v15l-5 3ZM10 6l5-3v15l-5 3ZM18 6l4-3v15l-4 3Z',minus:'M5 12h14',plus:'M5 12h14M12 5v14',home:'M4 10a8 8 0 1 1 1 7M4 4v6h6',full:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',pause:'M8 5v14M16 5v14',resume:'M7 4l12 8-12 8Z'}
let icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
let trayHint='',mode='Front',angle=.0,tilt=.0,zoom=1,spread=0,open=0,w,h,drag=null,goal={x:0,y:0,z:1,s:0,o:0},nav=document.querySelector('nav')
function message(){ $('hint').textContent=mode==='Front'&&!face.visible?'8 diamond seats  ·  0.8 mm deep  ·  Flush stars, runes, rings and ticks':mode==='Back'?(inlays.visible?'10 stars  ·  1 snowflake  ·  Flush gold ring':'0.8 mm recesses  ·  1.4 mm backing'):mode==='Wiring'?'Illustrative routing · Colors do not indicate polarity':mode==='Inside'?trayHint:mode==='Side'?'84 mm diameter  ·  32.4 mm deep':mode==='Exploded'?'Rear screws · Cover · Carrier · Display · Housing with captured nuts':preview&&!document.fullscreenElement?'Drag to rotate':w<660?'Drag to rotate  ·  Pinch to zoom':'Drag to rotate   ·   Scroll to zoom'}
function inserts(visible){
 inlays.visible=visible;face.visible=visible
 $('seated').setAttribute('aria-pressed',String(visible))
 $('bare').setAttribute('aria-pressed',String(!visible))
 message()
}
$('seated').onclick=()=>inserts(true)
$('bare').onclick=()=>inserts(false)
function select(v){
 spec(false);if(hw.active){hw.show(false);resize()}
 $('inlays').hidden=v!=='Back'&&v!=='Front';$('showCaps').hidden=v!=='Back'
 inserts(true)
 mode=v;let back=v==='Back'||v==='Wiring',exp=v==='Exploded'
 goal.x=exp?.21:0;let y=back?pi:exp?2.06:v==='Side'?pi/2:0
 goal.y=y+Math.round((angle-y)/tau)*tau;goal.o=(v==='Inside'||v==='Wiring')?1:0;goal.s=exp?1:0;goal.z=1
 $('spread').value=100;$('expl').hidden=!exp;$('legend').hidden=v!=='Inside'
 for(let b of nav.children){b.classList.toggle('active',b.title===v);b.setAttribute('aria-pressed',b.title===v)}
 inspect(null);wiring.set(v==='Wiring');if(v==='Wiring'){shell.visible=false;goal.x=.11};message()
}
for(let v of ['Front','Side','Back','Inside','Wiring','Exploded']){let b=document.createElement('button');b.innerHTML=icon(v)+v;b.title=v;b.onclick=()=>select(v);nav.append(b)}
for(let k of ['minus','plus','home','full'])$(k).innerHTML=icon(k)
function inspect(part){
 let inside=mode==='Inside',rear=['Rear','Battery','Speaker','Carrier'].includes(part)
 shell.visible=!inside
 screen.visible=!inside||part===null||part==='Rear'
 cell.visible=!inside||!part||part==='Battery'||part==='Rear'
 spk.visible=!inside||!part||part==='Speaker'||part==='Rear'
 plugs.visible=!inside||!part||part==='Rear'
 for(let b of $('legend').children)b.classList.toggle('chosen',b.obj===part)
 if(!inside)return
 let y=rear?pi:0
 goal.y=y+Math.round((angle-y)/tau)*tau;goal.x=part==='Pocket'?.5:0;goal.z=part==='Carrier'?1.06:1
 trayHint=({Carrier:'36.5 × 18.4 mm lower opening  ·  31.6 mm total height',Pocket:'Ø51.8 mm pocket  ·  0.4 mm radial clearance',Rear:'Rear  ·  Battery, speaker and connector allowances',Battery:'803040  ·  30 × 40 × 7.8 mm',Speaker:'Speaker  ·  20 × 30 × 6.8 mm'})[part]||'AMOLED  ·  Direct connections on the rear'
 message()
}
for(let name of ['Display','Pocket','Carrier','Rear','Battery','Speaker']){
 let b=document.createElement('button');b.obj=name==='Display'?null:name;b.textContent=name;b.onclick=()=>inspect(b.obj);$('legend').append(b)
}
function zoomBy(f){goal.z=T.MathUtils.clamp(goal.z*f,.58,2.9)}
$('home').onclick=()=>select(mode);$('plus').onclick=()=>zoomBy(1.18);$('minus').onclick=()=>zoomBy(1/1.18)
$('spread').oninput=e=>goal.s=e.target.value/100
function spec(on){if(on&&hw.active)select('Back');$('spec').hidden=!on;$('specBtn').classList.toggle('on',on);$('specBtn').setAttribute('aria-expanded',on)}
$('close').onclick=()=>spec(false);$('specBtn').title='Dimensions';$('specBtn').onclick=$('finishBtn').onclick=()=>spec($('spec').hidden)
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('hint').textContent='Full screen is unavailable here. Open in Safari or Chrome.'}}
function playIcon(){ $('play').innerHTML=icon(film.paused?'resume':'pause');$('play').title=film.paused?'Play animation':'Pause animation'}
film.onplay=film.onpause=playIcon;playIcon();$('play').onclick=()=>film.paused?film.play():film.pause()
canvas.onwheel=e=>{
 if(preview&&!document.fullscreenElement)return
 e.preventDefault();zoomBy(Math.exp(-e.deltaY*.0016))
}
let pts=new Map(),dist=()=>{let [a,b]=pts.values();return Math.hypot(a.x-b.x,a.y-b.y)}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pts.set(e.pointerId,e);spec(false)}
canvas.onpointermove=e=>{let old=pts.get(e.pointerId);if(!old)return
 if(pts.size===2){let d=dist();pts.set(e.pointerId,e);if(d>0)zoomBy(dist()/d);return}
 goal.y+=(e.x-old.x)*.009;goal.x=T.MathUtils.clamp(goal.x+(e.y-old.y)*.009,-1.52,1.52);pts.set(e.pointerId,e)
}
canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>pts.delete(e.pointerId)
window.onkeydown=e=>{if(e.key==='Escape'){spec(false);if(hw.active)select('Back')};if(e.target.tagName==='INPUT')return
 if(e.key==='ArrowLeft')goal.y-=.24;if(e.key==='ArrowRight')goal.y+=.24;if(e.key==='ArrowUp')goal.x-=.17;if(e.key==='ArrowDown')goal.x+=.17;if(e.key==='Home')select(mode)}
function resize(){
 w=innerWidth;h=innerHeight;render.setSize(w,h,false)
 let sky=$('sky'),d=Math.min(2,devicePixelRatio);sky.width=w*d;sky.height=h*d;let ctx=sky.getContext('2d');ctx.scale(d,d)
 let seed=456,rand=()=>((seed=Math.imul(16807,seed)>>>0)/4294967296)
 for(let i=0;i<w*h/1650;i++){let x=rand()*w,y=rand()*h,r=rand()**4
 ctx.fillStyle='rgba(199,226,255,'+(.11+r*.63)+')';ctx.beginPath();ctx.arc(x,y,.3+r*.78,0,tau);ctx.fill()
 if(r>.94){ctx.fillStyle='#ffdfa37a';ctx.fillRect(x-.45,y-3.6,.9,7.2);ctx.fillRect(x-2.9,y-.45,5.8,.9)}
 }
 const area=hw.layout(w,h);ctx.translate(area.x,area.y);let radius=hw.active?area.d*.603:Math.min(w*.444,h*.397)
 for(let v of [1,1.045,1.48]){ctx.beginPath();ctx.strokeStyle=v===1?'#c59f6038':'#96bddd19';ctx.arc(0,0,radius*v,0,tau);ctx.stroke()}
 for(let i=0;i<120;i++){ctx.rotate(tau/120);ctx.fillStyle=i%5?'#bdced532':'#ffdf9877';ctx.fillRect(-.5,radius-2,1,i%5?4:8)}
 message()
}
window.onresize=resize;resize()
function fromHash(){
 const v=location.hash.toLowerCase()
 if(v==='#carrier'){select('Inside');inspect('Carrier');return}
 if(v==='#wiring'){select('Wiring');return}
 select(v==='#back'||v==='#recesses'?'Back':v==='#exploded'?'Exploded':'Front')
 if(v==='#recesses'||v==='#front-seats')inserts(false);if(v==='#hardware')fasteners()
}
fromHash();angle=goal.y;tilt=goal.x;zoom=goal.z;open=goal.o;window.addEventListener('hashchange',fromHash)
let last=0, visible=true
if(preview) new IntersectionObserver(([entry])=>{
 visible=entry.isIntersecting
}).observe(canvas)
function frame(t){
 requestAnimationFrame(frame);if(!visible||t-last<15)return
 let f=1-Math.exp(-Math.min(t-last,90)*(pts.size?.032:.011));last=t
 angle+=(goal.y-angle)*f;tilt+=(goal.x-tilt)*f;zoom+=(goal.z-zoom)*f;spread+=(goal.s-spread)*f;open+=(goal.o-open)*f
 if(film.readyState>=2&&glass.map!==movie){glass.map=movie;glass.needsUpdate=true}
 root.rotation.set(tilt,angle,0,'XYZ')
 screen.position.z=spread*2;shell.position.z=spread*66;tray.position.z=-spread*69;inlays.position.z=-spread*23;face.position.z=spread*19;lid.position.z=-spread*124-open*72;guides.visible=spread>.2&&mode==="Exploded";guides.scale.z=spread;guideMat.opacity=.55*spread;screws.position.z=-spread*59;lid.visible=hw.lidOn&&mode!=="Inside"&&mode!=="Wiring"
 let size=Math.min(w*.78,h*.64,(h-150)*.81)*(1-(w<=960 ? .18 : 0)*open),factor=Math.min(size,w*.9*84/(94+spread*205))
 const area=hw.layout(w,h);let unit=zoom*(hw.active?area.d:factor)/84
 cam.left=-w/2/unit;cam.right=-cam.left;cam.top=h/2/unit;cam.bottom=-cam.top;cam.updateProjectionMatrix()
 root.position.x=(area.x-w/2)/unit+spread*60*Math.sin(angle);root.position.y=(hw.active?h/2-area.y:h>590?(w<=960?-26*open:0):4)/unit
 render.render(world,cam);wiring.draw(cam,w,h);hw.mark(cam,w,h,unit)
}
requestAnimationFrame(frame)
