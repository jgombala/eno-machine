import type { RoomSceneProvider, SceneGenerationInput, SceneGenerationResult } from './room-scene-provider.js';

export class GeminiRoomSceneProvider implements RoomSceneProvider {
  readonly name = 'gemini' as const;

  async generateScene(input: SceneGenerationInput): Promise<SceneGenerationResult> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('Missing GEMINI_API_KEY');
    }

    const prompt = [
      `Create a cinematic environment image for a generative music room named "${input.roomName}".`,
      `Scene: ${input.scenePrompt}.`,
      `Music direction: ${input.musicPrompt}.`,
      'No text, no UI, no overlays, no logos. Emphasize atmosphere, lighting, and spatial depth.',
    ].join(' ');

    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-image-preview:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: prompt }],
            },
          ],
        }),
      },
    );

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Gemini image generation failed (${response.status}): ${body}`);
    }

    const payload = await response.json();
    const parts = payload?.candidates?.[0]?.content?.parts ?? [];
    const imagePart = parts.find((part: { inlineData?: { data?: string; mimeType?: string } }) => part.inlineData?.data);
    const textPart = parts.find((part: { text?: string }) => part.text);

    if (!imagePart?.inlineData?.data || !imagePart.inlineData.mimeType) {
      throw new Error('Gemini image generation returned no inline image data');
    }

    return {
      backdropImageUrl: `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`,
      backdropPrompt: textPart?.text ?? prompt,
      animationMode: 'still',
      accentColor: '#84C7FF',
      provider: this.name,
    };
  }
}
