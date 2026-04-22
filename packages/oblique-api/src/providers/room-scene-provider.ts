export type SceneProviderName = 'seeded' | 'openai' | 'gemini';

export type SceneGenerationInput = {
  roomName: string;
  scenePrompt: string;
  musicPrompt: string;
};

export type SceneGenerationResult = {
  backdropImageUrl: string;
  backdropPrompt: string;
  animationMode: 'parallax' | 'haze' | 'shimmer' | 'still';
  accentColor: string;
  provider: SceneProviderName;
};

export interface RoomSceneProvider {
  readonly name: SceneProviderName;
  generateScene(input: SceneGenerationInput): Promise<SceneGenerationResult>;
}
