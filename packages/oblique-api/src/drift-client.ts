type DriftReady = {
  api: 'ready' | 'not_ready';
  superdirt: 'ready' | 'not_ready';
  osc: 'ready' | 'not_ready';
  samples: 'ready' | 'not_ready';
  runtimeMode: 'api_only' | 'full_runtime';
};

type BridgeResult = {
  status: 'accepted' | 'degraded' | 'failed' | 'disabled';
  runtimeMode: 'api_only' | 'full_runtime';
  message: string;
};

const DEFAULT_READY: DriftReady = {
  api: 'not_ready',
  superdirt: 'not_ready',
  osc: 'not_ready',
  samples: 'not_ready',
  runtimeMode: 'api_only',
};

const simpleDriftConfig = (roomName: string, prompt: string) => ({
  meta: {
    version: '1.0',
    title: `${roomName} live morph`,
    cps: 0.82,
    resetCycle: true,
  },
  root: {
    type: 'layer',
    instrument: 'bd',
    source: {
      type: 'pattern',
      pattern: '0 ~ 1 ~',
    },
    params: {
      gain: 0.75,
      room: 0.4,
      accelerate: 0.02,
      note: 0,
      prompt,
    },
  },
});

export class DriftBridge {
  constructor(private readonly baseUrl: string | null) {}

  enabled(): boolean {
    return Boolean(this.baseUrl);
  }

  async ready(): Promise<DriftReady> {
    if (!this.baseUrl) {
      return DEFAULT_READY;
    }

    try {
      const response = await fetch(new URL('/ready', this.baseUrl), {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        return DEFAULT_READY;
      }
      const payload = (await response.json()) as Partial<DriftReady>;
      return {
        api: payload.api === 'ready' ? 'ready' : 'not_ready',
        superdirt: payload.superdirt === 'ready' ? 'ready' : 'not_ready',
        osc: payload.osc === 'ready' ? 'ready' : 'not_ready',
        samples: payload.samples === 'ready' ? 'ready' : 'not_ready',
        runtimeMode: payload.runtimeMode === 'full_runtime' ? 'full_runtime' : 'api_only',
      };
    } catch {
      return DEFAULT_READY;
    }
  }

  async evolve(roomName: string, prompt: string): Promise<BridgeResult> {
    if (!this.baseUrl) {
      return {
        status: 'disabled',
        runtimeMode: 'api_only',
        message: 'Drift bridge is disabled for this preview environment.',
      };
    }

    const ready = await this.ready();
    if (ready.api !== 'ready') {
      return {
        status: 'failed',
        runtimeMode: ready.runtimeMode,
        message: 'Drift API is unavailable. Room evolved in preview mode only.',
      };
    }

    if (ready.runtimeMode !== 'full_runtime') {
      return {
        status: 'degraded',
        runtimeMode: ready.runtimeMode,
        message: 'Drift bridge is reachable, but the full runtime is not ready yet.',
      };
    }

    try {
      const response = await fetch(new URL('/morph', this.baseUrl), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(simpleDriftConfig(roomName, prompt)),
      });

      if (!response.ok) {
        return {
          status: 'degraded',
          runtimeMode: ready.runtimeMode,
          message: `Drift runtime rejected the morph (${response.status}).`,
        };
      }

      return {
        status: 'accepted',
        runtimeMode: ready.runtimeMode,
        message: 'Drift accepted the room evolution and refreshed the live pattern.',
      };
    } catch (error) {
      return {
        status: 'failed',
        runtimeMode: ready.runtimeMode,
        message: error instanceof Error ? error.message : 'Drift bridge request failed.',
      };
    }
  }
}
