import type { RoomSceneProvider, SceneGenerationInput, SceneGenerationResult } from './room-scene-provider.js';

const pickPreset = (scenePrompt: string): Omit<SceneGenerationResult, 'backdropPrompt' | 'provider'> => {
  const prompt = scenePrompt.toLowerCase();

  if (prompt.includes('forest') || prompt.includes('creek') || prompt.includes('moss')) {
    return {
      backdropImageUrl: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1600&q=80',
      animationMode: 'haze',
      accentColor: '#7FCB8E',
    };
  }

  if (prompt.includes('station') || prompt.includes('space') || prompt.includes('orbital')) {
    return {
      backdropImageUrl: 'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1600&q=80',
      animationMode: 'shimmer',
      accentColor: '#84C7FF',
    };
  }

  if (prompt.includes('desert') || prompt.includes('dust') || prompt.includes('relay')) {
    return {
      backdropImageUrl: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1600&q=80',
      animationMode: 'parallax',
      accentColor: '#FF7A5C',
    };
  }

  if (prompt.includes('coffee') || prompt.includes('cafe') || prompt.includes('living room')) {
    return {
      backdropImageUrl: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=1600&q=80',
      animationMode: 'still',
      accentColor: '#D6A663',
    };
  }

  return {
    backdropImageUrl: 'https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=1600&q=80',
    animationMode: 'still',
    accentColor: '#C7FF45',
  };
};

export class SeededRoomSceneProvider implements RoomSceneProvider {
  readonly name = 'seeded' as const;

  async generateScene(input: SceneGenerationInput): Promise<SceneGenerationResult> {
    const preset = pickPreset(input.scenePrompt);
    return {
      ...preset,
      backdropPrompt: `${input.roomName}: ${input.scenePrompt} Music intent: ${input.musicPrompt}`,
      provider: this.name,
    };
  }
}
