// Headless SuperDirt bootstrap for Drift dev
// Configure via env:
// - DIRT_OSC_PORT (default 57120)
// - DIRT_SAMPLE_PATHS (colon-separated absolute paths)

(
var oscPort;
var controlPort;
var samplePaths;
var args;

args = thisProcess.argv;
oscPort = (args.size > 0).if({ args.at(0) }, { "57120" }).asInteger;
controlPort = (args.size > 1).if({ args.at(1) }, { "57130" }).asInteger;
samplePaths = (args.size > 2).if({ args.at(2) }, { nil });

s.options.numOutputBusChannels = 2;
s.options.numInputBusChannels = 2;
s.options.memSize = 8192 * 16;
s.options.maxNodes = 1024 * 8;
s.options.sampleRate = 48000;
s.options.numBuffers = 32768;
s.options.numWireBufs = 256;

s.waitForBoot({
  ~dirt = SuperDirt(2, s);
  ~dirt.loadSoundFiles;

  if (samplePaths.notNil) {
    samplePaths.split($:).do { |path|
      if (path.size > 0) {
        var pathStr = path.asString;
        var loadPath = pathStr;
        if (pathStr.find($*).isNil) {
          loadPath = pathStr ++ "/*";
        };
        ("Loading samples from " ++ loadPath).postln;
        ~dirt.loadSoundFiles(loadPath, true);
      };
    };
  };

  ~dirt.start(oscPort, 0!12);
  ~dirt.receiveAction = { |msg| msg.postln };
  ~strudelLimiter = {
    var input = In.ar(0, 2);
    var limited = Compander.ar(
      input,
      input,
      thresh: (-24).dbamp,
      slopeBelow: 1.0,
      slopeAbove: (1/12),
      clampTime: 0.003,
      relaxTime: 0.25
    );
    ReplaceOut.ar(0, limited * 1.5);
  }.play(target: s, addAction: \addAfter);

  "Strudel-style master limiter active".postln;
  OSCdef(\dirtLoad, { |msg|
    var paths = msg.copyRange(1, msg.size - 1);
    paths.do { |path|
      if (path.notNil) {
        var pathStr = path.asString;
        var loadPath = pathStr;
        if (pathStr.find($*).isNil) {
          loadPath = pathStr ++ "/*";
        };
        ("Loading samples from " ++ loadPath).postln;
        ~dirt.loadSoundFiles(loadPath, true);
      };
    };
  }, '/dirt/load', recvPort: controlPort);

  OSCdef(\dirtSynthInfo, { |msg, time, addr|
    var info = SynthDescLib.global.synthDescs.keys.asArray.sort;
    var replyPort = (msg.size > 1).if({ msg[1].asInteger }, { addr.port });
    var replyAddr = NetAddr(addr.ip, replyPort);
    replyAddr.sendMsg("/dirt/synths", *info);
  }, '/dirt/synths', recvPort: controlPort);

  OSCdef(\dirtSampleInfo, { |msg, time, addr|
    var info = ~dirt.soundLibrary.buffers.keys.asArray.sort;
    var replyPort = (msg.size > 1).if({ msg[1].asInteger }, { addr.port });
    var replyAddr = NetAddr(addr.ip, replyPort);
    replyAddr.sendMsg("/dirt/samples", *info);
  }, '/dirt/samples', recvPort: controlPort);

  OSCdef(\dirtHush, { |msg|
    s.freeAll;
    "SuperDirt hush: freed all synths".postln;
  }, '/dirt/hush', recvPort: controlPort);
  ("SuperDirt headless ready on port " ++ oscPort).postln;
});
)
