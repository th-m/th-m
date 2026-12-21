#include "wake_chime.h"
#include "bsp/esp32_s3_touch_amoled_1_75.h"
#include "esp_log.h"
#include <math.h>
#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "freertos/semphr.h"
#include "driver/i2c_master.h"
#include "driver/i2s_std.h"
#include "esp_codec_dev.h"
#include "esp_codec_dev_defaults.h"
#define CHECK(expr) do { int rc=(expr); if(rc) return rc; } while(0)

static QueueHandle_t commands;
static SemaphoreHandle_t stopped;
static i2s_chan_handle_t tx;
static int16_t buf[512];
static esp_codec_dev_handle_t speaker;
static int note(int hz,int ms){
    // Rotate two oscillators per sample instead of evaluating trig in the frame loop.
    const float step=6.2831853f*hz/16000.f;
    const float c=cosf(step), s=sinf(step), c2=cosf(2.01f*step), s2=sinf(2.01f*step);
    float x=1,y=0,u=1,v=0,amplitude=9500;
    int samples=16*ms;
    for(int base=0;base<samples;base+=256){
        if(uxQueueMessagesWaiting(commands)) return ESP_ERR_INVALID_STATE;
        int n=samples-base<256?samples-base:256;
        for(int i=0;i<n;i++){
            int k=base+i;
            float ramp=(k<107?k*(150.f/16000.f):1.f);
            if(samples-k<160) ramp*=(samples-k)/160.f;
            buf[i*2]=buf[i*2+1]=(int16_t)(amplitude*ramp*(y+0.2f*v));
            float next=x*c-y*s;
            y=y*c+x*s; x=next;
            next=u*c2-v*s2;
            v=v*c2+u*s2; u=next;
            amplitude*=0.999500125f; // exp(-8/16000)
        }
        int ret=esp_codec_dev_write(speaker,buf,n*4);
        if(ret) return ret;
    }
    return 0;
}
static int init_speaker(void){
    // Share the touchscreen bus, but only allocate the transmit side of I2S.
    i2c_master_bus_handle_t bus=bsp_i2c_get_handle();
    if(!bus) return ESP_FAIL;
    CHECK(i2c_master_probe(bus,ES8311_CODEC_DEFAULT_ADDR>>1,200));
    puts("ES8311 address acknowledged");
    i2s_chan_config_t cc=I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_0,I2S_ROLE_MASTER);
    cc.auto_clear=true;
    CHECK(i2s_new_channel(&cc,&tx,NULL));
    i2s_std_config_t cfg={
        .clk_cfg=I2S_STD_CLK_DEFAULT_CONFIG(16000),
        .slot_cfg=I2S_STD_PHILIPS_SLOT_DEFAULT_CONFIG(I2S_DATA_BIT_WIDTH_16BIT,I2S_SLOT_MODE_STEREO),
        .gpio_cfg={.mclk=BSP_I2S_MCLK,.bclk=BSP_I2S_SCLK,.ws=BSP_I2S_LCLK,.dout=BSP_I2S_DOUT,.din=I2S_GPIO_UNUSED}};
    CHECK(i2s_channel_init_std_mode(tx,&cfg));
    audio_codec_i2s_cfg_t data={.port=0,.tx_handle=tx};
    audio_codec_i2c_cfg_t ctrl={.port=0,.addr=ES8311_CODEC_DEFAULT_ADDR,.bus_handle=bus};
    es8311_codec_cfg_t dac={.ctrl_if=audio_codec_new_i2c_ctrl(&ctrl),.gpio_if=audio_codec_new_gpio(),
        .codec_mode=ESP_CODEC_DEV_WORK_MODE_DAC,.pa_pin=BSP_POWER_AMP_IO,.use_mclk=true,
        .hw_gain={.pa_voltage=5.0,.codec_dac_voltage=3.3}};
    esp_codec_dev_cfg_t out={.dev_type=ESP_CODEC_DEV_TYPE_OUT,.codec_if=es8311_codec_new(&dac),.data_if=audio_codec_new_i2s_data(&data)};
    speaker=esp_codec_dev_new(&out);
    return speaker?ESP_OK:ESP_FAIL;
}
static int play(void){
    esp_codec_dev_sample_info_t fmt={.sample_rate=16000,.channel=2,.bits_per_sample=16};
    // The codec reconfigures an enabled channel and disables it on close.
    CHECK(i2s_channel_enable(tx));
    CHECK(esp_codec_dev_open(speaker,&fmt));
    CHECK(esp_codec_dev_set_out_mute(speaker,false));
    CHECK(esp_codec_dev_set_out_vol(speaker,55));
    CHECK(note(0,200));
    const int hz[]={659,659,659,659,659,659,659,784,523,587,659};
    const int ms[]={210,210,420,210,210,420,210,210,315,105,650};
    for(int i=0;i<11;i++)CHECK(note(hz[i],ms[i]));
    CHECK(note(0,250));
    return 0;
}

// A newer display transition cancels playback at the next 16 ms chunk.
static void worker(void *arg){
    bool awake;
    bool initialized=false;
    bool quiet=true;
    for(;;){
        xQueueReceive(commands,&awake,portMAX_DELAY);
        if(!awake){
            // Acknowledge only after playback and codec shutdown have completed.
            if(quiet) xSemaphoreGive(stopped);
            continue;
        }
        if(!initialized){
            ESP_ERROR_CHECK_WITHOUT_ABORT(init_speaker());
            initialized=true;
        }
        if(!speaker) continue;
        ESP_LOGI("Chime","Starting Jingle Bells");
        int result=play();
        esp_codec_dev_set_out_mute(speaker,true);
        int closed=esp_codec_dev_close(speaker);
        quiet=closed==0;
        if(closed || (result && !uxQueueMessagesWaiting(commands)))
            ESP_LOGW("Chime","Playback status %d, close %d",result,closed);
        else ESP_LOGI("Chime","%s",result?"Stopped":"Finished 11 notes");
    }
}

void wake_chime_init(void){
    stopped=xSemaphoreCreateBinary();
    if(stopped) commands=xQueueCreate(1,sizeof(bool));
    if(commands && xTaskCreatePinnedToCore(worker,"chime",6144,NULL,5,NULL,0)!=pdPASS){
        vQueueDelete(commands);
        commands=NULL;
    }
    if(!commands){
        if(stopped) vSemaphoreDelete(stopped);
        ESP_LOGW("Chime","Audio unavailable");
    }
}

bool wake_chime_set(bool awake){
    if(!commands) return true;
    if(!awake) xSemaphoreTake(stopped,0);
    xQueueOverwrite(commands,&awake);
    // If audio stalls, keep touch and display controls working without sleeping.
    return awake || xSemaphoreTake(stopped,pdMS_TO_TICKS(500))==pdTRUE;
}
