import { GoogleGenAI, Type } from '@google/genai';
import { generateContentResilient } from './geminiResilient.ts';
import type { AspectRatio, PromptAssistantResult } from '../src/types/studio.ts';

function getGeminiClient(overrideKey?: string | null): GoogleGenAI {
  const apiKey =
    overrideKey && overrideKey !== 'MY_GEMINI_API_KEY'
      ? overrideKey.trim()
      : process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'Add a Google Gemini API key in API Vault to use the Prompt Assistant.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export type AssistantAction =
  | 'enhance'
  | 'rewrite'
  | 'variations'
  | 'negative'
  | 'suggestions';

export async function runPromptAssistant(params: {
  action: AssistantAction;
  prompt: string;
  category?: string;
  targetStyle?: string;
  providerName?: string;
  apiKey?: string | null;
}): Promise<PromptAssistantResult> {
  const ai = getGeminiClient(params.apiKey);
  const baseContext = [
    `User prompt: "${params.prompt.trim()}"`,
    params.category ? `Target category: ${params.category}` : '',
    params.targetStyle ? `Desired visual style: ${params.targetStyle}` : '',
    params.providerName ? `Target video model/provider: ${params.providerName}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  if (params.action === 'enhance') {
    const response = await generateContentResilient(ai, {
      contents: `Transform this video concept into one cohesive, production-grade AI video generation prompt (70-120 words). Include lighting, surface textures, volumetric depth, lens/camera dynamics, motion pacing, and conclude with clean exclusions ("No text, no logos, no watermark."). Return ONLY the enhanced prompt text without quotation marks or preamble.\n\n${baseContext}`,
      config: {
        systemInstruction:
          'You are a senior cinematography director and AI video prompt engineer. Write vivid, physically grounded, artifact-free prompts optimized for modern generative video models.',
      },
    });
    const text = response.text?.trim();
    if (!text) {
      throw new Error('The AI Prompt Assistant returned an empty response.');
    }
    return { enhancedPrompt: text };
  }

  if (params.action === 'rewrite') {
    const response = await generateContentResilient(ai, {
      contents: `Rewrite the following video prompt with a refined editorial angle, stronger spatial composition, and deliberate motion choreography${params.targetStyle ? ` tailored to a ${params.targetStyle} aesthetic` : ''}. Return ONLY the rewritten prompt text without quotation marks.\n\n${baseContext}`,
      config: {
        systemInstruction:
          'You are an executive commercial film director rewriting prompts for clarity, temporal stability, and atmospheric fidelity.',
      },
    });
    const text = response.text?.trim();
    if (!text) {
      throw new Error('The AI Prompt Assistant returned an empty response.');
    }
    return { rewrittenPrompt: text };
  }

  if (params.action === 'negative') {
    const response = await generateContentResilient(ai, {
      contents: `Generate a concise, comma-separated negative prompt specifically designed to prevent temporal flickering, morphing artifacts, text/watermarks, and unwanted distortions for this video concept. Return ONLY the comma-separated negative terms.\n\n${baseContext}`,
      config: {
        systemInstruction:
          'You specialize in temporal stability and artifact suppression for generative video models.',
      },
    });
    const text = response.text?.trim();
    if (!text) {
      throw new Error('The AI Prompt Assistant returned an empty response.');
    }
    return { negativePrompt: text };
  }

  if (params.action === 'variations') {
    const response = await generateContentResilient(ai, {
      contents: `Create 3 distinct creative video prompt variations based on this concept. Variation 1 should emphasize architectural/macro detail, Variation 2 should emphasize dynamic camera choreography, and Variation 3 should emphasize atmospheric lighting and mood.\n\n${baseContext}`,
      config: {
        systemInstruction:
          'You are a creative director providing three distinct production treatments for a video brief.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            variations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING, description: 'Short 2-4 word treatment name.' },
                  focus: { type: Type.STRING, description: 'Primary cinematographic focus.' },
                  prompt: { type: Type.STRING, description: 'Complete ready-to-generate video prompt.' },
                },
                required: ['title', 'focus', 'prompt'],
              },
            },
          },
          required: ['variations'],
        },
      },
    });
    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      variations?: Array<{ title: string; focus: string; prompt: string }>;
    };
    return { variations: parsed.variations ?? [] };
  }

  // suggestions
  const response = await generateContentResilient(ai, {
    contents: `Analyze this video prompt and recommend the best camera movement, motion intensity, visual style, and aspect ratio.\n\n${baseContext}`,
    config: {
      systemInstruction:
        'You are a director of photography recommending technical production settings for generative video.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          cameraMovement: {
            type: Type.STRING,
            description: 'One of: Static Tripod, Slow Dolly In, Orbit Left, Aerial Crane Up, Smooth Tracking Shot, Macro Pan, Handheld Drift',
          },
          motionIntensity: {
            type: Type.STRING,
            description: 'One of: low, medium, high',
          },
          visualStyle: {
            type: Type.STRING,
            description: 'One of: Photorealistic Cinema, Architectural Minimal, Anamorphic 35mm, Abstract Motion Design, Studio Product Macro, Moody Chiaroscuro',
          },
          recommendedAspectRatio: {
            type: Type.STRING,
            description: 'One of: 16:9, 9:16, 1:1, 4:3',
          },
          rationale: {
            type: Type.STRING,
            description: 'Concise 1-sentence technical rationale.',
          },
        },
        required: [
          'cameraMovement',
          'motionIntensity',
          'visualStyle',
          'recommendedAspectRatio',
          'rationale',
        ],
      },
    },
  });
  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    cameraMovement?: string;
    motionIntensity?: string;
    visualStyle?: string;
    recommendedAspectRatio?: string;
    rationale?: string;
  };
  const intensity =
    parsed.motionIntensity === 'low' || parsed.motionIntensity === 'high'
      ? parsed.motionIntensity
      : 'medium';
  const ratio: AspectRatio =
    parsed.recommendedAspectRatio === '9:16' ||
    parsed.recommendedAspectRatio === '1:1' ||
    parsed.recommendedAspectRatio === '4:3'
      ? parsed.recommendedAspectRatio
      : '16:9';

  return {
    suggestions: {
      cameraMovement: parsed.cameraMovement || 'Slow Dolly In',
      motionIntensity: intensity,
      visualStyle: parsed.visualStyle || 'Photorealistic Cinema',
      recommendedAspectRatio: ratio,
      rationale: parsed.rationale || 'Balanced framing and controlled camera motion preserve visual fidelity.',
    },
  };
}
