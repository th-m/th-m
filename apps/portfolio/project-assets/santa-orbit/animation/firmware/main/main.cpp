#include "scene.h"
#include "wake_chime.h"
#include "display_gesture.h"
#include "bsp/esp32_s3_touch_amoled_1_75.h"
#include "bsp/touch.h"
#include <cstring>
#include <atomic>
#include "freertos/FreeRTOS.h"
#include "freertos/semphr.h"
#include "esp_lcd_panel_ops.h"
#include "esp_lcd_panel_io.h"
#include "bsp/display.h"
#include "esp_timer.h"
#include "esp_sleep.h"
#include "driver/rtc_io.h"
#include "driver/i2c_master.h"
#include "esp_heap_caps.h"
#include "esp_log.h"

extern int64_t stages[6];
extern const uint8_t tiles[] asm("_binary_earth_tiles_start");
extern const Pixel sleigh[] asm("_binary_sleigh_rgba_start");
extern const Pixel deer[] asm("_binary_deer_rgba_start");
constexpr int W=466, lines=24;
static SemaphoreHandle_t done;
static bool completed(esp_lcd_panel_io_handle_t,esp_lcd_panel_io_event_data_t*,void*){
    BaseType_t wake=pdFALSE;
    xSemaphoreGiveFromISR(done,&wake);
    return wake==pdTRUE;
}
static SemaphoreHandle_t toggle;
static TaskHandle_t touchTask;
static constexpr uint32_t touchReport=1, panelPaused=2;
static std::atomic<bool> sleepReady{false};
static i2c_master_dev_handle_t pmu;
static constexpr auto touchPin=BSP_LCD_TOUCH_INT;
static std::atomic<uint32_t> lastActivityMs{0};
static bool idleExpired(){
    // Unsigned elapsed time handles the millisecond counter wrapping.
    const uint32_t activity=lastActivityMs.load();
    return uint32_t(esp_timer_get_time()/1000)-activity >= 5u*60*1000;
}

static void touchInterrupt(esp_lcd_touch_handle_t){
    BaseType_t wake=pdFALSE;
    xTaskNotifyFromISR(touchTask,touchReport,eSetBits,&wake);
    if(wake) portYIELD_FROM_ISR();
}

// Read only the AXP2101 VBUS-good bit. Keep the USB console reachable on
// external power, including when USB is plugged back in with the screen off.
static bool onBattery(bool logPower=false){
    uint8_t reg=0,status=0;
    if(!pmu || i2c_master_transmit_receive(pmu,&reg,1,&status,1,30)!=ESP_OK){
        if(logPower) ESP_LOGW("Orbit","Power status unavailable, will retry while paused");
        return false;
    }
    if(logPower) ESP_LOGI("Orbit","AXP2101: USB %s, battery %s",
        (status & 0x20)?"present":"absent",(status & 0x08)?"present":"absent");
    return !(status & 0x20);
}

static bool setupSleep(){
    i2c_device_config_t dev{};
    dev.dev_addr_length=I2C_ADDR_BIT_LEN_7;
    dev.device_address=0x34;
    dev.scl_speed_hz=100000;
    if(ESP_ERROR_CHECK_WITHOUT_ABORT(i2c_master_bus_add_device(bsp_i2c_get_handle(),&dev,&pmu))!=ESP_OK ||
       ESP_ERROR_CHECK_WITHOUT_ABORT(esp_sleep_enable_ext1_wakeup_io(1ULL<<touchPin,ESP_EXT1_WAKEUP_ANY_LOW))!=ESP_OK ||
       ESP_ERROR_CHECK_WITHOUT_ABORT(esp_sleep_enable_timer_wakeup(1000000))!=ESP_OK) return false;
    // IDF otherwise isolates the outputs in light sleep. Keep both reset
    // lines deasserted, the panel deselected and the amplifier disabled.
    constexpr gpio_num_t keepOutputs[]={BSP_LCD_TOUCH_RST,BSP_LCD_RST,BSP_LCD_CS,BSP_POWER_AMP_IO};
    for(auto pin:keepOutputs){
        if(ESP_ERROR_CHECK_WITHOUT_ABORT(gpio_sleep_sel_dis(pin))!=ESP_OK) return false;
    }
    onBattery(true);
    ESP_LOGI("Orbit","Light sleep ready, touch GPIO %d level %d",int(touchPin),gpio_get_level(touchPin));
    return true;
}

