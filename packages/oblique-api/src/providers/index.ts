import { GeminiRoomSceneProvider } from './gemini-room-scene-provider.js';
import { OpenAIRoomSceneProvider } from './openai-room-scene-provider.js';
import type { RoomSceneProvider, SceneProviderName } from './room-scene-provider.js';
import { SeededRoomSceneProvider } from './seeded-room-scene-provider.js';

const sceneProviders: Record<SceneProviderName, RoomSceneProvider> = {
  seeded: new SeededRoomSceneProvider(),
  openai: new OpenAIRoomSceneProvider(),
  gemini: new GeminiRoomSceneProvider(),
};

export const getRoomSceneProvider = (providerName: string | undefined): RoomSceneProvider => {
  if (!providerName) {
    return sceneProviders.seeded;
  }

  return sceneProviders[providerName as SceneProviderName] ?? sceneProviders.seeded;
};
