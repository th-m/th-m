#import <Cocoa/Cocoa.h>
#include "scene.h"
#include <vector>
#include <chrono>
using Clock=std::chrono::steady_clock;
static Scene scene;
static Pixel pixels[466*466];
static NSData *mapData,*sledData,*deerData;
static NSData *asset(NSString *name,int size){
 NSData *d=[NSData dataWithContentsOfFile:[[NSBundle mainBundle] pathForResource:name ofType:@"rgba"]];
 if(d.length!=size*4)abort();
 return d;
}
static NSBitmapImageRep *bitmap(){
 unsigned char *data=(unsigned char*)pixels;
 return [[NSBitmapImageRep alloc] initWithBitmapDataPlanes:&data pixelsWide:466 pixelsHigh:466 bitsPerSample:8 samplesPerPixel:4 hasAlpha:YES isPlanar:NO colorSpaceName:NSDeviceRGBColorSpace bytesPerRow:466*4 bitsPerPixel:32];
}
@interface SnowView:NSView
@end
@implementation SnowView {
 NSSlider *_slider;
 NSButton *_toggle;
 NSTextField *_time;
 double _offset;
 Clock::time_point _start;
 BOOL _playing;
}
-(instancetype)initWithFrame:(NSRect)r {
 if((self=[super initWithFrame:r])){
  _toggle=[NSButton buttonWithTitle:@"Pause" target:self action:@selector(toggle:)];
  _toggle.frame=NSMakeRect(22,21,78,32);
  _slider=[NSSlider sliderWithValue:0 minValue:0 maxValue:60 target:self action:@selector(scrub:)];
  _slider.frame=NSMakeRect(109,26,300,22);_slider.continuous=YES;
  [_slider setAccessibilityLabel:@"Orbit time in seconds"];
  _time=[NSTextField labelWithString:@"00:00 / 01:00"];
  _time.font=[NSFont monospacedDigitSystemFontOfSize:12 weight:NSFontWeightMedium];
  _time.frame=NSMakeRect(425,28,100,18);
  for(NSView *v in @[_toggle,_slider,_time])[self addSubview:v];
  _playing=YES;_start=Clock::now();
  NSTimer *timer=[NSTimer timerWithTimeInterval:1./30 target:self selector:@selector(tick:) userInfo:nil repeats:YES];
  [[NSRunLoop mainRunLoop] addTimer:timer forMode:NSRunLoopCommonModes];
  [self tick:nil];
 }
 return self;
}
-(double)position {
 return _playing?fmod(_offset+std::chrono::duration<double>(Clock::now()-_start).count(),60.):_offset;
}
-(void)tick:(id)sender{
 if(!_playing&&sender)return;
 double t=self.position;scene.draw(t);
 if(_playing)_slider.doubleValue=t;
 _time.stringValue=[NSString stringWithFormat:@"%02d:%02d / 01:00",int(t)/60,int(t)%60];
 self.needsDisplay=YES;
}
-(void)toggle:(id)sender{
 _offset=self.position;_start=Clock::now();_playing=!_playing;
 _toggle.title=_playing?@"Pause":@"Play";[self tick:nil];
}
-(void)scrub:(NSSlider*)s{
 _playing=NO;_offset=s.doubleValue;_toggle.title=@"Play";[self tick:nil];
}
-(void)drawRect:(NSRect)r{
 [[NSColor colorWithSRGBRed:.029 green:.044 blue:.093 alpha:1]setFill];NSRectFill(self.bounds);
 // AppKit caches the image of a bitmap even when its external pixels change.
 // Wrap each rendered frame separately so drawing sees the latest pixels.
 [bitmap() drawInRect:NSMakeRect(33,74,466,466)
              fromRect:NSZeroRect operation:NSCompositingOperationSourceOver
              fraction:1.0 respectFlipped:NO hints:nil];
}
@end
@interface Host:NSObject<NSApplicationDelegate>
@end
@implementation Host
-(BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication*)sender{return YES;}
@end
int main(int argc,char **argv){@autoreleasepool{
 mapData=asset(@"world",500000);sledData=asset(@"sleigh",88*60);deerData=asset(@"deer",54*44);
 scene={(const Pixel*)mapData.bytes,(const Pixel*)sledData.bytes,(const Pixel*)deerData.bytes,pixels};
 if(argc==2 && !strcmp(argv[1],"--frames")){
  for(int i=0;i<1800;i++){
   scene.draw(i/30.);
   if(fwrite(pixels,sizeof(pixels),1,stdout)!=1)return 1;
  }
  return 0;
 }
 if(argc>2){
  for(int i=1;i+1<argc;i+=2){scene.draw(atof(argv[i]));
   if(![[bitmap() representationUsingType:NSBitmapImageFileTypePNG properties:@{}] writeToFile:@(argv[i+1]) atomically:YES])return 1;}
  return 0;
 }
 NSApplication *app=[NSApplication sharedApplication];
 [app setActivationPolicy:NSApplicationActivationPolicyRegular];
 static Host *host=[Host new];app.delegate=host;
 NSRect bounds=NSMakeRect(0,0,532,568);
 static NSWindow *win=[[NSWindow alloc]initWithContentRect:bounds styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskMiniaturizable backing:NSBackingStoreBuffered defer:NO];
 win.title=@"Santa’s Flight Ahead of Sunrise";win.releasedWhenClosed=NO;
 win.appearance=[NSAppearance appearanceNamed:NSAppearanceNameDarkAqua];
 win.contentView=[[SnowView alloc]initWithFrame:bounds];
 if(argc==2 && !strcmp(argv[1],"--check-controls")){
  NSButton *button=(NSButton*)win.contentView.subviews[0];
  NSSlider *slider=(NSSlider*)win.contentView.subviews[1];
  NSTextField *label=(NSTextField*)win.contentView.subviews[2];
  [button performClick:nil];
  if(![button.title isEqual:@"Play"])return 1;
  for(int t=0;t<=60;t+=15){
   slider.doubleValue=t;
   [slider sendAction:slider.action to:slider.target];
   NSLog(@"%@",label.stringValue);
   if(slider.doubleValue!=t||![label.stringValue hasPrefix:[NSString stringWithFormat:@"%02d:%02d",t/60,t%60]])return 2;
  }
  [button performClick:nil];
  if(![button.title isEqual:@"Pause"]||slider.doubleValue>=1)return 3;
  return 0;
 }
 [win center];[win makeKeyAndOrderFront:nil];[app activateIgnoringOtherApps:YES];[app run];
 return 0;
}}