// Only the touch task enters light sleep. At this point the renderer owns both
// buffers, DMA is done and the audio worker has acknowledged its stop command.
// A timer wake checks USB power without turning on the panel or playing a note.
static bool sleepUntilTouch(){
    while(sleepReady.load() && onBattery()){
        gpio_intr_disable(touchPin);
        uint32_t pending=0;
        xTaskNotifyWait(0,UINT32_MAX,&pending,0);
        if((pending & touchReport) || !gpio_get_level(touchPin)){
            gpio_intr_enable(touchPin);
            return true;
        }
        esp_err_t err=esp_light_sleep_start();
        auto cause=esp_sleep_get_wakeup_cause();
        // EXT1 temporarily takes the pad away from the CST9217 falling-edge ISR.
        rtc_gpio_hold_dis(touchPin);
        rtc_gpio_deinit(touchPin);
        gpio_intr_enable(touchPin);
        // Read the report that woke us immediately, even if its pulse has ended.
        if(err==ESP_ERR_SLEEP_REJECT || (err==ESP_OK && cause==ESP_SLEEP_WAKEUP_EXT1)) return true;
        if(err!=ESP_OK || cause!=ESP_SLEEP_WAKEUP_TIMER){
            ESP_LOGW("Orbit","Light sleep interrupted (%s, cause %d)",esp_err_to_name(err),int(cause));
            return false;
        }
    }
    return false;
}

static void readTouch(void *arg){
    auto touch=static_cast<esp_lcd_touch_handle_t>(arg);
    DisplayGesture taps;
    int64_t lastContact=0;
    for(;;){
        // Some touch reports end without a final release interrupt.
        // Stay awake through release, the 420 ms double-tap window and holds.
        TickType_t timeout=taps.pressed()?pdMS_TO_TICKS(90):
            (sleepReady.load()?pdMS_TO_TICKS(550):portMAX_DELAY);
        uint32_t flags=0;
        if(xTaskNotifyWait(0,UINT32_MAX,&flags,timeout)==pdTRUE){
            if(!(flags & touchReport)) continue;
        }else if(!taps.pressed()){
            if(!sleepUntilTouch()) continue;
            flags=touchReport;
        }
        bool event=flags & touchReport;
        esp_lcd_touch_point_data_t point{};
        uint8_t count=0;
        if(event){
            if(esp_lcd_touch_read_data(touch)!=ESP_OK ||
               esp_lcd_touch_get_data(touch,&point,&count,1)!=ESP_OK) continue;
        }
        int64_t now=esp_timer_get_time()/1000;
        if(count){
            lastContact=now;
            lastActivityMs.store(uint32_t(now));
        }
        if(taps.sample(event?now:lastContact,count!=0,point.x,point.y)){
            ESP_LOGI("Orbit","%s",count?"Long press":"Double tap");
            xSemaphoreGive(toggle);
        }
    }
}

static bool setupTouch(){
    toggle=xSemaphoreCreateBinary();
    assert(toggle);
    bsp_display_cfg_t cfg{};
    esp_lcd_touch_handle_t touch=nullptr;
    if(ESP_ERROR_CHECK_WITHOUT_ABORT(bsp_touch_new(&cfg,&touch))!=ESP_OK) return false;
    if(xTaskCreatePinnedToCore(readTouch,"touch",6144,touch,6,&touchTask,0)!=pdPASS){
        ESP_LOGE("Orbit","Touch task unavailable");
        return false;
    }
    ESP_ERROR_CHECK(esp_lcd_touch_register_interrupt_callback(touch,touchInterrupt));
    ESP_LOGI("Orbit","Double tap and long press ready, idle timeout 300s");
    return true;
}

