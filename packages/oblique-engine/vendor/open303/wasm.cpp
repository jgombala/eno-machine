#include <new>
#include <wasi/api.h>
#include "dsp/rosic_Open303.h"

namespace {
class RoomOpen303 : public rosic::Open303 {
public:
    // The room composer owns the monophonic gate and legato decision. Calling the
    // voice directly avoids the MIDI convenience methods' linked-list allocations.
    void trigger(int pitch, int velocity, int slide) {
        const bool accent = velocity >= 100;
        if (slide && currentNote >= 0)
            slideToNote(pitch, accent);
        else
            triggerNote(pitch, accent);
        currentNote = pitch;
        currentVel = velocity;
    }

    void release() {
        releaseNote(currentNote);
        currentNote = -1;
        currentVel = 0;
    }
};

alignas(RoomOpen303) unsigned char storage[sizeof(RoomOpen303)];
RoomOpen303* voice = nullptr;
}

// Trap if a C++ library invariant fails. The audio worklet supplies no OS services.
extern "C" void abort() noexcept {
    __builtin_trap();
}

// WASI libc can reference these services through diagnostics and initialization.
// The synthesizer supplies no file descriptors or system entropy in a worklet.
extern "C" __wasi_errno_t __wrap___wasi_fd_close(__wasi_fd_t) {
    return __WASI_ERRNO_BADF;
}

extern "C" __wasi_errno_t __wrap___wasi_fd_seek(__wasi_fd_t, __wasi_filedelta_t,
                                              __wasi_whence_t, __wasi_filesize_t*) {
    return __WASI_ERRNO_BADF;
}

extern "C" __wasi_errno_t __wrap___wasi_fd_write(__wasi_fd_t, const __wasi_ciovec_t*,
                                               size_t, __wasi_size_t*) {
    return __WASI_ERRNO_BADF;
}

extern "C" __wasi_errno_t __wrap___wasi_random_get(uint8_t*, __wasi_size_t) {
    return __WASI_ERRNO_NOSYS;
}

extern "C" {
void open303_init(int rate) {
    if (voice)
        voice->~RoomOpen303();
    voice = new (storage) RoomOpen303;
    voice->setSampleRate(rate);
    voice->setWaveform(0.12);
    voice->setSlideTime(82.0);
    voice->setVolume(-9.0);
    voice->setAccent(68.0);
    voice->setAccentDecay(190.0);
    voice->setAmpDecay(1250.0);
    voice->setAmpRelease(12.0);
}

void open303_parameters(float cutoff, float resonance, float waveform, float envelope,
                        float decay, float accent) {
    voice->setCutoff(cutoff);
    voice->setResonance(resonance);
    voice->setWaveform(waveform);
    voice->setEnvMod(envelope);
    voice->setDecay(decay);
    voice->setAccent(accent);
}

void open303_note(int pitch, int velocity) {
    voice->noteOn(pitch, velocity, 0.0);
}

void open303_trigger(int pitch, int velocity, int slide) {
    voice->trigger(pitch, velocity, slide);
}

void open303_release() {
    voice->release();
}

float open303_sample() {
    return static_cast<float>(voice->getSample());
}
}
