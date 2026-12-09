import {DefaultObservableValue, Option, UUID} from "@opendaw/lib-std"
import {Interpolation, WavFile} from "@opendaw/lib-dsp"
import {AnimationFrame} from "@opendaw/lib-dom"
import {AudioFileBox, ValueEventBox, ValueEventCollectionBox, ValueRegionBox} from "@opendaw/studio-boxes"
import {InstrumentFactories, InterpolationFieldAdapter} from "@opendaw/studio-adapters"
import {
    AudioWorklets, GlobalSampleLoaderManager, GlobalSoundfontLoaderManager,
    OfflineEngineRenderer, Project, SampleService, SoundfontService, Workers
} from "@opendaw/studio-core"
import {OPENDAW_SDK_VERSION} from "@opendaw/studio-sdk"
import {WasmEngine} from "@opendaw/studio-core-wasm"
import workersUrl from "@opendaw/studio-core/workers-main.js?worker&url"
import processorUrl from "@opendaw/studio-core-wasm/wasm-processor.js?url"
import offlineWorkerUrl from "@opendaw/studio-core-wasm/wasm-offline-worker.js?worker&url"

type Note = {position: number, end: number, pitch: number, velocity: number}
type Fixture = {
    sampleRate: number, bpm: number, frames: number, duration: number,
    notes: Note[], accents: number, slideIndices: number[]
}

const browser = window as Window & {result?: unknown, failure?: string}
const rate = 48000
const ticksPerSecond = 1920
const drumUuid = UUID.parse("7fa45db8-b8bc-42cd-a6ab-f143b3f6f1da")
const drumsMeta = {
    name: "Fischer TR-808 drum bus", bpm: 120, duration: 32,
    sample_rate: rate, origin: "import" as const
}

async function fetchFixture(): Promise<Fixture> {
    const response = await fetch("/relay-fixture.json")
    if (!response.ok) throw new Error("Missing the Open303 fixture")
    return response.json()
}

function cutoffAt(second: number) {
    const curve = [.29, .34, .42, .61, .39, .34, .62, .50, .31]
    if (second >= 32) return curve.at(-1)!
    const phase = second / 4
    const index = Math.floor(phase)
    const a = phase - index
    const blend = a * a * (3 - 2 * a)
    const scan = second < 8 ? 0 : .175 + .10 * Math.sin(2 * Math.PI * (second - 8) / 1.6)
    return curve[index] + blend * (curve[index + 1] - curve[index]) + .22 * scan
}

async function put(name: string, samples: Float32Array) {
    const response = await fetch("/capture/" + name, {method: "POST", body: samples.buffer})
    if (!response.ok) throw new Error("Failed to save " + name + ": " + response.status)
}

function publicAutomation(project: Project, unit, field, duration: number, curve: number[][]) {
    const {boxGraph, api} = project
    const track = api.createAutomationTrack(unit, field)
    const collection = ValueEventCollectionBox.create(boxGraph, UUID.generate())
    ValueRegionBox.create(boxGraph, UUID.generate(), region => {
        region.position.setValue(0)
        region.duration.setValue(duration)
        region.loopDuration.setValue(duration)
        region.label.setValue("Cutoff")
        region.events.refer(collection.owners)
        region.regions.refer(track.regions)
    })
    for (const [index, [position, value]] of curve.entries()) {
        ValueEventBox.create(boxGraph, UUID.generate(), node => {
            node.position.setValue(position)
            node.index.setValue(index)
            node.value.setValue(value)
            node.events.refer(collection.events)
            InterpolationFieldAdapter.write(node.interpolation, Interpolation.Linear)
        })
    }
}

