use super::*;
use crate::score::{bar_frame, Role};

const SEED: u32 = 0x4d4f_5353;
const RELAY_SEED: u32 = 0x5244_5231;
const RATE: u32 = 48_000;

fn advance(performance: &mut Performance, frame: u64) {
    while performance.frame < frame {
        performance.render((frame - performance.frame) as usize);
    }
}

#[test]
fn ten_minute_score_matches_its_golden_signature() {
    let mut count = 0;
    let mut roles = [0; 5];
    let mut signature = 0xcbf2_9ce4_8422_2325_u64;
    for bar in 0..240 {
        let first = compose_bar(SEED, bar, Mood::Mist, 0, RATE);
        let repeat = compose_bar(SEED, bar, Mood::Mist, 0, RATE);
        assert_eq!(first, repeat);
        let events = first.events();
        assert_eq!(events[0].role, Role::Bass);
        assert_eq!(events[0].frame, bar_frame(bar, RATE));
        assert!(events.windows(2).all(|pair| pair[0].frame <= pair[1].frame));
        assert!(events.last().unwrap().frame < bar_frame(bar + 1, RATE));
        for event in events {
            count += 1;
            roles[event.role as usize] += 1;
            for word in [
                event.role as u64,
                event.frame,
                u64::from(event.note),
                u64::from(event.velocity),
                u64::from(event.gate_frames),
            ] {
                signature = (signature ^ word).wrapping_mul(0x0100_0000_01b3);
            }
        }
    }
    assert_eq!(bar_frame(240, RATE), 600 * u64::from(RATE));
    assert_eq!(
        (count, roles, signature),
        (2703, [960, 564, 384, 325, 470], 1144141575525966712)
    );
}

#[test]
fn seed_and_form_develop_a_motif_without_moving_the_downbeat() {
    let base = compose_bar(SEED, 0, Mood::Mist, 0, RATE);
    let other_seed = compose_bar(SEED + 1, 0, Mood::Mist, 0, RATE);
    let shifted = compose_bar(SEED, 0, Mood::Mist, 255, RATE);
    assert_ne!(base, other_seed);
    assert_ne!(base, shifted);
    assert_eq!(base.events()[0], shifted.events()[0]);
    assert_eq!(base.events()[0].note, 38);
    assert_eq!(base.events()[0].gate_frames, 32_160);
    assert_eq!(Section::for_bar(0), Section::Opening);
    assert_eq!(Section::for_bar(8), Section::Development);
    assert_eq!(Section::for_bar(16), Section::Break);
    assert_eq!(Section::for_bar(24), Section::Return);
    assert_eq!(Section::for_bar(32), Section::Opening);
    let lead_count = |bar: Bar| bar.events().iter().filter(|event| event.role == Role::Lead).count();
    assert_eq!(lead_count(base), 4);
    assert_eq!(lead_count(compose_bar(SEED, 16, Mood::Mist, 0, RATE)), 2);
}

#[test]
fn palette_moves_at_bar_and_score_at_phrase() {
    let mut performance = Performance::new(SEED, RATE);
    let phrase_frame = performance.set_mood(Mood::Bloom);
    assert_eq!(phrase_frame, 480_000);
    advance(&mut performance, bar_frame(1, RATE));
    assert_eq!(performance.telemetry[2], 0.42);
    advance(&mut performance, bar_frame(1, RATE) + u64::from(RATE));
    assert!(performance.telemetry[2] > 0.8);
    assert_eq!(performance.mood, Mood::Mist);
    advance(&mut performance, phrase_frame.into());
    assert_eq!(performance.telemetry[5], 0.0);
    performance.render(1);
    assert_eq!(performance.telemetry[5], 1.0);
    assert_eq!(performance.score.events()[0].note, 41);
}

#[test]
fn same_render_is_reproducible_across_block_sizes() {
    let mut least = Performance::new(SEED, RATE);
    let mut most = Performance::new(SEED, RATE);
    let mut rms = 0.0_f64;
    let mut stereo_difference = 0.0_f64;
    for _ in 0..1_000 {
        let reference = most.render(QUANTUM).to_vec();
        for chunk in reference.chunks(32) {
            assert_eq!(least.render(16), chunk);
        }
        for sample in reference.chunks_exact(2) {
            assert!(sample.iter().all(|value| value.is_finite() && value.abs() < 0.9));
            rms += f64::from(sample[0] * sample[0]);
            stereo_difference += f64::from((sample[0] - sample[1]).abs());
        }
    }
    let rms = (rms / 128_000.0).sqrt();
    assert!((0.015..0.21).contains(&rms));
    assert!(stereo_difference > 200.0);
    assert_eq!(most.telemetry, least.telemetry);
}

