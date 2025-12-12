import React, { useState, useEffect, useRef } from 'react';
import { StudyMaterialResponse, ContentType, GenerationMode } from '../types';
import { BookOpen, CheckCircle, HelpCircle, FileText, ImageIcon, ChevronRight, Check, X, Copy, GitGraph, Mic, MonitorPlay, Activity, Download, Play, Pause, Loader2, Volume2 } from 'lucide-react';
import { generateSpeech } from '../services/geminiService';

declare const mermaid: any;

interface ResultsDisplayProps {
  data: StudyMaterialResponse;
}

// Helpers for Audio Decoding (from Gemini SDK guidelines)
function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number = 24000,
  numChannels: number = 1
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

const ResultsDisplay: React.FC<ResultsDisplayProps> = ({ data }) => {
  const getDefaultTab = () => {
    switch (data.type) {
      case GenerationMode.FLOWCHART: return ContentType.FLOWCHART;
      case GenerationMode.VOICE_NOTE: return ContentType.VOICE;
      case GenerationMode.SLIDESHOW: return ContentType.SLIDES;
      case GenerationMode.SIMULATION: return ContentType.SIMULATION;
      case GenerationMode.DETAILED_NOTES: return ContentType.NOTES;
      case GenerationMode.QUIZ: return ContentType.QUIZ;
      default: return ContentType.SUMMARY;
    }
  };

  const [activeTab, setActiveTab] = useState<ContentType>(getDefaultTab());
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [showExplanation, setShowExplanation] = useState<Record<number, boolean>>({});
  const [revealedShortAnswers, setRevealedShortAnswers] = useState<Record<number, boolean>>({});
  const [isCopied, setIsCopied] = useState(false);
  const [currentSlide, setCurrentSlide] = useState(0);

  // Audio State
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const startTimeRef = useRef<number>(0);
  const pausedAtRef = useRef<number>(0);
  const audioBufferRef = useRef<AudioBuffer | null>(null);

  const mermaidRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeTab === ContentType.FLOWCHART && data.flowchartCode && mermaidRef.current) {
      try {
        mermaid.initialize({ startOnLoad: true, theme: 'neutral' });
        mermaid.run({ nodes: [mermaidRef.current] });
      } catch (e) {
        console.error("Mermaid error", e);
      }
    }
  }, [activeTab, data.flowchartCode]);

  // Stop audio when tab changes or component unmounts
  useEffect(() => {
    return () => stopAudio();
  }, [activeTab]);

  const handleOptionSelect = (qIndex: number, oIndex: number) => {
    if (selectedAnswers[qIndex] !== undefined) return; 
    setSelectedAnswers(prev => ({ ...prev, [qIndex]: oIndex }));
    setShowExplanation(prev => ({ ...prev, [qIndex]: true }));
  };

  const toggleShortAnswer = (index: number) => {
    setRevealedShortAnswers(prev => ({ ...prev, [index]: !prev[index] }));
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy text:', err);
    }
  };

  const handlePrintPDF = () => {
    window.print();
  };

  // Audio Playback Logic
  const initAudioContext = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }
  };

  const stopAudio = () => {
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.stop();
        sourceNodeRef.current.disconnect();
      } catch (e) { /* ignore */ }
      sourceNodeRef.current = null;
    }
    if (audioContextRef.current) {
      pausedAtRef.current = 0; // Reset for simplicity, resuming raw PCM stream is tricky without full implementation
    }
    setIsPlaying(false);
  };

  const handlePlayAudio = async () => {
    if (isPlaying) {
      stopAudio();
      return;
    }

    initAudioContext();
    const ctx = audioContextRef.current!;

    try {
      setIsAudioLoading(true);
      
      // If we don't have the buffer yet, fetch and decode
      if (!audioBufferRef.current && data.voiceScript) {
        const base64Audio = await generateSpeech(data.voiceScript);
        const bytes = decode(base64Audio);
        const buffer = await decodeAudioData(bytes, ctx);
        audioBufferRef.current = buffer;
      }

      if (audioBufferRef.current) {
        const source = ctx.createBufferSource();
        source.buffer = audioBufferRef.current;
        source.connect(ctx.destination);
        source.onended = () => setIsPlaying(false);
        source.start(0);
        sourceNodeRef.current = source;
        setIsPlaying(true);
      }
    } catch (error) {
      console.error("Audio playback error:", error);
      alert("Could not generate audio. Please try again.");
    } finally {
      setIsAudioLoading(false);
    }
  };

  return (
    <div className="bg-[var(--bg-card)] rounded-2xl shadow-xl border border-[var(--border)] overflow-hidden flex flex-col md:flex-row min-h-[600px] transition-colors duration-300">
      
      {/* Sidebar Navigation - Hidden in Print Mode */}
      <div className="no-print w-full md:w-64 bg-[var(--bg-secondary)] border-r border-[var(--border)] flex flex-row md:flex-col overflow-x-auto md:overflow-visible">
        
        {data.summary && (
          <button
            onClick={() => setActiveTab(ContentType.SUMMARY)}
            className={`flex items-center gap-3 p-4 text-sm font-medium transition-colors w-full text-left whitespace-nowrap
              ${activeTab === ContentType.SUMMARY ? 'bg-[var(--bg-card)] text-[var(--primary)] border-l-4 border-[var(--primary)] shadow-sm' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-main)] border-l-4 border-transparent'}
            `}
          >
            <FileText size={18} />
            Summary
          </button>
        )}
        
        {data.detailedNotes && (
          <button
            onClick={() => setActiveTab(ContentType.NOTES)}
            className={`flex items-center gap-3 p-4 text-sm font-medium transition-colors w-full text-left whitespace-nowrap
              ${activeTab === ContentType.NOTES ? 'bg-[var(--bg-card)] text-[var(--primary)] border-l-4 border-[var(--primary)] shadow-sm' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-main)] border-l-4 border-transparent'}
            `}
          >
            <BookOpen size={18} />
            Detailed Notes
          </button>
        )}

        {data.diagramExplanation && (
          <button
            onClick={() => setActiveTab(ContentType.DIAGRAM)}
            className={`flex items-center gap-3 p-4 text-sm font-medium transition-colors w-full text-left whitespace-nowrap
              ${activeTab === ContentType.DIAGRAM ? 'bg-[var(--bg-card)] text-[var(--primary)] border-l-4 border-[var(--primary)] shadow-sm' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-main)] border-l-4 border-transparent'}
            `}
          >
            <ImageIcon size={18} />
            Diagram Analysis
          </button>
        )}

        {data.flowchartCode && (
          <button
            onClick={() => setActiveTab(ContentType.FLOWCHART)}
            className={`flex items-center gap-3 p-4 text-sm font-medium transition-colors w-full text-left whitespace-nowrap
              ${activeTab === ContentType.FLOWCHART ? 'bg-[var(--bg-card)] text-[var(--primary)] border-l-4 border-[var(--primary)] shadow-sm' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-main)] border-l-4 border-transparent'}
            `}
          >
            <GitGraph size={18} />
            Flowchart
          </button>
        )}

        {data.slides && (
          <button
            onClick={() => setActiveTab(ContentType.SLIDES)}
            className={`flex items-center gap-3 p-4 text-sm font-medium transition-colors w-full text-left whitespace-nowrap
              ${activeTab === ContentType.SLIDES ? 'bg-[var(--bg-card)] text-[var(--primary)] border-l-4 border-[var(--primary)] shadow-sm' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-main)] border-l-4 border-transparent'}
            `}
          >
            <MonitorPlay size={18} />
            Slideshow
          </button>
        )}

        {data.voiceScript && (
          <button
            onClick={() => setActiveTab(ContentType.VOICE)}
            className={`flex items-center gap-3 p-4 text-sm font-medium transition-colors w-full text-left whitespace-nowrap
              ${activeTab === ContentType.VOICE ? 'bg-[var(--bg-card)] text-[var(--primary)] border-l-4 border-[var(--primary)] shadow-sm' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-main)] border-l-4 border-transparent'}
            `}
          >
            <Mic size={18} />
            AI Audio Explanation
          </button>
        )}

        {data.simulationScenario && (
          <button
            onClick={() => setActiveTab(ContentType.SIMULATION)}
            className={`flex items-center gap-3 p-4 text-sm font-medium transition-colors w-full text-left whitespace-nowrap
              ${activeTab === ContentType.SIMULATION ? 'bg-[var(--bg-card)] text-[var(--primary)] border-l-4 border-[var(--primary)] shadow-sm' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-main)] border-l-4 border-transparent'}
            `}
          >
            <Activity size={18} />
            Simulation
          </button>
        )}

        {data.mcqs && (
          <button
            onClick={() => setActiveTab(ContentType.QUIZ)}
            className={`flex items-center gap-3 p-4 text-sm font-medium transition-colors w-full text-left whitespace-nowrap
              ${activeTab === ContentType.QUIZ ? 'bg-[var(--bg-card)] text-[var(--primary)] border-l-4 border-[var(--primary)] shadow-sm' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-main)] border-l-4 border-transparent'}
            `}
          >
            <HelpCircle size={18} />
            Practice Quiz
          </button>
        )}

        <div className="mt-auto p-4 border-t border-[var(--border)]">
          <button
            onClick={handlePrintPDF}
            className="flex items-center justify-center gap-2 w-full px-4 py-2 bg-[var(--bg-inverted)] text-[var(--text-inverse)] text-sm font-medium rounded-lg hover:opacity-90 transition-opacity"
          >
            <Download size={16} />
            Download PDF
          </button>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 p-6 md:p-8 overflow-y-auto max-h-[800px] print:max-h-none print:overflow-visible">
        
        {/* Summary Tab */}
        {activeTab === ContentType.SUMMARY && data.summary && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex items-center justify-between no-print">
              <h2 className="text-2xl font-bold text-[var(--text-main)] flex items-center gap-2">
                <BookOpen className="text-[var(--primary)]" />
                Study Summary
              </h2>
              <button
                onClick={() => handleCopy(data.summary!)}
                className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-[var(--text-secondary)] bg-[var(--bg-card)] border border-[var(--border)] rounded-lg hover:bg-[var(--bg-secondary)] hover:text-[var(--primary)] transition-colors shadow-sm"
              >
                {isCopied ? <Check size={16} className="text-[var(--success-text)]" /> : <Copy size={16} />}
                <span className={isCopied ? "text-[var(--success-text)]" : ""}>{isCopied ? "Copied" : "Copy"}</span>
              </button>
            </div>
            <div className="prose prose-lg max-w-none text-[var(--text-main)] leading-relaxed whitespace-pre-wrap">
              {data.summary}
            </div>
          </div>
        )}

        {/* Detailed Notes Tab */}
        {activeTab === ContentType.NOTES && data.detailedNotes && (
          <div className="space-y-6 animate-fadeIn">
            <h2 className="text-2xl font-bold text-[var(--text-main)] flex items-center gap-2 mb-6">
              <BookOpen className="text-[var(--primary)]" />
              Detailed Study Notes
            </h2>
            <div className="prose prose-lg max-w-none text-[var(--text-main)] leading-relaxed whitespace-pre-wrap font-serif">
              {data.detailedNotes}
            </div>
          </div>
        )}

        {/* Diagram Tab */}
        {activeTab === ContentType.DIAGRAM && data.diagramExplanation && (
          <div className="space-y-6 animate-fadeIn">
             <h2 className="text-2xl font-bold text-[var(--text-main)] flex items-center gap-2">
              <ImageIcon className="text-[var(--primary)]" />
              Teacher's Diagram Explanation
            </h2>
             <div className="p-6 bg-[var(--accent-bg)] rounded-xl border border-[var(--border)] text-[var(--text-main)] leading-relaxed">
              {data.diagramExplanation}
            </div>
          </div>
        )}

        {/* Flowchart Tab */}
        {activeTab === ContentType.FLOWCHART && data.flowchartCode && (
          <div className="space-y-6 animate-fadeIn">
             <h2 className="text-2xl font-bold text-[var(--text-main)] flex items-center gap-2 no-print">
              <GitGraph className="text-[var(--primary)]" />
              Process Flowchart
            </h2>
            <div className="bg-[var(--bg-secondary)] p-6 rounded-xl border border-[var(--border)] overflow-x-auto flex justify-center">
              <div className="mermaid" ref={mermaidRef}>
                {data.flowchartCode}
              </div>
            </div>
            {data.flowchartExplanation && (
              <p className="text-[var(--text-secondary)] mt-4 italic">{data.flowchartExplanation}</p>
            )}
            <div className="no-print mt-4">
              <h4 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-2">Mermaid Code</h4>
              <pre className="bg-[var(--bg-inverted)] text-[var(--text-inverse)] p-4 rounded-lg text-xs overflow-x-auto">
                {data.flowchartCode}
              </pre>
            </div>
          </div>
        )}

        {/* Slideshow Tab */}
        {activeTab === ContentType.SLIDES && data.slides && (
          <div className="space-y-6 animate-fadeIn h-full flex flex-col">
            <h2 className="text-2xl font-bold text-[var(--text-main)] flex items-center gap-2 no-print">
              <MonitorPlay className="text-[var(--primary)]" />
              Study Slides
            </h2>
            
            <div className="flex-1 flex flex-col items-center justify-center min-h-[400px]">
              <div className="w-full max-w-2xl bg-[var(--bg-card)] border border-[var(--border)] rounded-xl shadow-2xl aspect-[16/9] p-8 flex flex-col relative overflow-hidden">
                <div className="absolute top-0 left-0 w-2 h-full bg-[var(--primary)]"></div>
                <h3 className="text-2xl md:text-3xl font-bold text-[var(--text-main)] mb-6">
                  {data.slides[currentSlide].title}
                </h3>
                <ul className="space-y-4 flex-1">
                  {data.slides[currentSlide].bulletPoints.map((point, i) => (
                    <li key={i} className="flex items-start gap-3 text-lg text-[var(--text-secondary)]">
                      <span className="w-2 h-2 rounded-full bg-[var(--primary)] mt-2.5 shrink-0 opacity-70"></span>
                      {point}
                    </li>
                  ))}
                </ul>
                <div className="mt-8 pt-4 border-t border-[var(--border)] text-sm text-[var(--text-muted)]">
                  Slide {currentSlide + 1} of {data.slides.length}
                </div>
              </div>
              
              <div className="flex items-center gap-4 mt-8 no-print">
                <button 
                  onClick={() => setCurrentSlide(Math.max(0, currentSlide - 1))}
                  disabled={currentSlide === 0}
                  className="p-2 rounded-full hover:bg-[var(--bg-secondary)] disabled:opacity-50 text-[var(--text-main)]"
                >
                  <ChevronRight size={24} className="rotate-180" />
                </button>
                <span className="font-medium text-[var(--text-secondary)]">
                  {currentSlide + 1} / {data.slides.length}
                </span>
                <button 
                  onClick={() => setCurrentSlide(Math.min(data.slides.length - 1, currentSlide + 1))}
                  disabled={currentSlide === data.slides.length - 1}
                  className="p-2 rounded-full hover:bg-[var(--bg-secondary)] disabled:opacity-50 text-[var(--text-main)]"
                >
                  <ChevronRight size={24} />
                </button>
              </div>
            </div>

            <div className="bg-[var(--bg-secondary)] p-4 rounded-lg border border-[var(--border)] text-[var(--text-secondary)] text-sm mt-4 no-print">
              <span className="font-bold">Speaker Notes:</span> {data.slides[currentSlide].speakerNotes}
            </div>
            
            {/* Print Only View for Slides */}
            <div className="hidden print:block space-y-8">
              {data.slides.map((slide, i) => (
                <div key={i} className="border p-8 rounded-lg page-break-inside-avoid">
                  <h3 className="text-xl font-bold mb-4">{slide.title}</h3>
                  <ul className="list-disc pl-5 mb-4">
                     {slide.bulletPoints.map((p, j) => <li key={j}>{p}</li>)}
                  </ul>
                  <p className="text-sm text-gray-500 italic">Notes: {slide.speakerNotes}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Voice Note Tab */}
        {activeTab === ContentType.VOICE && data.voiceScript && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <h2 className="text-2xl font-bold text-[var(--text-main)] flex items-center gap-2">
                <Volume2 className="text-[var(--primary)]" />
                AI Audio Explanation
              </h2>
              <span className="px-3 py-1 bg-[var(--accent-bg)] text-[var(--accent-text)] text-xs font-bold uppercase rounded-full">
                {data.estimatedDuration || "2 mins"}
              </span>
            </div>
            
            {/* Audio Player Card */}
            <div className="bg-[var(--bg-inverted)] rounded-xl p-8 flex flex-col items-center justify-center text-[var(--text-inverse)] shadow-lg no-print">
               <div className="w-20 h-20 bg-[var(--primary)] rounded-full flex items-center justify-center mb-6 shadow-xl shadow-[var(--primary)]/30">
                  {isAudioLoading ? (
                    <Loader2 size={32} className="animate-spin text-white" />
                  ) : isPlaying ? (
                    <Activity size={32} className="text-white animate-pulse" />
                  ) : (
                    <Mic size={32} className="text-white" />
                  )}
               </div>
               
               <h3 className="text-xl font-bold mb-2">Listen to Your Study Guide</h3>
               <p className="opacity-80 text-center max-w-md mb-8">
                 Experience a real-time AI voice explanation of your notes. Perfect for auditory learning or reviewing on the go.
               </p>

               <button
                onClick={handlePlayAudio}
                disabled={isAudioLoading}
                className={`
                  flex items-center gap-3 px-8 py-4 rounded-full font-bold text-lg transition-all
                  ${isAudioLoading 
                    ? 'bg-white/10 text-white/50 cursor-not-allowed'
                    : isPlaying
                      ? 'bg-red-500 hover:bg-red-600 text-white shadow-lg'
                      : 'bg-white text-[var(--bg-inverted)] hover:bg-white/90 shadow-lg hover:scale-105'
                  }
                `}
               >
                 {isAudioLoading ? (
                   "Generating Audio..."
                 ) : isPlaying ? (
                   <>
                    <Pause size={24} fill="currentColor" />
                    Stop Playing
                   </>
                 ) : (
                   <>
                    <Play size={24} fill="currentColor" />
                    Play Explanation
                   </>
                 )}
               </button>
            </div>

            <div className="p-8 bg-[var(--bg-secondary)] border border-[var(--border)] rounded-xl font-mono text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap shadow-inner mt-6">
              <h4 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider mb-4">Transcript</h4>
              {data.voiceScript}
            </div>
          </div>
        )}

        {/* Simulation Tab */}
        {activeTab === ContentType.SIMULATION && data.simulationScenario && (
          <div className="space-y-6 animate-fadeIn">
            <h2 className="text-2xl font-bold text-[var(--text-main)] flex items-center gap-2">
              <Activity className="text-[var(--primary)]" />
              Thought Experiment
            </h2>
            
            <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-xl overflow-hidden shadow-sm">
              <div className="bg-[var(--bg-inverted)] p-6 text-[var(--text-inverse)]">
                <h3 className="font-bold text-lg mb-2">The Scenario</h3>
                <p className="opacity-90 leading-relaxed">{data.simulationScenario}</p>
              </div>
              <div className="p-6">
                <h3 className="font-bold text-lg text-[var(--text-main)] mb-2">The Outcome</h3>
                <p className="text-[var(--text-secondary)] leading-relaxed">{data.simulationOutcome}</p>
              </div>
            </div>
            {data.summary && (
              <div className="p-4 bg-[var(--accent-bg)] border border-[var(--primary)]/20 rounded-lg text-[var(--text-main)] text-sm">
                <strong>Context:</strong> {data.summary}
              </div>
            )}
          </div>
        )}

        {/* Quiz Tab */}
        {activeTab === ContentType.QUIZ && data.mcqs && (
          <div className="space-y-8 animate-fadeIn">
            <div>
              <h2 className="text-2xl font-bold text-[var(--text-main)] flex items-center gap-2 mb-6">
                <CheckCircle className="text-[var(--primary)]" />
                Practice Quiz
              </h2>
              <div className="space-y-6">
                {data.mcqs.map((mcq, qIdx) => (
                  <div key={qIdx} className="bg-[var(--bg-secondary)] p-5 rounded-xl border border-[var(--border)] break-inside-avoid">
                    <p className="font-semibold text-[var(--text-main)] mb-4">{qIdx + 1}. {mcq.question}</p>
                    <div className="space-y-2">
                      {mcq.options.map((option, oIdx) => {
                        const isSelected = selectedAnswers[qIdx] === oIdx;
                        const isCorrect = mcq.correctOptionIndex === oIdx;
                        const showResult = selectedAnswers[qIdx] !== undefined;

                        let btnClass = "w-full text-left p-3 rounded-lg border transition-all text-sm print:border-slate-300 print:bg-white ";
                        if (!showResult) {
                          btnClass += "border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-tertiary)] hover:border-[var(--border-hover)] text-[var(--text-main)]";
                        } else {
                          if (isCorrect) {
                            btnClass += "bg-[var(--success-bg)] border-[var(--success-text)] text-[var(--success-text)] font-medium";
                          } else if (isSelected) {
                            btnClass += "bg-[var(--error-bg)] border-[var(--error-text)] text-[var(--error-text)]";
                          } else {
                            btnClass += "bg-[var(--bg-card)] border-[var(--border)] text-[var(--text-muted)]";
                          }
                        }

                        return (
                          <button
                            key={oIdx}
                            onClick={() => handleOptionSelect(qIdx, oIdx)}
                            className={btnClass}
                            disabled={showResult}
                          >
                            <div className="flex items-center justify-between">
                              <span>{option}</span>
                              {/* Show checks/crosses only in interactive mode, usually hidden in print or styled differently */}
                              <span className="no-print">
                                {showResult && isCorrect && <Check size={16} className="text-[var(--success-text)]" />}
                                {showResult && isSelected && !isCorrect && <X size={16} className="text-[var(--error-text)]" />}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {/* Show explanation always in print if desired, or interactive */}
                    <div className={`mt-4 text-sm text-[var(--text-secondary)] bg-[var(--bg-card)] p-3 rounded border border-[var(--border)] ${showExplanation[qIdx] ? 'block' : 'hidden print:block'}`}>
                      <span className="font-semibold text-[var(--primary)]">Explanation: </span>
                      {mcq.explanation}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {data.shortQuestions && (
              <div className="border-t border-[var(--border)] pt-8 break-before-page">
                <h2 className="text-2xl font-bold text-[var(--text-main)] flex items-center gap-2 mb-6">
                  <HelpCircle className="text-[var(--primary)]" />
                  Short Questions
                </h2>
                <div className="space-y-4">
                  {data.shortQuestions.map((sq, idx) => (
                    <div key={idx} className="bg-[var(--bg-card)] border border-[var(--border)] rounded-xl overflow-hidden break-inside-avoid">
                      <div className="p-5 bg-[var(--bg-secondary)] border-b border-[var(--border)]">
                        <p className="font-medium text-[var(--text-main)]">{sq.question}</p>
                      </div>
                      <div className="p-5">
                        {revealedShortAnswers[idx] ? (
                          <div className="text-[var(--text-main)] text-sm leading-relaxed animate-fadeIn">
                            {sq.answer}
                          </div>
                        ) : (
                          <div className="flex flex-col">
                            <button
                              onClick={() => toggleShortAnswer(idx)}
                              className="no-print text-[var(--primary)] text-sm font-medium hover:text-[var(--primary-hover)] flex items-center gap-1 self-start"
                            >
                              Show Answer <ChevronRight size={16} />
                            </button>
                            {/* Print always shows answer or leaves space - here we hide in print if not revealed, or could show always */}
                            <div className="hidden print:block text-[var(--text-main)] text-sm pt-2">
                              {sq.answer}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ResultsDisplay;