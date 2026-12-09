"""Serve the development room on loopback with isolation for audio worklets."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent / "src"
OPENDAW_MOUNT = ROOT / "room/generated/opendaw"
OPENDAW_OUTPUT = ROOT.parents[2] / ".cache/obliq-stock-rack/dist"
REPO = ROOT.parents[2]
REFERENCES = REPO / "_docs/obliq_magenta_spike/references"
LEGACY_REFERENCES = REPO / ".cache/relay-references"
RELAY_AUDIO = REPO / "_docs/obliq_magenta_spike"
LISTENING_OUTPUT = REPO / ".cache/relay-listening"


def reference(filename):
    path = REFERENCES / filename
    return path if path.is_file() else LEGACY_REFERENCES / filename


LISTENING_MEDIA = {
    "metro.mp4": reference("DdMYmpMOP0U.mp4"),
    "intercom.mp4": reference("DdrDo4_ulkx.mp4"),
    "intercom-reference.wav": RELAY_AUDIO / "intercom-reconstruction/intercom-reference.wav",
    "intercom-reconstruction.wav": RELAY_AUDIO / "intercom-reconstruction/intercom-reconstruction.wav",
    "relay-live-intercom.wav": RELAY_AUDIO / "intercom-reconstruction/relay-live.wav",
    "telemetry.mp4": reference("DeTB8NtTvOj.mp4"),
    "wobbles.mp4": reference("Deo3kxCzNfi.mp4"),
    "wobbles-reference.wav": RELAY_AUDIO / "red-desert-original/wobbles-reference.wav",
    "glass-chamber.wav": RELAY_AUDIO / "red-desert-original/glass-chamber.wav",
    "open303.wav": RELAY_AUDIO / "relay_open303_audition.wav",
    "arrangement.wav": RELAY_AUDIO / "arrangement-ab/B_phrase_and_answer.wav",
    "kick-a.wav": LISTENING_OUTPUT / "kick-a.wav",
    "kick-b.wav": LISTENING_OUTPUT / "kick-b.wav",
    "kick-spectrogram.png": RELAY_AUDIO / "kick-ab/kick-spectrogram.png",
    "spectrogram.png": RELAY_AUDIO / "audio-ears/relay-dual-reference.png",
    "tone-a.wav": RELAY_AUDIO / "metro-tone/tone-a.wav",
    "tone-b.wav": RELAY_AUDIO / "metro-tone/tone-b.wav",
    "tone-c.wav": RELAY_AUDIO / "metro-tone/tone-c.wav",
    "tone-d.wav": RELAY_AUDIO / "metro-tone/tone-d.wav",
    "tone-e.wav": RELAY_AUDIO / "metro-tone/tone-e.wav",
    "tone-f.wav": RELAY_AUDIO / "metro-tone/tone-f.wav",
    "tone-g.wav": RELAY_AUDIO / "metro-tone/tone-g.wav",
    "metro-low-mid.wav": RELAY_AUDIO / "metro-tone/metro-low-mid.wav",
    "waveshaper-bypass.wav": RELAY_AUDIO / "metro-tone/opendaw/waveshaper-bypass.wav",
    "waveshaper-hardclip.wav": RELAY_AUDIO / "metro-tone/opendaw/waveshaper-hardclip.wav",
    "clip-one.wav": RELAY_AUDIO / "metro-tone/opendaw/clip-one.wav",
    "telemetry-reference.wav": RELAY_AUDIO / "telemetry/telemetry-reference.wav",
    "telemetry-draft.wav": RELAY_AUDIO / "telemetry/telemetry-draft.wav",
    "telemetry-audition.wav": RELAY_AUDIO / "telemetry/telemetry-audition.wav",
    "telemetry-asymmetric.wav": RELAY_AUDIO / "telemetry/telemetry-asymmetric.wav",
    "telemetry-fold.wav": RELAY_AUDIO / "telemetry/telemetry-fold.wav",
    "telemetry-crunch.wav": RELAY_AUDIO / "telemetry/telemetry-crunch.wav",
    "telemetry-openrb.wav": RELAY_AUDIO / "telemetry/telemetry-openrb.wav",
    "telemetry-resonant-openrb.wav": RELAY_AUDIO / "telemetry/telemetry-resonant-openrb.wav",
    "telemetry-shared-openrb.wav": RELAY_AUDIO / "telemetry/telemetry-shared-openrb.wav",
    "telemetry-shared-echo.wav": RELAY_AUDIO / "telemetry/telemetry-shared-echo.wav",
    "telemetry-break-reference.wav": RELAY_AUDIO / "telemetry/telemetry-break-reference.wav",
    "telemetry-break-focus.wav": RELAY_AUDIO / "telemetry/telemetry-break-focus.wav",
    "telemetry-break-pause.wav": RELAY_AUDIO / "telemetry/telemetry-break-pause.wav",
    "telemetry-room-reference.wav": RELAY_AUDIO / "telemetry/telemetry-room-reference.wav",
    "telemetry-room-voices.wav": RELAY_AUDIO / "telemetry/telemetry-room-voices.wav",
    "telemetry-reset-reference.wav": RELAY_AUDIO / "telemetry-reset/reset-reference.wav",
    "fault-pressure.wav": RELAY_AUDIO / "red-desert-original/fault-pressure.wav",
    "fault-pressure-bursts.wav": RELAY_AUDIO / "red-desert-original/fault-pressure-bursts.wav",
    "telemetry-reset-industrial.wav": RELAY_AUDIO / "telemetry-reset/reset-industrial.wav",
    "telemetry-break-grit-industrial.wav": RELAY_AUDIO / "telemetry-reset/break-grit-industrial.wav",
    "telemetry-spectrum-reconstruction.wav": RELAY_AUDIO / "telemetry-reset/telemetry-spectrum-reconstruction.wav",
}


class IsolatedRoomHandler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        local = Path(super().translate_path(path))
        if local.parent == ROOT / "listening-media" and local.name in LISTENING_MEDIA:
            return str(LISTENING_MEDIA[local.name])
        if local.is_relative_to(OPENDAW_MOUNT):
            return str(OPENDAW_OUTPUT / local.relative_to(OPENDAW_MOUNT))
        return str(local)

    def end_headers(self):
        path = urlsplit(self.path).path
        if (path in {"/", "/index.html", "/app.js", "/styles.css", "/listening-lab"} or
                path.startswith("/listening-lab/") or (path.startswith("/room/") and path.endswith(".js"))):
            self.send_header("Cache-Control", "no-store")
        elif path.startswith("/room/"):
            self.send_header("Cache-Control", "no-cache")
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        super().end_headers()


if __name__ == "__main__":
    port = int(os.environ.get("OBLIQ_ROOM_PORT", "4173"))
    handler = partial(IsolatedRoomHandler, directory=ROOT)
    with ThreadingHTTPServer(("127.0.0.1", port), handler) as server:
        print(f"Obliq room preview at http://127.0.0.1:{port}/", flush=True)
        server.serve_forever()
