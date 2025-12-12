import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, Type, Image as ImageIcon, BrainCircuit, Github, Loader2, Mic, MicOff, BookOpen, GitGraph, MonitorPlay, Activity, FileText, Volume2, Languages, Sun, Moon, Eye, Download } from 'lucide-react';
import FileUpload from './components/FileUpload';
import ResultsDisplay from './components/ResultsDisplay';
import LiveAssistant from './components/LiveAssistant';
import { generateStudyMaterial } from './services/geminiService';
import { StudyMaterialResponse, GenerationMode } from './types';

type Theme = 'light' | 'dark' | 'reading';

const App: React.FC = () => {
  const [inputType, setInputType] = useState<'text' | 'image'>('image');
  const [textInput, setTextInput] = useState('');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedMode, setSelectedMode] = useState<GenerationMode>(GenerationMode.STUDY_GUIDE);
  const [selectedLanguage, setSelectedLanguage] = useState<string>('English');
  const [theme, setTheme] = useState<Theme>('light');
  
  const [isLoading, setIsLoading] = useState(false);
  const [studyMaterial, setStudyMaterial] = useState<StudyMaterialResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Voice Input State
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  // PWA Install State
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    // Listen for PWA install prompt
    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setInstallPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    
    if (!SpeechRecognition) {
      setError("Voice input is not supported in your browser. Please use Chrome, Edge, or Safari.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onstart = () => {
      setIsListening(true);
      setError(null);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognition.onerror = (event: any) => {
      console.error("Speech recognition error", event.error);
      setIsListening(false);
      if (event.error === 'not-allowed') {
        setError("Microphone access was denied. Please allow microphone permissions.");
      }
    };

    recognition.onresult = (event: any) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          transcript += event.results[i][0].transcript;
        }
      }
      
      if (transcript) {
        setTextInput(prev => {
          const spacing = prev && !prev.endsWith(' ') && !prev.endsWith('\n') ? ' ' : '';
          return prev + spacing + transcript;
        });
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const handleGenerate = async () => {
    if (inputType === 'text' && !textInput.trim()) return;
    if (inputType === 'image' && !selectedImage) return;

    setIsLoading(true);
    setError(null);
    setStudyMaterial(null);

    try {
      const content = inputType === 'image' ? selectedImage! : textInput;
      const result = await generateStudyMaterial(inputType, content, selectedMode, selectedLanguage);
      setStudyMaterial(result);
    } catch (err: any) {
      setError(err.message || "Something went wrong while generating study material.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleClear = () => {
    setStudyMaterial(null);
    setSelectedImage(null);
    setTextInput('');
    setError(null);
    setIsListening(false);
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
  };

  const modes = [
    { id: GenerationMode.STUDY_GUIDE, icon: FileText, label: "Study Guide", desc: "Summary + Quiz" },
    { id: GenerationMode.QUIZ, icon: Sparkles, label: "Quiz Mode", desc: "Intensive Practice" },
    { id: GenerationMode.FLOWCHART, icon: GitGraph, label: "Flowchart", desc: "Visual Processes" },
    { id: GenerationMode.VOICE_NOTE, icon: Volume2, label: "Audio Explanation", desc: "AI Voice Teacher" },
    { id: GenerationMode.SLIDESHOW, icon: MonitorPlay, label: "Slideshow", desc: "Presentations" },
    { id: GenerationMode.SIMULATION, icon: Activity, label: "Simulation", desc: "Real-world Scenario" },
    { id: GenerationMode.DETAILED_NOTES, icon: BookOpen, label: "PDF Notes", desc: "Detailed Export" },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg-main)] text-[var(--text-main)] pb-20 print:bg-white print:pb-0 transition-colors duration-300">
      
      {/* Header - Hidden in Print */}
      <header className="bg-[var(--bg-card)] border-b border-[var(--border)] sticky top-0 z-50 print:hidden transition-colors duration-300">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-[var(--primary)] rounded-lg flex items-center justify-center text-[var(--primary-fg)]">
              <BrainCircuit size={20} />
            </div>
            <h1 className="font-bold text-xl tracking-tight text-[var(--text-main)]">
              Gemini<span className="text-[var(--primary)]">Study</span>Mentor
            </h1>
          </div>
          
          <div className="flex items-center gap-4">
             {/* Install Button (PWA) */}
             {installPrompt && (
               <button
                 onClick={handleInstallClick}
                 className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-[var(--accent-bg)] text-[var(--accent-text)] rounded-lg font-semibold text-sm hover:opacity-80 transition-all"
               >
                 <Download size={16} />
                 Install App
               </button>
             )}

             {/* Theme Toggle */}
             <div className="flex items-center bg-[var(--bg-secondary)] rounded-full p-1 border border-[var(--border)]">
                <button 
                  onClick={() => setTheme('light')}
                  className={`p-1.5 rounded-full transition-all ${theme === 'light' ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'}`}
                  title="Light Mode"
                >
                  <Sun size={16} />
                </button>
                <button 
                  onClick={() => setTheme('dark')}
                  className={`p-1.5 rounded-full transition-all ${theme === 'dark' ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'}`}
                  title="Dark Mode"
                >
                  <Moon size={16} />
                </button>
                <button 
                  onClick={() => setTheme('reading')}
                  className={`p-1.5 rounded-full transition-all ${theme === 'reading' ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'}`}
                  title="Reading Mode"
                >
                  <BookOpen size={16} />
                </button>
             </div>

            <a href="#" className="text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors">
              <Github size={20} />
            </a>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 print:p-0 print:max-w-none">
        
        {/* Intro Section */}
        {!studyMaterial && (
          <div className="text-center mb-10 max-w-3xl mx-auto">
            <h2 className="text-3xl font-extrabold text-[var(--text-main)] mb-6">
              Your Personal <span className="text-[var(--primary)]">AI Study Strategist</span>
            </h2>
            <p className="text-lg text-[var(--text-secondary)] leading-relaxed">
              Transform handwritten notes, voice recordings, and complex diagrams into comprehensive study assets. 
              Instantly generate <span className="font-semibold text-[var(--text-main)]">Summaries, Quizzes, Flowcharts, Slideshows, Podcast Scripts, and Real-world Simulations</span> to master any subject.
            </p>
          </div>
        )}

        {/* Input Section - Only show if no results yet */}
        {!studyMaterial && (
          <div className="bg-[var(--bg-card)] rounded-2xl shadow-sm border border-[var(--border)] p-1 max-w-3xl mx-auto mb-12 transition-colors duration-300">
            
            {/* Input Type Tabs */}
            <div className="flex p-1 bg-[var(--bg-secondary)] rounded-xl mb-6">
              <button
                onClick={() => setInputType('image')}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium rounded-lg transition-all
                  ${inputType === 'image' ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}`}
              >
                <ImageIcon size={18} />
                Upload Image
              </button>
              <button
                onClick={() => setInputType('text')}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium rounded-lg transition-all
                  ${inputType === 'text' ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}`}
              >
                <Type size={18} />
                Paste Text
              </button>
            </div>

            <div className="px-6 pb-6">
              {/* Content Input */}
              {inputType === 'image' ? (
                <FileUpload 
                  onFileSelect={setSelectedImage} 
                  selectedImage={selectedImage}
                  onClear={() => setSelectedImage(null)}
                />
              ) : (
                <div className="relative">
                  <textarea
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder="Paste your lecture notes here, or dictate using the microphone..."
                    className="w-full h-48 p-4 pr-12 rounded-xl border border-[var(--border)] focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)] outline-none resize-none text-[var(--text-main)] bg-[var(--bg-main)] placeholder-[var(--text-muted)] transition-colors"
                  />
                  <button
                    onClick={toggleListening}
                    className={`absolute bottom-4 right-4 p-3 rounded-full shadow-md transition-all duration-300 flex items-center justify-center
                      ${isListening 
                        ? 'bg-red-500 text-white animate-pulse hover:bg-red-600' 
                        : 'bg-[var(--bg-card)] text-[var(--text-muted)] border border-[var(--border)] hover:text-[var(--primary)] hover:border-[var(--primary)]'}
                    `}
                    title={isListening ? "Stop Listening" : "Start Voice Input"}
                  >
                    {isListening ? <MicOff size={20} /> : <Mic size={20} />}
                  </button>
                </div>
              )}

              {/* Language Selection */}
              <div className="mt-8 mb-4">
                <div className="flex items-center justify-between mb-3">
                   <label className="text-sm font-semibold text-[var(--text-main)] flex items-center gap-2">
                     <Languages size={16} />
                     Output Language
                   </label>
                   <div className="flex items-center bg-[var(--bg-secondary)] rounded-lg p-1">
                      <button
                        onClick={() => setSelectedLanguage('English')}
                        className={`px-4 py-1.5 text-xs font-bold rounded-md transition-all ${selectedLanguage === 'English' ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}`}
                      >
                        English
                      </button>
                      <button
                        onClick={() => setSelectedLanguage('Hindi')}
                        className={`px-4 py-1.5 text-xs font-bold rounded-md transition-all ${selectedLanguage === 'Hindi' ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}`}
                      >
                        Hindi
                      </button>
                   </div>
                </div>
              </div>

              {/* Mode Selection Grid */}
              <div className="mb-8">
                <label className="block text-sm font-semibold text-[var(--text-main)] mb-3">Choose Output Type</label>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {modes.map((mode) => (
                    <button
                      key={mode.id}
                      onClick={() => setSelectedMode(mode.id)}
                      className={`
                        flex flex-col items-center justify-center p-3 rounded-xl border transition-all text-center h-24
                        ${selectedMode === mode.id 
                          ? 'bg-[var(--accent-bg)] border-[var(--primary)] text-[var(--accent-text)] ring-1 ring-[var(--primary)]' 
                          : 'bg-[var(--bg-card)] border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--primary)] hover:bg-[var(--bg-secondary)]'}
                      `}
                    >
                      <mode.icon size={20} className="mb-1.5" />
                      <span className="text-xs font-bold block">{mode.label}</span>
                      <span className="text-[10px] opacity-75 leading-tight mt-0.5">{mode.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Generate Action */}
              <div className="flex justify-end">
                <button
                  onClick={handleGenerate}
                  disabled={isLoading || (inputType === 'image' ? !selectedImage : !textInput)}
                  className={`
                    w-full md:w-auto flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl font-bold text-white transition-all
                    ${isLoading || (inputType === 'image' ? !selectedImage : !textInput)
                      ? 'bg-[var(--text-muted)] cursor-not-allowed opacity-50'
                      : 'bg-[var(--primary)] hover:bg-[var(--primary-hover)] shadow-lg hover:shadow-xl transform hover:-translate-y-0.5'}
                  `}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="animate-spin" size={20} />
                      Generating {modes.find(m => m.id === selectedMode)?.label}...
                    </>
                  ) : (
                    <>
                      <Sparkles size={20} />
                      Generate Material
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div className="max-w-3xl mx-auto mb-8 p-4 bg-[var(--error-bg)] text-[var(--error-text)] border border-[var(--error-text)] rounded-xl flex items-center justify-between opacity-90">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="font-bold hover:opacity-75">&times;</button>
          </div>
        )}

        {/* Results Section */}
        {studyMaterial && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
             <div className="flex justify-between items-end mb-6 print:hidden">
                <div>
                  <h3 className="text-xl font-bold text-[var(--text-main)]">Your Generated Material</h3>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[var(--text-secondary)] text-sm bg-[var(--bg-secondary)] px-2 py-0.5 rounded">Mode: {modes.find(m => m.id === selectedMode)?.label}</span>
                    <span className="text-[var(--text-secondary)] text-sm bg-[var(--bg-secondary)] px-2 py-0.5 rounded">Lang: {selectedLanguage}</span>
                  </div>
                </div>
                <button 
                  onClick={handleClear}
                  className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--primary)] underline decoration-[var(--border)] hover:decoration-[var(--primary)] underline-offset-4"
                >
                  Start Over
                </button>
             </div>
            <ResultsDisplay data={studyMaterial} />
          </div>
        )}

        {/* Live Assistant Floating Component */}
        <LiveAssistant 
            contextContent={inputType === 'image' ? selectedImage : textInput} 
            contextType={inputType}
        />
      </main>
    </div>
  );
};

export default App;