// Cache static projection and sky once. Lighting and longitude move independently.
#include "esp_heap_caps.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include <cstring>
extern const uint8_t earthPalette[] asm("_binary_earth_pal_start");
namespace {
struct Point { unsigned u:10,v:9,depth:7,rim:6; };
static_assert(sizeof(Point)==4);
struct Light { int r,g,b,ar,ag,ab,day; };
struct Job { FramePixel *frame; const uint8_t *map; int offset,dx,dy; };
struct FastGlobe {
 FramePixel *sky;
 Point *points;
 Light light[2][325];
 Pixel colors[256];
 TaskHandle_t worker,owner;
 Job job;
 int edge[320];
 FastGlobe(){
  for(int n=0;n<256;n++)colors[n]={earthPalette[3*n],earthPalette[3*n+1],earthPalette[3*n+2],255};
  sky=(FramePixel*)heap_caps_calloc(W*W,sizeof(FramePixel),MALLOC_CAP_SPIRAM);
  points=(Point*)heap_caps_calloc(320*320,sizeof(Point),MALLOC_CAP_SPIRAM);
  assert(sky && points);
  for(int side=0;side<2;side++)for(int i=-162;i<=162;i++){
   float d=i/160.f,day=smooth(.5f+d*3.6f);
   float haze=expf(-fabsf(d)*9)*(side?.69f:.36f);
   C gain=mix({.155f,.21f,.30f},{1,1,1},day)*(1-haze);
   C add=mix(C{6,12,38}*(1-day),{253,side?183.f:111.f,96},haze);
   light[side][162+i]={int(256*gain.r),int(256*gain.g),int(256*gain.b),int(256*add.r),int(256*add.g),int(256*add.b),int(day*256)};
  }
  for(int j=0;j<W;j++){
   if(!(j%32))vTaskDelay(1);
   for(int i=0;i<W;i++){
    float x=(i-232.5f)/160,y=(j-232.5f)/160,r=sqrtf(x*x+y*y);
    if(r>233.f/160)continue;
    if(r>=1){
     C bg=mix({4,10,32},{25,61,108},sat((1.46f-r)*1.9f));
     float halo=expf((1-r)*13);
     auto c=color(bg+C{34,99,141}*halo);
     sky[j*W+i]=FramePixel::pack(c.r,c.g,c.b);
     continue;
    }
    int a=j-73,b=i-73;
    edge[a]=b;
    float z=sqrtf(1-r*r);
    float u=atan2f(x,z*cosf(.32f)+y*sinf(.32f))/tau+.5f;
    float v=asinf(clamp(y*cosf(.32f)-z*sinf(.32f),-1.f,1.f))/(tau*.5f)+.5f;
    points[a*320+b]={uint16_t(u*1000),uint16_t(min(499,int(v*500))),byteval(84*z),byteval(40.25f*powf(r,24))};
   }
  }
   owner=xTaskGetCurrentTaskHandle();
  auto run=[](void* arg){
   auto self=static_cast<FastGlobe*>(arg);
   for(;;){
    ulTaskNotifyTake(pdTRUE,portMAX_DELAY);
    self->rows(233,W);
    xTaskNotifyGive(self->owner);
   }
  };
  BaseType_t created=xTaskCreatePinnedToCore(run,"south",4096,this,4,&worker,1);
  assert(created==pdPASS);
 }
 void rows(int first,int last){
  auto [frame,map,offset,dx,dy]=job;
  for(int j=first;j<last;j++){
   FramePixel *row=frame+j*W;
   int end=(j>=73 && j<393)?edge[j-73]+73:232;
   int begin=W-1-end;
   memcpy(row,sky+j*W,begin*sizeof(FramePixel));
   memcpy(row+end+1,sky+j*W+end+1,begin*sizeof(FramePixel));
   int d=(2*begin-465)*dx+(2*j-465)*dy;
   int side=(2*j-465)*dx-(2*begin-465)*dy;
   for(int i=begin;i<=end;i++,d+=2*dx,side-=2*dy){
    auto p=points[(j-73)*320+i-73];
    int u=p.u+offset;
    if(u>=1000)u-=1000;
    auto c=colors[map[(p.v>>3)*8000+(u>>3)*64+(p.v&7)*8+(u&7)]];
    const int k=162+((d+16384)>>15);
    const auto &l=light[0][k];
    int r=c.r*l.r+l.ar, g=c.g*l.g+l.ag, b=c.b*l.b+l.ab;
    // Distance along the twilight line is in Q15 pixels. Ramp the
    // sunrise tint from the center to the sunward limb over 160 px.
    if(side>0 && abs(k-162)<112){
     const auto &warm=light[1][k];
     const int weight=side/20480;
     r+=((c.r*warm.r+warm.ar-r)*weight)>>8;
     g+=((c.g*warm.g+warm.ag-g)*weight)>>8;
     b+=((c.b*warm.b+warm.ab-b)*weight)>>8;
    }
    r=(r*(171+p.depth))>>16;
    g=(g*(171+p.depth))>>16;
    b=(b*(171+p.depth))>>16;
    if(p.rim){
     r+=((95+((160*l.day)>>8)-r)*p.rim)>>6;
     g+=((192+((57*l.day)>>8)-g)*p.rim)>>6;
     b+=((230-((19*l.day)>>8)-b)*p.rim)>>6;
    }
    row[i]=FramePixel::pack(r,g,b);
   }
  }
 }
 void paint(FramePixel *frame,const uint8_t *map,float shift,float dx,float dy){
  job={frame,map,int(shift*1000+.5f),int(dx*16384),int(dy*16384)};
  xTaskNotifyGive(worker);
  rows(0,233);
  ulTaskNotifyTake(pdTRUE,portMAX_DELAY);
  Pose q(atan2f(-dy,-dx),161);
  Canvas g{frame};
  g.dot(q.x,q.y,36,{255,163,70},.55f,true);
  g.dot(q.x,q.y,12,{255,246,195},.9f,true);
 }
};
}
