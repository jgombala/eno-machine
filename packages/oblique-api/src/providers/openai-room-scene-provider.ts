import type { RoomSceneProvider, SceneGenerationInput, SceneGenerationResult } from './room-scene-provider.js';

export class OpenAIRoomSceneProvider implements RoomSceneProvider {
  readonly name = 'openai' as const;

  async generateScene(input: SceneGenerationInput): Promise<SceneGenerationResult> {
    return {
      backdropImageUrl: 'https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=1600&q=80',
      backdropPrompt: `OPENAI room scene stub for ${input.roomName}: ${input.scenePrompt}. Musical direction: ${input.musicPrompt}.`,
      animationMode: 'still',
      accentColor: '#C7FF45',
      provider: this.name,
    };
  }
}