#[test]
fn feedback_is_bounded_and_moves_the_expected_controls() {
    let mut performance = Performance::new(SEED, RATE);
    let before = performance.telemetry;
    performance.rack.set_feedback([9.0, -6.0, 1.0, 1.0]);
    advance(&mut performance, 2 * u64::from(RATE));
    let after = performance.telemetry;
    assert!(after[7] > before[7] && after[7] <= 0.74);
    assert!(after[8] < before[8] && after[8] >= 0.08);
    assert!(after[9] > before[9] && after[9] <= 0.92);
    let RoomRack::Creek(rack) = &performance.rack else { panic!("expected Creek rack") };
    assert_eq!(rack.motion(), 255);
    assert!(after.iter().all(|value| value.is_finite()));
    performance.rack.set_feedback([f32::NAN; 4]);
    let RoomRack::Creek(rack) = &performance.rack else { panic!("expected Creek rack") };
    assert_eq!(rack.motion(), 255);
}

#[test]
fn dotted_quarter_lfo_wraps_on_the_exact_canonical_frame() {
    let mut performance = Performance::new(SEED, RATE);
    advance(&mut performance, 45_000 - 1);
    assert!(performance.telemetry[4] > 0.999);
    performance.render(1);
    assert_eq!(performance.telemetry[4], 0.0);
    assert_eq!(performance.telemetry[0], 0.5);
}

#[test]
fn recorded_feedback_replays_the_same_notes_and_audio() {
    let mut first = Performance::new(SEED, RATE);
    let mut replay = Performance::new(SEED, RATE);
    let steps = [([0.15, 0.7, 0.9, 0.12], 30_000), ([0.9, 0.1, 0.25, 1.0], 135_000)];
    for (levels, target_frame) in steps {
        first.rack.set_feedback(levels);
        replay.rack.set_feedback(levels);
        while first.frame < target_frame {
            let frames = (target_frame - first.frame).min(QUANTUM as u64) as usize;
            assert_eq!(first.render(frames), replay.render(frames));
        }
        assert_eq!(first.score, replay.score);
        assert_eq!(first.telemetry, replay.telemetry);
    }
}

#[test]
fn abi_uses_the_requested_sample_rate_and_bounds_the_render() {
    room_reset(SEED, 44_100);
    assert_eq!(room_frame(), 0);
    assert_eq!(room_set_mood(42), 0);
    assert_eq!(room_set_mood(2), 441_000);
    assert!(!room_render(256).is_null());
    assert_eq!(room_frame(), 128);
    assert!(!room_telemetry().is_null());
}

#[test]
fn relay_kit_swap_keeps_the_score_and_waits_for_the_downbeat() {
    room_reset_relay(RELAY_SEED, RATE);
    let mut original = Performance::new_with_rack(RELAY_SEED, RATE, true);
    let switch_frame = room_set_parameter(controls::KIT as u32, 1.0);
    assert_eq!(switch_frame, 96_000);

    for _ in 0..switch_frame as usize / QUANTUM {
        let expected = original.render(QUANTUM);
        with_room(|room| assert_eq!(room.render(QUANTUM), expected));
    }
    let mut distinct = false;
    for _ in 0..8 {
        let expected = original.render(QUANTUM);
        with_room(|room| distinct |= room.render(QUANTUM) != expected);
    }
    assert!(distinct);
    with_room(|room| assert_eq!(room.score, original.score));
}

#[test]
fn relay_drums_hold_the_same_120_bpm_grid_across_seeds_moods_and_sections() {
    let percussion = [Role::Kick, Role::Clap, Role::Hat, Role::OpenHat];
    for (rate, beat_frames) in [(44_100, 22_050), (48_000, 24_000)] {
        let initial = compose_relay_bar(RELAY_SEED, 0, Mood::Mist, rate);
        let kit = initial
            .events()
            .iter()
            .filter(|event| percussion.contains(&event.role));
        let kicks = kit
            .clone()
            .filter(|event| event.role == Role::Kick)
            .map(|event| event.frame)
            .collect::<Vec<_>>();
        assert_eq!(kicks, [0, beat_frames, beat_frames * 2, beat_frames * 3]);
        assert_eq!(kit.clone().count(), 14);

        for bar in [0, 1, 8, 16, 24, 31] {
            for mood in [Mood::Mist, Mood::Bloom, Mood::Rain] {
                let varied = compose_relay_bar(RELAY_SEED + 1, bar, mood, rate);
                let base_frame = bar * 4 * beat_frames;
                let fixed_kit = varied
                    .events()
                    .iter()
                    .filter(|event| percussion.contains(&event.role))
                    .map(|event| Event {
                        frame: event.frame - base_frame,
                        ..*event
                    });
                assert!(fixed_kit.eq(kit.clone().copied()));
                assert!(varied
                    .events()
                    .windows(2)
                    .all(|pair| pair[0].frame <= pair[1].frame));
                assert!(varied
                    .events()
                    .iter()
                    .all(|event| event.frame < base_frame + 4 * beat_frames));
            }
        }
    }
}

