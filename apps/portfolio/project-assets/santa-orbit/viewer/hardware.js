// Viewed from the back, loop up. The model uses the opposite sign on X.
export function access(T,root,lid,tray,screen,shell,nuts){
 const $=id=>document.getElementById(id), rear=$('hardware'),tip=$('locators')
 const sites=[[-28,21,'Upper left',1.8,5.18],[28,21,'Upper right',1.8,5.18],[28,-21,'Lower right',1.8,1.70],[-15,-32,'Lower left',1.46,3.73]]
 const modes={
  caps:'Use a straight Allen key from the back. Each screw head sits 3.4 mm below the surface. Select a letter to check the gaps around its opening.',
  retained:'With the cover off, the four spacers stay on the carrier. A tab under each one blocks the nut from sliding out. Keep the carrier seated during service.',
  pockets:'X-ray view with the carrier removed. Slide each nut from the center toward the rim, point first. The flat sides keep it from turning.'
 }
 let which='caps',chosen=0
 const pressed=(b,on)=>b.setAttribute('aria-pressed',String(on))
 const buttons=sites.map(([x,y,name],i)=>{
  const tag=String.fromCharCode(i+65)
  const create=(container,text)=>{
   const b=document.createElement('button');b.innerHTML=text
   b.setAttribute('aria-label', tag+' · '+name)
   b.onclick=()=>highlight(i);container.append(b);return b
  }
  return [create($('choices'),tag),create(tip,'<span>'+tag+'</span>')]
 })
 function highlight(i){
  chosen=i
  const [x,y,place,ring,star]=sites[i]
  $('place').textContent=place
  $('xy').textContent='X '+x+'   /   Y '+y+' mm'
  $('toRing').textContent=ring.toFixed(2)+' mm'
  $('toStar').textContent=star.toFixed(2)+' mm'
  buttons.forEach((pair,j)=>pair.forEach(b=>pressed(b,i===j)))
 }
 function layer(key){
  which=key
  const xray=which==='pockets'
  tray.visible=screen.visible=!xray
  nuts.traverse(o=>{if(o.isMesh){
   o.material.depthTest=!xray;o.material.depthWrite=!xray
   o.material.transparent=xray;o.material.needsUpdate=true;o.renderOrder=xray?8:0
  }})
  $('explain').textContent=modes[key]
  for(const id in modes)pressed($(id),id===key)
 }
 for(const id in modes)$(id).onclick=()=>layer(id)
 rear.querySelector('details').ontoggle=e=>{if(e.target.open)rear.scrollTo({top:rear.scrollHeight,behavior:'smooth'})}
 function layout(w,h){
  if(rear.hidden)return {x:w/2,y:h/2,d:Infinity}
  const bounds=rear.getBoundingClientRect()
  const column=w<=880&&h>590
  const width=column?w:bounds.left+Math.min(w*.03,32)
  const height=column?bounds.top-6:h-(h<591?94:125)
  return {x:width/2,y:column?height/2+49:h/2+24,d:Math.max(55,Math.min(width*.74,(height-(column?102:55))*.79))}
 }
 return {
  show(on){
   if(!on&&rear.hidden)return
   document.body.classList.toggle('hard',on);rear.hidden=tip.hidden=!on
   $('hardBtn').classList.toggle('on',on);$('hardBtn').setAttribute('aria-expanded',on)
   layer('caps');highlight(chosen)
   if(on)rear.scrollTop=0
  },
  get active(){return !rear.hidden},
  get lidOn(){return rear.hidden||which==='caps'},
  layout,
  mark(cam,w,h,unit){
   if(rear.hidden)return
   const show=new T.Vector3(0,0,-1).transformDirection(root.matrixWorld).z>.25
   tip.hidden=!show
   if(!show)return
   const parent=which==='caps'?lid:which==='retained'?tray:shell
   const z=which==='caps'?-16.1:which==='retained'?-9.1:-.1
   const d=Math.max(22,unit*(which==='caps'?6.4:8.5))
   tip.style.setProperty('--d',d+'px')
   sites.forEach(([x,y],i)=>{
    const p=new T.Vector3(-x,y,z).applyMatrix4(parent.matrixWorld).project(cam)
    const b=buttons[i][1];b.style.transform='translate('+((1+p.x)*w/2-d/2)+'px,'+((1-p.y)*h/2-d/2)+'px)'
    const r=(8*unit+15)/Math.hypot(x,y)
    b.style.setProperty('--leader',Math.max(0,8*unit+8-d/2)+'px')
    b.style.setProperty('--turn',Math.atan2(-y,x)+'rad')
    b.firstChild.style.transform='translate('+r*x+'px,'+(-r*y)+'px)'
   })
  }
 }
}
