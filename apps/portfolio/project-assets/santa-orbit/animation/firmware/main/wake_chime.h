#pragma once
#include <stdbool.h>
#ifdef __cplusplus
extern "C" {
#endif
void wake_chime_init(void);
// On stop, return whether the audio worker has finished shutting down.
bool wake_chime_set(bool awake);
#ifdef __cplusplus
}
#endif
