#include "scene.h"
#include <cmath>
#include <algorithm>
using namespace std;
namespace {
constexpr int W=466;
constexpr float tau=6.283185307f;
struct C {
 float r,g,b;
 C operator*(float k)const{return {r*k,g*k,b*k};}
 C operator+(C q)const{return {r+q.r,g+q.g,b+q.b};}
};
C rgb(Pixel p){return {float(p.r),float(p.g),float(p.b)};}
C mix(C a,C b,float k){return a*(1-k)+b*k;}
float sat(float v){return clamp(v,0.f,1.f);}
float smooth(float t){t=sat(t);return t*t*(3-2*t);}
uint8_t byteval(float x){return uint8_t(clamp(x,0.f,255.f));}
Pixel color(C c){return {byteval(c.r),byteval(c.g),byteval(c.b),255};}
float rnd(unsigned v){v=(v^61)^(v>>16);v*=9;v^=v>>4;v*=0x27d4eb2d;v^=v>>15;return (v&65535)/65536.f;}
struct Canvas {
 FramePixel *p;
#ifdef ESP_PLATFORM
 Pixel *stamp=nullptr;
 static constexpr int size=36;
#endif
#ifdef ESP_PLATFORM
 static inline void blend(FramePixel &dst,int r,int g,int b,int m){
  if(!dst.bits || m<=0)return;
  auto v=dst.unpack();
  dst=FramePixel::pack(v.r+(((r-v.r)*m)>>8),v.g+(((g-v.g)*m)>>8),v.b+(((b-v.b)*m)>>8));
 }
 void ink(int x,int y,C c,float a){
  if(unsigned(x)<W && unsigned(y)<W)blend(p[y*W+x],c.r,c.g,c.b,int(a*256));
 }
 void dot(float x,float y,float r,C c,float a=1,bool glow=false){
  if(a<.004f)return;
  // Fixed point coverage. Reuse the same radial falloff for all sizes.
  static const auto profile=[]{
   struct Table {uint16_t distance[1025],halo[1025];} t{};
   for(int k=0;k<=1024;k++){
    float d=sqrtf(k/1024.f);
    t.distance[k]=int(256*d); t.halo[k]=int(256*(1-d)*(1-d));
   }
   return t;
  }();
  int radius=int((r+(glow?0:.5f))*32+.5f);
  if(radius<1)return;
  int xx=int(x*32+.5f), yy=int(y*32+.5f);
  int left=max(0,(xx-radius+31)>>5),right=min(W-1,(xx+radius)>>5);
  int top=max(0,(yy-radius+31)>>5),bottom=min(W-1,(yy+radius)>>5);
  int rr=radius*radius,opacity=int(a*256),red=int(c.r),green=int(c.g),blue=int(c.b);
  if(stamp){right=min(right,size-1);bottom=min(bottom,size-1);}
  for(int j=top;j<=bottom;j++){
   int dy=j*32-yy;
   for(int i=left;i<=right;i++){
    int dx=i*32-xx,d=dx*dx+dy*dy;
    if(d>=rr)continue;
    unsigned k=(unsigned(d)*1024)/unsigned(rr);
    int cover=glow?profile.halo[k]:min(256,((256-profile.distance[k])*radius)>>5);
    int alpha=(cover*opacity)>>8;
    if(stamp){
     auto &dst=stamp[j*size+i];
     int n=256-alpha;
     dst={uint8_t((red*alpha+dst.r*n)>>8),uint8_t((green*alpha+dst.g*n)>>8),
          uint8_t((blue*alpha+dst.b*n)>>8),uint8_t((255*alpha+dst.a*n)>>8)};
    }else blend(p[j*W+i],red,green,blue,alpha);
   }
  }
 }
#else
 void ink(int x,int y,C c,float a){
  if(unsigned(x)>=W||unsigned(y)>=W)return;
  auto &v=p[y*W+x];
  if(!v.a || a<=0)return;
  v=color(mix(rgb(v),c,sat(a)));
 }
 void dot(float x,float y,float r,C c,float a=1,bool glow=false){
  int m=int(r+1);
  for(int j=int(y)-m;j<=int(y)+m;j++)for(int i=int(x)-m;i<=int(x)+m;i++){
   float dd=(i-x)*(i-x)+(j-y)*(j-y);
   if(dd>=(r+.5f)*(r+.5f))continue;
   float d=sqrtf(dd),k=sat(1-d/r);
   ink(i,j,c,a*(glow?k*k:sat(r+.5f-d)));
  }
 }
#endif
 void line(float x,float y,float u,float v,float r,C c){
  int n=int(hypotf(u-x,v-y)*1.6f)+1;
  for(int i=0;i<=n;i++){float f=float(i)/n;dot(x+(u-x)*f,y+(v-y)*f,r,c);}
 }
};
struct Pose {
 float x,y,c,s;
 Pose(float t,float radius):x(232.5f+radius*sinf(t)),y(232.5f-radius*cosf(t)),c(cosf(t)),s(sinf(t)){}
 float X(float u,float v)const{return x+c*u-s*v;}
 float Y(float u,float v)const{return y+s*u+c*v;}
 void paint(Canvas g,const Pixel* art,int w,int h,float scale)const{
#ifdef ESP_PLATFORM
  // Walk the inverse transform incrementally. Keep eight fractional bits for filtering.
  int du=lroundf(c*65536/scale),dv=lroundf(s*65536/scale);
  int hx=int((fabsf(c)*w+fabsf(s)*h)*scale*.5f)+1;
  int hy=int((fabsf(s)*w+fabsf(c)*h)*scale*.5f)+1;
  int left=max(0,int(x)-hx),right=min(W-1,int(x)+hx);
  for(int j=max(0,int(y)-hy);j<=min(W-1,int(y)+hy);j++){
   int u=int((left-x)*du+(j-y)*dv)+((w-1)<<15);
   int v=int((j-y)*du-(left-x)*dv)+((h-1)<<15);
   for(int i=left;i<=right;i++,u+=du,v-=dv){
    if(unsigned(u)>=unsigned((w-1)<<16)||unsigned(v)>=unsigned((h-1)<<16))continue;
    auto src=art+(v>>16)*w+(u>>16);
    if(!(src[0].a|src[1].a|src[w].a|src[w+1].a))continue;
    int a=(u>>8)&255,b=(v>>8)&255;
    int red=0,green=0,blue=0,alpha=0;
    auto add=[&](Pixel p,int weight){
     int f=(p.a*weight+128)>>8;
     alpha+=f;red+=f*p.r;green+=f*p.g;blue+=f*p.b;
    };
    add(src[0],(256-a)*(256-b));add(src[1],a*(256-b));
    add(src[w],(256-a)*b);add(src[w+1],a*b);
    auto &dst=g.p[j*W+i];auto bg=dst.unpack();
    int inv=65536-alpha;
    dst=FramePixel::pack((red+bg.r*inv)>>16,(green+bg.g*inv)>>16,(blue+bg.b*inv)>>16);
   }
  }
#else
  int m=int(hypotf(w,h)*scale*.5f)+1;
  for(int j=int(y)-m;j<=int(y)+m;j++)for(int i=int(x)-m;i<=int(x)+m;i++){
   float u=((i-x)*c+(j-y)*s)/scale+w*.5f-.5f,v=((j-y)*c-(i-x)*s)/scale+h*.5f-.5f;
   if(u<0||u>=w-1||v<0||v>=h-1)continue;
   int k=int(v)*w+int(u);float a=u-int(u),b=v-int(v);
   float alpha=0;C sum{};
   auto sample=[&](int ix,float f){auto p=art[ix];float z=p.a*f/255;alpha+=z;sum=sum+rgb(p)*z;};
   sample(k,(1-a)*(1-b));sample(k+1,a*(1-b));sample(k+w,b*(1-a));sample(k+w+1,a*b);
   if(alpha>0)g.ink(i,j,sum*(1/alpha),alpha);
  }
#endif
 }
};
}
#ifdef ESP_PLATFORM
#include "firmware/main/globe.h"
#ifdef ORBIT_TIMING
#include "esp_timer.h"
int64_t stages[6];
#define MARK(i) stages[i]=esp_timer_get_time()
#endif
#endif
#ifndef MARK
#define MARK(i) ((void)0)
#endif
namespace {
void houseArt(Canvas g,float X,float Y,float s,float dark,bool tower){
 const C gold{255,209,106},cream{255,249,211};
   if(tower){
    g.line(X,Y,X,Y-12*s,2.4f*s,{169,86,61});
    g.line(X-3*s,Y-11*s,X,Y-17*s,s,cream);
    g.line(X+3*s,Y-11*s,X,Y-17*s,s,cream);
    g.dot(X,Y-9*s,1.3f*s,gold);
   }else{
    g.line(X+3*s,Y-3*s,X+3*s,Y-8*s,s,{159,60,46});
   }
   g.dot(X,Y,15*s,{255,151,27},.69f*dark,true);
   for(int m=-4;m<=4;m++){
    g.line(X+m*s,Y-2*s,X+m*s,Y+4*s,.65f,mix({246,194,121},{81,48,70},dark));
    g.line(X+m*s,Y-3*s,X+m*s,Y-(8-abs(m))*s,.75f,{174,46,44});
   }
   g.line(X-5*s,Y-3*s,X,Y-8*s,s,cream);g.line(X,Y-8*s,X+5*s,Y-3*s,s,cream);
   g.line(X-4*s,Y+4*s,X+4*s,Y+4*s,s,cream);
   g.dot(X,Y+1,1.8f*s,mix({100,53,43},gold,dark));
   g.dot(X,Y,5*s,gold,dark*.6f,true);
}
void drawHouse(Canvas g,float x,float y,float size,float dark,bool tower){
#ifdef ESP_PLATFORM
 // Cache premultiplied stamps at the sizes and lighting levels used by the map.
 constexpr int N=Canvas::size, scales=17,levels=9;
 static Pixel *atlas=(Pixel*)heap_caps_calloc(2*scales*levels*N*N,sizeof(Pixel),MALLOC_CAP_SPIRAM);
 static bool ready[2*scales*levels]{};
 int scale=clamp(int(size*16+.5f),1,16),light=clamp(int(dark*8+.5f),0,8);
 int slot=(tower*levels+light)*scales+scale;
 if(!atlas){houseArt(g,x,y,size,dark,tower);return;}
 Pixel *pixels=atlas+slot*N*N;
 if(!ready[slot]){
  houseArt({nullptr,pixels},18,18,scale/16.f,light/8.f,tower);
  ready[slot]=true;
 }
 int X=int(x+.5f)-18,Y=int(y+.5f)-18;
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){
  Pixel c=pixels[j*N+i];
  if(!c.a)continue;
  auto &dst=g.p[(Y+j)*W+X+i];
  Pixel bg=dst.unpack();
  int n=255-c.a;
  dst=FramePixel::pack(min(255,c.r+((bg.r*n)>>8)),min(255,c.g+((bg.g*n)>>8)),min(255,c.b+((bg.b*n)>>8)));
 }
#else
 houseArt(g,x,y,size,dark,tower);
#endif
}
}
void Scene::draw(double seconds){
 float t=tau*float(fmod(seconds,60.)/60.),sun=t-.25f,dx=-cosf(sun),dy=-sinf(sun);
 MARK(0);
 Canvas g{frame};
 const C gold{255,209,106},cream{255,249,211};
 // A tilted globe rotates about its polar axis while dawn sweeps around the dial.
 float tilt=.32f,ct=cosf(tilt),st=sinf(tilt),shift=t/tau;
#ifdef ESP_PLATFORM
 static FastGlobe globe;
 globe.paint(frame,world,shift,dx,dy);
#else
 for(int j=0;j<W;j++)for(int i=0;i<W;i++){
  float x=(i-232.5f)/160,y=(j-232.5f)/160,r=hypotf(x,y),d=x*dx+y*dy;
  auto &out=frame[j*W+i];
  if(r>233.f/160){out={};continue;}
  float dawn=sat(x*sinf(sun)-y*cosf(sun));
  C sky=mix({4,10,32},{25,61,108},sat((1.46f-r)*1.9f));
  float halo=expf(-abs(r-1)*13);
  sky=sky+C{34,99,141}*halo+C{225,102,32}*(halo*powf(dawn,32));
  if(r>=1){out=color(sky);continue;}
  float z=sqrtf(max(0.f,1-r*r)),lat=y*ct-z*st;
  float u=atan2f(x,z*ct+y*st)/tau+.5f+shift;
  u-=floorf(u);float v=asinf(clamp(lat,-1.f,1.f))/3.14159265f+.5f;
  int mx=min(999,int(u*1000)),my=min(499,int(v*500));
  float fx=u*1000-mx,fy=v*500-my;
  auto row=[&](int n){return mix(rgb(world[n*1000+mx]),rgb(world[n*1000+(mx+1)%1000]),fx);};
  C base=mix(row(my),row(min(499,my+1)),fy);
  float day=smooth(.5f+d*3.6f),haze=expf(-abs(d)*9);
  C night={6+base.r*.155f,12+base.g*.21f,38+base.b*.30f};
  C col=mix(night,base,day)*(.67f+.36f*z);
  col=mix(col,mix({251,111,105},{255,197,91},dawn),haze*(.36f+.43f*dawn));
  col=col+C{255,174,67}*(powf(dawn,38)*.86f);
  col=mix(col,mix({95,192,230},cream,day),.63f*powf(r,24));
  out=color(mix(col,sky,sat((r-.996f)*160)));
 }
#endif
 MARK(1);
 for(int k=0;k<162;k++){
  float a=tau*rnd(k+54),r=167+64*rnd(k+328),f=.6f+.38f*sinf(t*(2+k%4)+k);
  Pose q(a,r);float x=q.x,y=q.y;
  g.dot(x,y,.5f+rnd(k+776),k%3?cream:gold,f);
  if(k%11==0){g.dot(x,y,9,gold,.28f*f,true);g.line(x-2*f,y,x+2*f,y,.57f,cream);g.line(x,y-4*f,x,y+4*f,.6f,cream);}
 }
 MARK(2);
 // Villages are anchored to the same longitude and latitude as the map.
 const int towns[][2]={{171,142},{218,155},{251,135},{201,179},{258,242},{305,272},{280,296},{490,147},{520,122},{569,136},{605,100},{510,200},{560,220},{591,260},{569,306},{683,142},{733,188},{814,161},{865,128},{912,321},{858,302},{393,54}};
 for(auto &town:towns){
  float a=(town[0]/1000.f-.5f-shift)*tau,b=(town[1]/500.f-.5f)*tau*.5f;
  float x=sinf(a)*cosf(b),z=cosf(a)*cosf(b),y=sinf(b)*ct+z*st;
  z=z*ct-sinf(b)*st;if(z<.38f)continue;
  float dark=1-smooth(.5f+4*(x*dx+y*dy)),s=smooth((z-.38f)*4)*.84f;
  if(s<.12f)continue;
  int id=town[0];
  float size=s;
  for(int k=-1;k<=1;k++){
   if(k!=0 && rnd(id+k)<.31f)continue;
   s=size*(.67f+.48f*rnd(id+23*k));
   float X=232.5f+x*160+k*10*size,Y=232.5f+y*160+abs(k)*(2+4*rnd(id+k))*size;
   drawHouse(g,X,Y,s,dark,k==0 && id%3==0);
  }
 }
 MARK(3);
 for(int k=0;k<90;k++){
  float f=fmodf(rnd(k+33)+t/tau*18,1),a=t-.155f-f*.93f;
  Pose p(a,195+sin(a*8)*3+(rnd(k+9)-.5f)*(5+f*37));
  float strength=(1-f)*(.68f+.31f*sin(t*24+k));
  g.dot(p.x,p.y,6,gold,strength*.52f,true);g.dot(p.x,p.y,1.65f*(1-f)+.35f,cream,strength);
 }
 MARK(4);
 Pose santa(t,195+2*sin(t*8));float px=santa.X(15,1),py=santa.Y(15,1);
 constexpr int reindeerCount=4;
 for(int k=0;k<reindeerCount;k++){
  float a=t+.291f+.204f*k,beat=t*96-1.9f*k;
  Pose q(a,197+2.6f*sin(beat));
  g.line(px,py,q.X(9,0),q.Y(9,0),.66f,gold);
  px=q.X(9,0);py=q.Y(9,0);
  for(int leg=0;leg<4;leg++){
   float side=leg<2?-1:1,u=side*7,v=4,reach=side*(6+5*cos(beat+(leg%2)*2)),lift=5+2*sin(beat+leg);
   C fur=leg%2?C{243,163,82}:C{157,80,47};
   g.line(q.X(u,v),q.Y(u,v),q.X(u+reach,v+lift),q.Y(u+reach,v+lift),1.3f,fur);
   g.line(q.X(u+reach,v+lift),q.Y(u+reach,v+lift),q.X(u+reach-3,v+lift+3),q.Y(u+reach-3,v+lift+3),1.1f,fur);
  }
  q.paint(g,deer,54,44,.74f);
  if(k==reindeerCount-1){
   // The nose in deer.svg is centered at (51,16) in a 54 by 44 sprite.
   float nx=q.X(17.76f,-4.44f),ny=q.Y(17.76f,-4.44f);
   g.dot(nx,ny,8,{255,45,28},.68f,true);
   g.dot(nx,ny,2.2f,{255,40,24});
  }
 }
 santa.paint(g,sleigh,88,60,.82f);
 MARK(5);
}
