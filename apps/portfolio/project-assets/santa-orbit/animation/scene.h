#pragma once
#include <cstdint>
struct Pixel { uint8_t r,g,b,a; };
#ifdef ESP_PLATFORM
// Store scanout pixels in panel byte order, ready for DMA.
struct FramePixel {
    uint16_t bits;
    static FramePixel pack(int r,int g,int b){
        return {__builtin_bswap16(uint16_t(((r&248)<<8)|((g&252)<<3)|(b>>3)))};
    }
    Pixel unpack() const {
        int c=__builtin_bswap16(bits);
        int r=(c>>8)&248,g=(c>>3)&252,b=(c<<3)&248;
        return {uint8_t(r|(r>>5)),uint8_t(g|(g>>6)),uint8_t(b|(b>>5)),255};
    }
};
#else
using FramePixel=Pixel;
#endif
struct Scene {
#ifdef ESP_PLATFORM
    const uint8_t *world;
#else
    const Pixel *world;
#endif
    const Pixel *sleigh,*deer;
    FramePixel *frame;
    void draw(double seconds);
};