#[test]
fn relay_score_has_seeded_pitch_accents_and_slides() {
    let score = compose_relay_bar(RELAY_SEED, 0, Mood::Mist, RATE);
    let other_seed = compose_relay_bar(RELAY_SEED + 1, 0, Mood::Mist, RATE);
    let pitch = |bar: &Bar| {
        bar.events()
            .iter()
            .filter(|event| event.role == Role::Bass)
            .map(|event| event.note)
            .collect::<Vec<_>>()
    };
    assert_eq!(score, compose_relay_bar(RELAY_SEED, 0, Mood::Mist, RATE));
    assert_ne!(pitch(&score), pitch(&other_seed));
    let bass = score
        .events()
        .iter()
        .filter(|event| event.role == Role::Bass)
        .collect::<Vec<_>>();
    assert!(bass.iter().any(|event| event.velocity == 111));
    let slides = bass.windows(2).filter(|pair| pair[1].slide);
    assert!(slides.clone().count() > 0);
    for pair in slides {
        assert_eq!(pair[0].frame + u64::from(pair[0].gate_frames), pair[1].frame);
    }
}

#[test]
fn relay_morph_changes_texture_on_a_bar_and_score_at_eight_seconds() {
    let mut performance = Performance::new_with_rack(RELAY_SEED, RATE, true);
    let phrase_frame = 8 * u64::from(RATE);
    assert_eq!(u64::from(performance.set_mood(Mood::Bloom)), phrase_frame);
    advance(&mut performance, 3 * u64::from(RATE));
    assert!(performance.telemetry[2] > 0.90);
    assert_eq!(performance.mood, Mood::Mist);
    advance(&mut performance, phrase_frame);
    assert_eq!(performance.telemetry[5], 0.0);
    performance.render(1);
    assert_eq!(performance.telemetry[5], 1.0);
    assert_eq!(
        performance.score,
        compose_relay_bar(RELAY_SEED, 4, Mood::Bloom, RATE)
    );
}

#[test]
fn relay_feedback_changes_the_audio_and_replays_consistently() {
    let mut calm = Performance::new_with_rack(RELAY_SEED, RATE, true);
    let mut moving = Performance::new_with_rack(RELAY_SEED, RATE, true);
    let mut replay = Performance::new_with_rack(RELAY_SEED, RATE, true);
    let mut energy = 0.0_f64;
    let mut difference_energy = 0.0_f64;
    let mut samples = 0;
    let mut phase = 0;
    for reading in [
        [0.5, 0.5, 0.5, 0.22],
        [0.9, 0.8, 0.7, 0.11],
        [0.1, 0.2, 0.3, 1.0],
    ] {
        moving.rack.set_feedback(reading);
        replay.rack.set_feedback(reading);
        phase += 2 * u64::from(RATE);
        while moving.frame < phase {
            let frames = (phase - moving.frame).min(QUANTUM as u64) as usize;
            let expected = calm.render(frames);
            let actual = moving.render(frames);
            for (chunk, stream) in actual.chunks(32).zip((0..frames).step_by(16)) {
                assert_eq!(chunk, replay.render((frames - stream).min(16)));
            }
            for (&actual, &expected) in actual.iter().zip(expected) {
                assert!(actual.is_finite() && actual.abs() < 0.85);
                energy += f64::from(actual * actual);
                let difference = actual - expected;
                difference_energy += f64::from(difference * difference);
                samples += 1;
            }
        }
        assert_eq!(moving.score, calm.score);
        assert_eq!(moving.telemetry, replay.telemetry);
    }
    let rms = (energy / f64::from(samples)).sqrt();
    let difference_rms = (difference_energy / f64::from(samples)).sqrt();
    assert!((0.035..0.25).contains(&rms), "Relay RMS was {rms}");
    assert!(difference_rms > 0.008, "Motion changed RMS by {difference_rms}");
}
