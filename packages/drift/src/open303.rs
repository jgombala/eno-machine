use crate::score::Event;

#[link(wasm_import_module = "open303")]
extern "C" {
    fn open303_init(rate: u32);
    fn open303_parameters(cutoff: f32, resonance: f32, waveform: f32, env_mod: f32, decay: f32, accent: f32);
    fn open303_trigger(pitch: u32, velocity: u32, slide: u32);
    fn open303_release();
    fn open303_sample() -> f32;
}

pub(crate) struct Open303 {
    active: Option<(u8, u64)>,
}

impl Open303 {
    pub fn new(rate: u32) -> Self {
        unsafe { open303_init(rate) };
        Self { active: None }
    }

    pub fn parameters(&mut self, cutoff: f32, resonance: f32, waveform: f32, env_mod: f32, decay: f32, accent: f32) {
        unsafe { open303_parameters(cutoff, resonance, waveform, env_mod, decay, accent) };
    }

    pub fn start(&mut self, event: Event) {
        let slide = self.active.is_some_and(|(pitch, end)| event.slide && pitch != event.note && end >= event.frame);
        if !slide {
            self.release();
        }
        unsafe { open303_trigger(event.note.into(), event.velocity.into(), u32::from(slide)) };
        self.active = Some((event.note, event.frame + u64::from(event.gate_frames)));
    }

    fn release(&mut self) {
        if self.active.take().is_some() {
            unsafe { open303_release() };
        }
    }

    pub fn sample(&mut self, frame: u64) -> f32 {
        if self.active.is_some_and(|(_, end)| end <= frame) {
            self.release();
        }
        unsafe { open303_sample() }
    }
}
