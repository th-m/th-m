#pragma once
#include <stdint.h>

// Timestamps in milliseconds. Two nearby taps or one stationary hold.
class DisplayGesture {
    int64_t start=0, first=-1000, lockUntil=0;
    int x=0,y=0,firstX=0,firstY=0;
    bool down=false,drag=false,held=false;
    static bool far(int dx,int dy){ return dx*dx+dy*dy>64*64; }
public:
    bool pressed() const { return down; }
    bool sample(int64_t now,bool contact,int px=0,int py=0){
        if(contact){
            if(!down){
                down=true; held=false; start=now; x=px; y=py;
                drag=now<lockUntil;
            }else if(far(px-x,py-y)) drag=true;
            if(!drag && !held && now-start>=1000){
                held=true;
                first=-1000;
                return true;
            }
            return false;
        }
        if(!down) return false;
        down=false;
        if(held){ lockUntil=now+350; return false; }
        if(drag || now-start>280){ first=-1000; return false; }
        if(start-first>=35 && start-first<=420 && !far(x-firstX,y-firstY)){
            first=-1000;
            lockUntil=now+350;
            return true;
        }
        first=now; firstX=x; firstY=y;
        return false;
    }
};
