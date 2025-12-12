import { GoogleGenAI, Type, Schema, Modality } from "@google/genai";
import { StudyMaterialResponse, GenerationMode } from "../types";

const MODEL_NAME = "gemini-2.5-flash";
const TTS_MODEL_NAME = "gemini-2.5-flash-preview-tts";

const getSystemInstruction = (mode: GenerationMode, language: string): string => {
  const base = `You are an expert AI Study Mentor. Your goal is to analyze the provided content (text or images) and generate specific study materials. 
  IMPORTANT: Generate the content strictly in ${language}, but keep all JSON object keys (like 'question', 'answer', 'summary') in English.`;
  
  switch (mode) {
    case GenerationMode.QUIZ:
      return `${base} Focus strictly on assessment. Generate challenging MCQs and conceptual short questions in ${language} to test understanding deeply.`;
    case GenerationMode.FLOWCHART:
      return `${base} Focus on structural relationships. Create a Mermaid.js flowchart syntax that represents the processes or hierarchy in the content. node labels can be in ${language}.`;
    case GenerationMode.VOICE_NOTE:
      return `${base} Act as a podcast host. Create a conversational, engaging, and clear script in ${language} that explains the material to a student listening on the go. Start directly with the content, no 'Here is your script' intros.`;
    case GenerationMode.SLIDESHOW:
      return `${base} Act as a presentation designer. Create a structured slideshow in ${language} with clear titles, concise bullet points, and speaker notes.`;
    case GenerationMode.SIMULATION:
      return `${base} Create a 'Thought Experiment' or 'Real-world Simulation' in ${language}. Describe a scenario where the concepts are applied, the outcome, and the explanation.`;
    case GenerationMode.DETAILED_NOTES:
      return `${base} Create a comprehensive, well-structured Markdown document in ${language} containing detailed notes, examples, and definitions suitable for PDF export.`;
    case GenerationMode.STUDY_GUIDE:
    default:
      return `${base} Create a balanced study guide in ${language} with a summary, diagram analysis (if applicable), and practice questions.`;
  }
};

const getResponseSchema = (mode: GenerationMode): Schema => {
  // Common definitions
  const mcqSchema = {
    type: Type.OBJECT,
    properties: {
      question: { type: Type.STRING },
      options: { type: Type.ARRAY, items: { type: Type.STRING } },
      correctOptionIndex: { type: Type.INTEGER },
      explanation: { type: Type.STRING },
    },
    required: ["question", "options", "correctOptionIndex", "explanation"],
  };

  const shortQSchema = {
    type: Type.OBJECT,
    properties: {
      question: { type: Type.STRING },
      answer: { type: Type.STRING },
    },
    required: ["question", "answer"],
  };

  switch (mode) {
    case GenerationMode.QUIZ:
      return {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING, enum: [GenerationMode.QUIZ] },
          mcqs: { type: Type.ARRAY, items: mcqSchema, description: "Generate 10 challenging MCQs." },
          shortQuestions: { type: Type.ARRAY, items: shortQSchema, description: "Generate 5 short concept questions." },
        },
        required: ["type", "mcqs", "shortQuestions"],
      };

    case GenerationMode.FLOWCHART:
      return {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING, enum: [GenerationMode.FLOWCHART] },
          flowchartCode: { type: Type.STRING, description: "Valid Mermaid.js graph TD or flowchart LR code. Do not include markdown ticks." },
          flowchartExplanation: { type: Type.STRING, description: "A brief textual explanation of the flow." },
        },
        required: ["type", "flowchartCode", "flowchartExplanation"],
      };

    case GenerationMode.VOICE_NOTE:
      return {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING, enum: [GenerationMode.VOICE_NOTE] },
          voiceScript: { type: Type.STRING, description: "A natural, conversational script suitable for reading aloud." },
          estimatedDuration: { type: Type.STRING, description: "e.g., '2 minutes'" },
        },
        required: ["type", "voiceScript", "estimatedDuration"],
      };

    case GenerationMode.SLIDESHOW:
      return {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING, enum: [GenerationMode.SLIDESHOW] },
          slides: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                bulletPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                speakerNotes: { type: Type.STRING },
              },
              required: ["title", "bulletPoints", "speakerNotes"],
            },
            description: "Generate 5-8 slides covering the content."
          },
        },
        required: ["type", "slides"],
      };

    case GenerationMode.SIMULATION:
      return {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING, enum: [GenerationMode.SIMULATION] },
          simulationScenario: { type: Type.STRING, description: "Description of a real-world scenario or thought experiment." },
          simulationOutcome: { type: Type.STRING, description: "What happens in this scenario based on the concepts." },
          summary: { type: Type.STRING, description: "Brief context." }
        },
        required: ["type", "simulationScenario", "simulationOutcome", "summary"],
      };

    case GenerationMode.DETAILED_NOTES:
      return {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING, enum: [GenerationMode.DETAILED_NOTES] },
          detailedNotes: { type: Type.STRING, description: "Rich markdown text with headings, bold text, lists, and examples." },
        },
        required: ["type", "detailedNotes"],
      };

    case GenerationMode.STUDY_GUIDE:
    default:
      return {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING, enum: [GenerationMode.STUDY_GUIDE] },
          summary: { type: Type.STRING },
          diagramExplanation: { type: Type.STRING },
          mcqs: { type: Type.ARRAY, items: mcqSchema },
          shortQuestions: { type: Type.ARRAY, items: shortQSchema },
        },
        required: ["type", "summary", "mcqs", "shortQuestions"],
      };
  }
};

export const generateStudyMaterial = async (
  inputType: 'text' | 'image',
  content: string,
  mode: GenerationMode = GenerationMode.STUDY_GUIDE,
  language: string = 'English'
): Promise<StudyMaterialResponse> => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error("API Key is missing. Please check your environment variables.");
  }

  const ai = new GoogleGenAI({ apiKey });

  const systemInstruction = getSystemInstruction(mode, language);
  const responseSchema = getResponseSchema(mode);

  try {
    const parts: any[] = [];

    if (inputType === 'image') {
      const base64Data = content.includes('base64,') ? content.split('base64,')[1] : content;
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: base64Data,
        },
      });
      parts.push({ text: `Analyze this content and generate a ${mode.replace('_', ' ').toLowerCase()} in ${language}.` });
    } else {
      parts.push({ text: content });
      parts.push({ text: `Analyze this text and generate a ${mode.replace('_', ' ').toLowerCase()} in ${language}.` });
    }

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: { parts },
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: responseSchema,
      },
    });

    const jsonText = response.text;
    if (!jsonText) {
      throw new Error("No response generated from the model.");
    }

    return JSON.parse(jsonText) as StudyMaterialResponse;
  } catch (error) {
    console.error("Gemini API Error:", error);
    throw error;
  }
};

export const generateSpeech = async (text: string): Promise<string> => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) throw new Error("API Key missing");
  
  const ai = new GoogleGenAI({ apiKey });
  
  // Truncate text if it's too long for TTS in one go
  // Gemini TTS auto-detects language from the text content.
  
  const response = await ai.models.generateContent({
    model: TTS_MODEL_NAME,
    contents: {
      parts: [{ text: text }]
    },
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) throw new Error("Failed to generate speech");
  
  return base64Audio;
};