async function run() {
    if (!crossOriginIsolated) throw new Error("SDK needs COOP and COEP headers")
    AnimationFrame.start(window)
    const fixture = await fetchFixture()
    const context = new AudioContext({sampleRate: rate, latencyHint: "interactive"})
    if (context.sampleRate !== rate) throw new Error("Unexpected sample rate " + context.sampleRate)
    const drumBytes = await (await fetch("/relay_808_bus.wav")).arrayBuffer()
    const drumAudio = WavFile.decodeFloats(drumBytes)
    await Workers.install(workersUrl)
    WasmEngine.install({processorUrl, offlineWorkerUrl, wasmUrl: ""})
    if (!await WasmEngine.ensureReady(context)) throw new Error("The openDAW WASM engine did not start")
    const env = {
        audioContext: context, audioWorklets: new AudioWorklets(context), sampleService: new SampleService(context),
        soundfontService: new SoundfontService(),
        sampleManager: new GlobalSampleLoaderManager({fetch: async uuid => {
            if (UUID.toString(uuid) !== UUID.toString(drumUuid)) throw new Error("Unknown sample requested")
            return [drumAudio, drumsMeta]
        }}),
        soundfontManager: new GlobalSoundfontLoaderManager({fetch: async () => { throw new Error("Unexpected soundfont") }})
    }

    function create(notes: Note[], duration: number, cutoff: number, curve: number[][] = [], kit = false) {
        const project = Project.new(env)
        let cut
        const events: Note[] = []
        project.editing.modify(() => {
            const {api, boxGraph} = project
            api.setBpm(fixture.bpm)
            project.timelineBox.loopArea.enabled.setValue(false)
            const {instrumentBox, trackBox, audioUnitBox} = api.createInstrument(InstrumentFactories.Cubed)
            cut = instrumentBox.cutoff
            cut.setValue(cutoff)
            instrumentBox.resonance.setValue(.66)
            instrumentBox.envMod.setValue(.54)
            instrumentBox.decay.setValue(.42)
            instrumentBox.accent.setValue(.66)
            instrumentBox.waveform.setValue(0)
            const region = api.createNoteRegion({trackBox, position: 0, duration, name: "Original Open303 notes"})
            for (const note of notes) {
                const event = api.createNoteEvent({
                    owner: region,
                    position: note.position, duration: note.end - note.position,
                    pitch: note.pitch, velocity: note.velocity / 127,
                })
                events.push({
                    position: event.position.getValue(),
                    end: event.position.getValue() + event.duration.getValue(),
                    velocity: Math.round(event.velocity.getValue() * 127),
                    pitch: event.pitch.getValue()
                })
            }
            if (curve.length > 0) publicAutomation(project, audioUnitBox, cut, duration, curve)
            if (kit) {
                const tape = api.createInstrument(InstrumentFactories.Tape)
                const file = AudioFileBox.create(boxGraph, drumUuid, box => box.fileName.setValue(drumsMeta.name))
                api.createNotStretchedRegion({
                    boxGraph, targetTrack: tape.trackBox, audioFileBox: file, position: 0, duration: 32,
                    sample: {...drumsMeta, uuid: UUID.toString(drumUuid)}
                })
            }
        })
        if (JSON.stringify(notes.map(({position, end, velocity, pitch}) => ({position, end, velocity, pitch}))) !== JSON.stringify(events)) {
            throw new Error("Note events changed in the graph")
        }
        return {project, cut, events}
    }

    const exportSection = (duration: number) => ({
        type: "song" as const, key: "relay", label: "Red Desert Relay", start: 0, end: duration,
        tail: false, passes: 1 as const
    })
    async function render(name: string, notes: Note[], duration: number, cutoff: number, curve: number[][] = [], kit = false) {
        const {project} = create(notes, duration, cutoff, curve, kit)
        try {
            const data = await OfflineEngineRenderer.renderSection(
                project, Option.None, exportSection(duration), new DefaultObservableValue(0),
                AbortSignal.timeout(20000), rate
            )
            const mono = new Float32Array(data.numberOfFrames)
            for (let i = 0; i < mono.length; i++) mono[i] = (data.frames[0][i] + data.frames[1][i]) * .5
            await put(name, mono)
            return {frames: data.numberOfFrames, rate: data.sampleRate}
        } finally {
            project.terminate()
        }
    }

    const curve = Array.from({length: 256}, (_, i) => [240 * i, cutoffAt(i / 8)])
    const main = await render("cubed-automated.f32", fixture.notes, fixture.duration, cutoffAt(0), curve)
    await render("cubed-fixed.f32", fixture.notes, fixture.duration, cutoffAt(0))
    await render("cubed-with-808.f32", fixture.notes, fixture.duration, cutoffAt(0), curve, true)

    // Isolate MIDI velocity and legato on fixed-cutoff notes to identify the sound of each.
    const diagnostic = [
        {position: 240, end: 1030, pitch: 41, velocity: 115},
        {position: 3840, end: 4804, pitch: 41, velocity: 82},
        {position: 4800, end: 6420, pitch: 53, velocity: 82}
    ]
    await render("articulation.f32", diagnostic, 7680, .38)
    const noAccent = diagnostic.map((note, index) => index === 0 ? {...note, velocity: 83} : note)
    await render("no-accent.f32", noAccent, 7680, .38)
    const noSlide = diagnostic.map((note, index) => index === 1 ? {...note, end: 4796} : note)
    await render("no-slide.f32", noSlide, 7680, .38)

    const liveNotes = Array.from({length: 32}, (_, i) => ({
        position: i * 240, end: i * 240 + 175, pitch: 41, velocity: 100
    }))
    await context.resume()
    const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
    async function spectralRatio(analyser: AnalyserNode) {
        const spectrum = new Float32Array(analyser.frequencyBinCount)
        const ratios = []
        for (let i = 0; i < 12; i++) {
            await sleep(26)
            analyser.getFloatFrequencyData(spectrum)
            const power = (low: number, high: number) => spectrum.reduce((sum, value, bin) => {
                const hz = bin * rate / analyser.fftSize
                return hz >= low && hz < high ? sum + Math.pow(10, value / 10) : sum
            }, 0)
            const low = power(70, 380)
            if (low > 1e-9) ratios.push(10 * Math.log10(power(900, 2600) / low))
        }
        return ratios.sort((a, b) => a - b)[Math.floor(ratios.length / 2)] ?? null
    }
    // Real-time proof for both a knob edit and a cutoff ramp on the transport.
    async function liveProbe(scheduled: boolean) {
        const ramp = scheduled ? [[0, .19], [1440, .19], [1920, .82], [7679, .82]] : []
        const {project, cut} = create(liveNotes, 7680, .19, ramp)
        const node = project.startAudioWorklet()
        await node.isReady()
        const analyser = context.createAnalyser()
        analyser.fftSize = 4096
        node.connect(analyser)
        node.play()
        try {
            await sleep(230)
            const positionBefore = node.position.getValue()
            const playedWhileClosed = node.isPlaying.getValue()
            const closedRatio = await spectralRatio(analyser)
            if (!scheduled) project.editing.modify(() => cut.setValue(.82))
            const applied = cut.getValue()
            await sleep(scheduled ? 700 : 180)
            const openedRatio = await spectralRatio(analyser)
            const positionAfter = node.position.getValue()
            const playedWhileOpen = node.isPlaying.getValue()
            return {positionBefore, positionAfter, closedRatio, openedRatio, applied, playedWhileClosed, playedWhileOpen}
        } finally {
            node.stop()
            node.disconnect(analyser)
            project.terminate()
        }
    }
    const live = await liveProbe(false)
    const scheduled = await liveProbe(true)
    await context.close()
    browser.result = {
        sdk: OPENDAW_SDK_VERSION, main, notes: fixture.notes.length,
        accents: fixture.accents, slides: fixture.slideIndices.length, automationPoints: curve.length,
        live, scheduled
    }
}

run().catch(error => {
    browser.failure = error.stack ?? String(error)
    console.error(error)
})
