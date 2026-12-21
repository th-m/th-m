// Front convention in mm. Strip colors distinguish paths, not connector pin order.
export function harness(T,tray,group,mesh,base,plugs,cell,spk,screen){
 const el=id=>document.getElementById(id)
 const battery=group(tray),speaker=group(tray),paths=[]
 const points=(...arr)=>arr.map(p=>new T.Vector3(...p))
 function lead(parent,color,pts){
  const curve=new T.CatmullRomCurve3(pts)
  paths.push(curve)
  const m=new T.MeshStandardMaterial({color,roughness:.38,emissive:color,emissiveIntensity:.32})
  mesh(parent,new T.TubeGeometry(curve,180,.625,10,false),m)
 }
 for(const s of [1,-1]){
  const col=s>0?0xff6046:0xffc244
  // The BAT leads pass the back of the plug, rise in the center gap, then
  // lie side-by-side beneath the display. Both pairs avoid the seating rim.
  const x=-18-s*1.2, y=.78*s
  lead(battery,col,points(
   [-11,-16-s,-8],[-14,-16-s,-8.7],[x,-14-s,-10.8],[x,-10,-11.3],
   [x,-4,-11.3],[x,y-.17,-10.9],[x,y,-8],[x,y,-4],[x+.45,y,-2],
   [-14,y,-1.45],[-9,y,-1.4],[2,y,-1.4],[5+s*1.2,-1.1+.65*s,-1.4],
   [6+s,-4,-1.4],[5+s*1.2,-6.9-.65*s,-1.4],[2,-8-.9*s,-1.4],
   [-7,-8-.9*s,-1.4],[-12,-8-.9*s,-1.8]))
  lead(speaker,s>0?0x16ebda:0x80baff,points(
   [-15,19+s,-8],[-16.9-s*.9,18.6+s,-8],[-17.6-s,15.2+s,-7],
   [-17.6-s,15.2+s,-4.1],[-15.68-s*.67,15.2+s,-3.24-.12*s],[-13.3-s*.75,15.2+s,-1.65],[-10,15.2+s,-1.4],
   [-3,15.2+s,-1.4],[1+s*.85,13.8+.7*s,-1.4],[2.6+s,10.8,-1.4],
   [1+s*.85,7.6-.7*s,-1.4],[-3,6.2-s,-1.4],[-9,6.2-s,-1.4],[-12,6.2-s,-1.35]))
 }
 const layers=[]
 for(const parent of [base,cell,spk,plugs])parent?.traverse?.(m=>{
  if(!m.isMesh)return
  const normal=m.material,ghost=normal.clone()
  ghost.transparent=true;ghost.opacity=parent===base?.25:normal.map?0:.18
  ghost.depthWrite=false;layers.push({m,normal,ghost})
 })
 const tags=[
 ['BAT',-18,-6.7,-9,'battery'],['SPK',-18,6.7,-9,'speaker']]
 const pins=tags.map(([name,x,y,z,type])=>{
  let item=document.createElement('span');item.className='pin '+type;item.textContent=name;el('pins').append(item)
  return {item,type,pos:new T.Vector3(x,y,z)}
 })
 let active=false,filter='all',xray=true
 function show(){
  const both=filter==='all'
  battery.visible=active&&(both||filter==='battery')
  speaker.visible=active&&(both||filter==='speaker')
  for(const {m,normal,ghost} of layers)m.material=active&&xray?ghost:normal
  el('pins').hidden=el('wires').hidden=!active
  if(!active)return
  cell.visible=battery.visible
  spk.visible=speaker.visible;screen.visible=!xray
  for(let b of el('wires').querySelectorAll('[data-show]'))b.setAttribute('aria-pressed',b.dataset.show===filter)
  el('ghost').setAttribute('aria-pressed',xray)
  el('routeText').textContent=filter==='speaker'?'Speaker → SPK on display':filter==='battery'?'803040 → BAT on display':'803040 → BAT · Speaker → SPK'
 }
 for(let b of el('wires').querySelectorAll('[data-show]'))b.onclick=()=>{filter=b.dataset.show;show()}
 el('ghost').onclick=()=>{xray=!xray;show()}
 return {
  set(on){active=on;filter='all';xray=true;show()},
  draw(cam,w,h){
   if(!active)return
   for(let {item,type,pos} of pins){
    const v=tray.localToWorld(pos.clone()).project(cam)
    item.hidden=(!xray&&tray.matrixWorld.elements[10]>0)||(filter!=='all'&&type!==filter)||Math.abs(tray.matrixWorld.elements[10])<.32
    item.style.left=(1+v.x)*w/2+'px';item.style.top=(1-v.y)*h/2+'px'
   }
  }
 }
}