extern "C" void app_main(){
    esp_lcd_panel_handle_t panel;
    esp_lcd_panel_io_handle_t io;
    bsp_display_config_t cfg{};
    cfg.max_transfer_sz=W*lines*2;
    ESP_ERROR_CHECK(bsp_display_new(&cfg,&panel,&io));
    ESP_ERROR_CHECK(bsp_display_brightness_set(75));
    const bool touchReady=setupTouch();
    const bool sleepEnabled=touchReady && setupSleep();
    done=xSemaphoreCreateBinary();
    assert(done);
    esp_lcd_panel_io_callbacks_t callbacks{};
    callbacks.on_color_trans_done=completed;
    ESP_ERROR_CHECK(esp_lcd_panel_io_register_event_callbacks(io,&callbacks,nullptr));
    struct Output {
        esp_lcd_panel_handle_t panel;
        uint16_t *strip;
        QueueHandle_t ready,free;
    };
    static Output out{panel,(uint16_t*)heap_caps_malloc(2*W*lines*2,MALLOC_CAP_INTERNAL|MALLOC_CAP_DMA),
        xQueueCreate(2,sizeof(FramePixel*)),xQueueCreate(2,sizeof(FramePixel*))};
    assert(out.strip && out.ready && out.free);
    for(int i=0;i<2;i++){
        auto buf=(FramePixel*)heap_caps_malloc(W*W*sizeof(FramePixel),MALLOC_CAP_SPIRAM);
        assert(buf);
        xQueueSend(out.free,&buf,portMAX_DELAY);
    }
    auto display=[](void*){
      int index=0;
      auto panel=out.panel;
      auto strip=out.strip;
      xSemaphoreGive(done);
      while(true){
        FramePixel *pixels;
        xQueueReceive(out.ready,&pixels,portMAX_DELAY);
        for(int y=0;y<W;y+=lines){
            int h=y+lines>W?W-y:lines;
            auto dst=strip+index*W*lines;
            auto src=pixels+y*W;
            memcpy(dst,src,h*W*sizeof(FramePixel));
            ESP_ERROR_CHECK(xSemaphoreTake(done,pdMS_TO_TICKS(1000))?ESP_OK:ESP_ERR_TIMEOUT);
            ESP_ERROR_CHECK(esp_lcd_panel_draw_bitmap(panel,0,y,W,y+h,dst));
            index^=1;
        }
        xQueueSend(out.free,&pixels,portMAX_DELAY);
      }
    };
    auto status=xTaskCreatePinnedToCore(display,"panel",4096,nullptr,3,nullptr,1);
    assert(status==pdPASS);
    auto texture=(uint8_t*)heap_caps_aligned_alloc(64,504000,MALLOC_CAP_SPIRAM);
    assert(texture);
    memcpy(texture,tiles,504000);
    wake_chime_init();
    Scene scene{texture,sleigh,deer,nullptr};
    int64_t start=esp_timer_get_time(),last=start;
    lastActivityMs.store(uint32_t(start/1000));
    unsigned frames=0;
    while(true){
        xQueueReceive(out.free,&scene.frame,portMAX_DELAY);
        const bool manual=xSemaphoreTake(toggle,0)==pdTRUE;
        if(manual || (touchReady && idleExpired())){
            // Own both buffers and wait for the final DMA strip before panel commands.
            FramePixel *other;
            xQueueReceive(out.free,&other,portMAX_DELAY);
            xSemaphoreTake(done,portMAX_DELAY);
            // A touch during the last transfer cancels automatic sleep.
            if(manual || idleExpired()){
                int64_t pause=esp_timer_get_time();
                ESP_ERROR_CHECK(esp_lcd_panel_disp_on_off(panel,false));
                bool quiet=wake_chime_set(false);
                if(!quiet) ESP_LOGW("Orbit","Audio busy, skipping light sleep for this pause");
                ESP_LOGI("Orbit","Display off, rendering paused (%s)",manual?"gesture":"idle timeout");
                if(sleepEnabled && quiet){
                    sleepReady.store(true);
                    xTaskNotify(touchTask,panelPaused,eSetBits);
                }
                xSemaphoreTake(toggle,portMAX_DELAY);
                sleepReady.store(false);
                ESP_ERROR_CHECK(esp_lcd_panel_disp_on_off(panel,true));
                wake_chime_set(true);
                ESP_LOGI("Orbit","Display on, resuming");
                last=esp_timer_get_time();
                start+=last-pause;
                frames=0;
                lastActivityMs.store(uint32_t(last/1000));
            }
            xSemaphoreGive(done);
            xQueueSend(out.free,&other,portMAX_DELAY);
        }
        int64_t now=esp_timer_get_time();
        scene.draw((now-start)%60000000/1000000.);
        int draw_ms=(esp_timer_get_time()-now)/1000;
        xQueueSend(out.ready,&scene.frame,portMAX_DELAY);
        frames++;
        if(now-last>=5000000){
            ESP_LOGI("Orbit","elapsed=%llds fps=%.2f draw_ms=%d heap=%u psram=%u",(now-start)/1000000,frames*1e6/(now-last),draw_ms,
              (unsigned)heap_caps_get_free_size(MALLOC_CAP_INTERNAL),(unsigned)heap_caps_get_free_size(MALLOC_CAP_SPIRAM));
            ESP_LOGI("Timing","globe=%d stars=%d villages=%d dust=%d team=%d us",int(stages[1]-stages[0]),int(stages[2]-stages[1]),int(stages[3]-stages[2]),int(stages[4]-stages[3]),int(stages[5]-stages[4]));
            last=now;frames=0;
        }
        vTaskDelay(1);
    }
}
