export interface MCQ {
  question: string;
  options: string[];
  correctOptionIndex: number;
  explanation: string;
}

export interface ShortQuestion {
  question: string;
  answer: string;
}

export interface Slide {
  title: string;
  bulletPoints: string[];
  speakerNotes: string;
}

export enum GenerationMode {
  STUDY_GUIDE = 'STUDY_GUIDE',
  QUIZ = 'QUIZ',
  FLOWCHART = 'FLOWCHART',
  VOICE_NOTE = 'VOICE_NOTE',
  SLIDESHOW = 'SLIDESHOW',
  SIMULATION = 'SIMULATION',
  DETAILED_NOTES = 'DETAILED_NOTES'
}

export interface StudyMaterialResponse {
  type: GenerationMode;
  
  // Common / Study Guide
  summary?: string;
  diagramExplanation?: string;
  
  // Quiz
  mcqs?: MCQ[];
  shortQuestions?: ShortQuestion[];
  
  // Flowchart
  flowchartCode?: string; // Mermaid syntax
  flowchartExplanation?: string;
  
  // Voice Note
  voiceScript?: string;
  estimatedDuration?: string;
  
  // Slideshow
  slides?: Slide[];
  
  // Simulation
  simulationScenario?: string;
  simulationOutcome?: string;
  
  // Detailed Notes
  detailedNotes?: string;
}

export enum ContentType {
  SUMMARY = 'SUMMARY',
  DIAGRAM = 'DIAGRAM',
  QUIZ = 'QUIZ',
  FLOWCHART = 'FLOWCHART',
  VOICE = 'VOICE',
  SLIDES = 'SLIDES',
  SIMULATION = 'SIMULATION',
  NOTES = 'NOTES'
}