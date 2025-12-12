import React, { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, X, Loader2, Volume2, MessageSquare, Zap, Radio } from 'lucide-react';
import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";

interface LiveAssistantProps {
  contextContent: string | null;
  contextType: 'text' | 'image';
}

// Audio Helpers
function createBlob(data: Float32Array): Blob {
  const l = data.length;
  const int16 = new Int16Array(l);
  for (let i = 0; i < l; i++) {
    int16[i] = data[i] * 32768;
  }
  return new Blob([int16], { type: 'audio/pcm' });
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

const LiveAssistant: React.FC<LiveAssistantProps> = ({ contextContent, contextType }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [volume, setVolume] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Refs for cleanup
  const sessionRef = useRef<any>(null);
  const inputContextRef = useRef<AudioContext | null>(null);
  const outputContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const audioQueueRef = useRef<AudioBufferSourceNode[]>([]);

  // Cleanup function
  const stopSession = () => {
    if (sessionRef.current) {
      // sessionRef.current.close(); // SDK might not expose close directly on the promise wrapper nicely, but we can stop sending.
      // Actually the connect returns a promise that resolves to a session.
      // We can't easily "close" it from the outside without the object.
      // We will handle cleanup by stopping streams.
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }

    if (sourceNodeRef.current) {
      sourceNodeRef.current.disconnect();
      sourceNodeRef.current = null;
    }

    if (inputContextRef.current) {
      inputContextRef.current.close();
      inputContextRef.current = null;
    }

    if (outputContextRef.current) {
      outputContextRef.current.close();
      outputContextRef.current = null;
    }
    
    // Stop all playing audio
    audioQueueRef.current.forEach(source => {
        try { source.stop(); } catch(e) {}
    });
    audioQueueRef.current = [];

    setIsActive(false);
    setIsConnecting(false);
    setVolume(0);
  };

  useEffect(() => {
    return () => {
      stopSession();
    };
  }, []);

  const startSession = async () => {
    setError(null);
    setIsConnecting(true);

    try {
      const apiKey = process.env.API_KEY;
      if (!apiKey) throw new Error("API Key missing");

      const ai = new GoogleGenAI({ apiKey });

      // Setup Audio Contexts
      const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      const outputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      
      inputContextRef.current = inputCtx;
      outputContextRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      // Get Microphone Stream
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Connect to Gemini Live
      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        callbacks: {
          onopen: () => {
            console.log("Gemini Live Connected");
            setIsConnecting(false);
            setIsActive(true);

            // Send Context if available
            sessionPromise.then(session => {
                if (contextContent) {
                    if (contextType === 'image') {
                        // Send image frame
                        const base64 = contextContent.includes('base64,') ? contextContent.split('base64,')[1] : contextContent;
                        session.sendRealtimeInput({
                            media: {
                                mimeType: 'image/jpeg',
                                data: base64
                            }
                        });
                        // Also send a text prompt to explain the image
                        session.sendRealtimeInput({
                            media: {
                                mimeType: 'text/plain',
                                data: btoa("I have uploaded an image. Please study it and act as a tutor. Ask me what I want to know about it.")
                            }
                        });
                    } else {
                        // Send text context
                         session.sendRealtimeInput({
                            media: {
                                mimeType: 'text/plain',
                                data: btoa(`Context: ${contextContent}. \n\nInstruction: Act as a study tutor based on this text.`)
                            }
                        });
                    }
                }
            });

            // Setup Audio Input Processing
            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            
            processor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              
              // Simple volume meter
              let sum = 0;
              for(let i = 0; i < inputData.length; i++) sum += inputData[i] * inputData[i];
              const rms = Math.sqrt(sum / inputData.length);
              setVolume(Math.min(rms * 10, 1)); // Scale for visual

              // Convert to PCM and send
              // Create Blob logic manually as per guidelines
               const l = inputData.length;
               const int16 = new Int16Array(l);
               for (let i = 0; i < l; i++) {
                 int16[i] = inputData[i] * 32768;
               }
               
               // Base64 encode the raw PCM bytes
               let binary = '';
               const bytes = new Uint8Array(int16.buffer);
               const len = bytes.byteLength;
               for (let i = 0; i < len; i++) {
                 binary += String.fromCharCode(bytes[i]);
               }
               const base64Data = btoa(binary);

               sessionPromise.then(session => {
                   session.sendRealtimeInput({
                       media: {
                           mimeType: 'audio/pcm;rate=16000',
                           data: base64Data
                       }
                   });
               });
            };

            source.connect(processor);
            processor.connect(inputCtx.destination);
            
            processorRef.current = processor;
            sourceNodeRef.current = source;
          },
          onmessage: async (msg: LiveServerMessage) => {
             const base64Audio = msg.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
             if (base64Audio && outputContextRef.current) {
                 const ctx = outputContextRef.current;
                 const audioData = base64ToUint8Array(base64Audio);
                 
                 // Decode PCM (1 channel, 24kHz)
                 const dataInt16 = new Int16Array(audioData.buffer);
                 const buffer = ctx.createBuffer(1, dataInt16.length, 24000);
                 const channelData = buffer.getChannelData(0);
                 for (let i = 0; i < dataInt16.length; i++) {
                     channelData[i] = dataInt16[i] / 32768.0;
                 }

                 const source = ctx.createBufferSource();
                 source.buffer = buffer;
                 source.connect(ctx.destination);
                 
                 // Schedule playback
                 const now = ctx.currentTime;
                 // Ensure we schedule after the previous chunk, or now if we fell behind
                 const startTime = Math.max(now, nextStartTimeRef.current);
                 source.start(startTime);
                 
                 nextStartTimeRef.current = startTime + buffer.duration;
                 
                 audioQueueRef.current.push(source);
                 source.onended = () => {
                     const idx = audioQueueRef.current.indexOf(source);
                     if (idx > -1) audioQueueRef.current.splice(idx, 1);
                 };
             }
          },
          onclose: () => {
              console.log("Session closed");
              stopSession();
          },
          onerror: (err) => {
              console.error("Session error", err);
              setError("Connection error. Please try again.");
              stopSession();
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: "You are a friendly and helpful study companion. The user has uploaded study material (text or image). Your job is to discuss it with them, answer their questions, and help them understand the key concepts. Be concise, encouraging, and clear.",
        }
      });
      
      sessionRef.current = sessionPromise;

    } catch (e: any) {
      console.error(e);
      setError(e.message || "Failed to start audio session");
      setIsConnecting(false);
    }
  };

  const handleToggle = () => {
    if (isOpen) {
        if (isActive) stopSession();
        setIsOpen(false);
    } else {
        setIsOpen(true);
    }
  };

  return (
    <>
      {/* Floating Button */}
      <button
        onClick={handleToggle}
        className={`fixed bottom-6 right-6 z-50 p-4 rounded-full shadow-2xl transition-all duration-300 flex items-center gap-2
            ${isOpen ? 'bg-[var(--bg-inverted)] text-[var(--text-inverse)] rotate-0' : 'bg-[var(--primary)] text-[var(--primary-fg)] hover:bg-[var(--primary-hover)] hover:scale-110'}
        `}
      >
        {isOpen ? <X size={24} /> : <Radio size={24} />}
        {!isOpen && <span className="font-bold pr-2">Live Tutor</span>}
      </button>

      {/* Panel */}
      {isOpen && (
        <div className="fixed bottom-24 right-6 z-50 w-80 bg-[var(--bg-card)] rounded-2xl shadow-2xl border border-[var(--border)] overflow-hidden animate-in slide-in-from-bottom-10 fade-in duration-300">
          <div className="bg-[var(--bg-inverted)] p-4 flex items-center justify-between text-[var(--text-inverse)]">
            <h3 className="font-bold flex items-center gap-2">
                <Zap className="text-yellow-400" size={18} fill="currentColor" />
                Live Study Companion
            </h3>
            <div className="flex items-center gap-2">
                 <span className={`w-2 h-2 rounded-full ${isActive ? 'bg-green-400 animate-pulse' : 'bg-slate-500'}`}></span>
                 <span className="text-xs opacity-75">{isActive ? 'Live' : 'Ready'}</span>
            </div>
          </div>
          
          <div className="p-6 flex flex-col items-center justify-center min-h-[200px]">
            
            {isActive ? (
                <div className="flex flex-col items-center w-full">
                    {/* Visualizer Circle */}
                    <div 
                        className="w-24 h-24 rounded-full bg-[var(--accent-bg)] flex items-center justify-center mb-6 transition-all duration-100 ring-4 ring-[var(--bg-secondary)]"
                        style={{ transform: `scale(${1 + volume * 0.5})` }}
                    >
                        <Mic size={32} className="text-[var(--primary)]" />
                    </div>
                    <p className="text-[var(--text-secondary)] font-medium text-center mb-4">
                        Listening... <br/>
                        <span className="text-xs text-[var(--text-muted)] font-normal">Ask me anything about your notes!</span>
                    </p>
                    <button 
                        onClick={stopSession}
                        className="w-full py-2 bg-[var(--error-bg)] text-[var(--error-text)] rounded-lg hover:opacity-90 font-medium text-sm transition-colors"
                    >
                        End Session
                    </button>
                </div>
            ) : (
                <div className="text-center">
                    <div className="w-16 h-16 bg-[var(--bg-secondary)] rounded-full flex items-center justify-center mx-auto mb-4 text-[var(--text-muted)]">
                        <MessageSquare size={28} />
                    </div>
                    <p className="text-[var(--text-secondary)] text-sm mb-6 px-2">
                        Start a real-time voice conversation with Gemini about your uploaded content.
                    </p>
                    <button 
                        onClick={startSession}
                        disabled={isConnecting}
                        className="w-full py-3 bg-[var(--primary)] text-[var(--primary-fg)] rounded-xl font-bold shadow-lg hover:bg-[var(--primary-hover)] transition-all flex items-center justify-center gap-2"
                    >
                        {isConnecting ? <Loader2 className="animate-spin" size={18} /> : <Mic size={18} />}
                        {isConnecting ? "Connecting..." : "Start Talking"}
                    </button>
                </div>
            )}

            {error && (
                <div className="mt-4 p-2 bg-[var(--error-bg)] text-[var(--error-text)] text-xs rounded text-center w-full">
                    {error}
                </div>
            )}
          </div>
          
          <div className="bg-[var(--bg-secondary)] p-3 text-center border-t border-[var(--border)]">
             <p className="text-[10px] text-[var(--text-muted)]">Powered by Gemini 2.5 Flash Live API</p>
          </div>
        </div>
      )}
    </>
  );
};

export default LiveAssistant;