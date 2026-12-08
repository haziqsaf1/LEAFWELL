import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Leaf,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  LeafCheckResult,
  PreparedLeafImage,
  SavedCorrection,
} from '../types/leafwell';

const DEFAULT_CLASS_OPTIONS = ['Healthy', 'Fungal Spot', 'Pest Damage', 'Not Plant', 'Withered'];

interface LeafCheckWorkspaceProps {
  preparedImage: PreparedLeafImage | null;
  onImageSelected: (file: File) => void;
  onCameraCaptured: (video: HTMLVideoElement) => void;
  onNewPhoto: () => void;
  onCheckLeaf: () => void;
  isChecking: boolean;
  statusMessage: string;
  checkError: string | null;
  result: LeafCheckResult | null;
  corrections: SavedCorrection[];
  onSaveCorrection: (label: string) => Promise<void>;
  onClearCorrections: () => Promise<void>;
  messages: ChatMessage[];
  isSendingChat: boolean;
  onSendMessage: (text: string) => void;
  chatInputRef: React.RefObject<HTMLTextAreaElement | null>;
}

export function LeafCheckWorkspace({
  preparedImage,
  onImageSelected,
  onCameraCaptured,
  onNewPhoto,
  onCheckLeaf,
  isChecking,
  statusMessage,
  checkError,
  result,
  corrections,
  onSaveCorrection,
  onClearCorrections,
  messages,
  isSendingChat,
  onSendMessage,
  chatInputRef,
}: LeafCheckWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraFallbackInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [selectedCorrection, setSelectedCorrection] = useState('');
  const [isSavingCorrection, setIsSavingCorrection] = useState(false);
  const [chatDraft, setChatDraft] = useState('');

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  useEffect(() => {
    setSelectedCorrection('');
  }, [result]);

  useEffect(() => {
    if (messages.length > 0) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages]);

  function stopCameraStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }

  async function handleStartCamera() {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      cameraFallbackInputRef.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch {
      setCameraError('Camera access was blocked or unavailable. Use Upload instead.');
    }
  }

  function handleTakeSnapshot() {
    if (!videoRef.current) return;
    onCameraCaptured(videoRef.current);
    stopCameraStream();
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      stopCameraStream();
      onImageSelected(file);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      stopCameraStream();
      onImageSelected(file);
    }
    e.target.value = '';
  }

  async function handleSaveCorrectionClick() {
    if (!selectedCorrection || isSavingCorrection) return;
    setIsSavingCorrection(true);
    try {
      await onSaveCorrection(selectedCorrection);
      setSelectedCorrection('');
    } finally {
      setIsSavingCorrection(false);
    }
  }

  function handleSendChat(e?: React.FormEvent) {
    e?.preventDefault();
    const trimmed = chatDraft.trim();
    if (!trimmed || isSendingChat) return;
    setChatDraft('');
    onSendMessage(trimmed);
  }

  function handleChatKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendChat();
    }
  }

  const correctionSummary = formatCorrectionSummary(corrections);

  return (
    <section id="leaf-check" className="pt-8 sm:pt-10 pb-12 px-4 sm:px-6">
      <div className="max-w-[1040px] mx-auto">
        <div className="text-center max-w-xl mx-auto mb-8">
          <h1 className="font-display text-3xl sm:text-[2.35rem] font-extrabold tracking-tight text-[#1a221b] text-balance">
            Check your plant&apos;s leaf.
          </h1>
          <p className="mt-2.5 text-[15px] text-[#5e685f]">
            Upload a leaf photo for an instant check, then chat for care tips.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Card 1: Add photo */}
          <div className="bg-white border border-[#e5e8df] rounded-2xl shadow-[0_2px_10px_rgba(24,38,26,0.04)] p-6 flex flex-col">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#e9efe6] text-[#2c5534] text-xs font-semibold flex items-center justify-center font-mono">
                  1
                </span>
                <h2 className="font-display text-[15px] font-bold text-[#1a221b]">Add photo</h2>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#687369] whitespace-nowrap">
                <Lock className="w-3.5 h-3.5" />
                On device
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            <input
              ref={cameraFallbackInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`mt-4 flex-1 rounded-xl transition-colors flex flex-col ${
                preparedImage && !cameraOpen
                  ? `border ${isDragging ? 'border-[#2c5534] bg-[#eef3eb]' : 'border-[#e5e8df] bg-[#f8f9f4]'} p-3.5 justify-between min-h-[380px]`
                  : `border border-dashed ${isDragging ? 'border-[#2c5534] bg-[#eef3eb]' : 'border-[#cfd5c7] bg-[#f8f9f4]'} p-5 items-center justify-center min-h-[280px]`
              }`}
            >
              {cameraOpen ? (
                <div className="w-full flex flex-col items-center gap-3 my-auto">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-[260px] object-cover rounded-lg bg-[#1a221b]"
                  />
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleTakeSnapshot}
                      className="px-4 py-2 rounded-lg bg-[#2c5534] hover:bg-[#23452a] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      Capture photo
                    </button>
                    <button
                      type="button"
                      onClick={stopCameraStream}
                      className="px-4 py-2 rounded-lg bg-white border border-[#d6dbd0] hover:bg-[#f0f2ea] text-[#1a221b] text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      Cancel
                    </button>
                  </div>
                </div>
              ) : preparedImage ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-lg bg-white border border-[#dce0d5] hover:bg-[#f2f4ec] text-xs font-medium text-[#1a221b] inline-flex items-center gap-1.5 shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-[#5b665c]" />
                      Change photo
                    </button>
                    <button
                      type="button"
                      onClick={handleStartCamera}
                      className="px-3 py-1.5 rounded-lg bg-white border border-[#dce0d5] hover:bg-[#f2f4ec] text-xs font-medium text-[#1a221b] inline-flex items-center gap-1.5 shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5 text-[#5b665c]" />
                      Retake
                    </button>
                  </div>

                  <div className="flex-1 flex items-center justify-center py-4">
                    <img
                      src={preparedImage.dataUrl}
                      alt="Selected plant leaf"
                      className="max-h-[360px] w-full object-contain rounded-lg"
                    />
                  </div>

                  <div className="flex justify-end">
                    <span className="px-2.5 py-1 rounded-lg bg-white border border-[#e2e6dc] text-xs text-[#434e44] shadow-2xs max-w-full truncate">
                      {preparedImage.fileName}
                    </span>
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center text-center">
                  <div className="w-11 h-11 rounded-xl bg-[#e7ede4] text-[#2c5534] flex items-center justify-center mb-3">
                    <Upload className="w-5 h-5" strokeWidth={2} />
                  </div>
                  <p className="text-[15px] font-semibold text-[#1a221b]">Drop leaf photo</p>
                  <p className="text-xs text-[#6e796f] mt-1">JPG, PNG, or WEBP</p>

                  <div className="mt-4 flex items-center justify-center gap-2.5 flex-wrap">
                    <button
                      type="button"
                      onClick={handleStartCamera}
                      className="px-4 py-2 rounded-lg bg-[#2c5534] hover:bg-[#23452a] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2c5534]"
                    >
                      <Camera className="w-4 h-4" />
                      Camera
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2 rounded-lg bg-white border border-[#d6dbd0] hover:bg-[#f1f3ec] text-[#1a221b] text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2c5534]"
                    >
                      <Plus className="w-4 h-4" />
                      Upload
                    </button>
                  </div>

                  {cameraError && (
                    <p className="mt-3 text-xs text-[#b42318] max-w-xs">{cameraError}</p>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!preparedImage || isChecking}
              onClick={onCheckLeaf}
              className={`mt-4 w-full py-2.5 px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                !preparedImage || isChecking
                  ? 'bg-[#a6baaa] text-white cursor-not-allowed'
                  : 'bg-[#2c5534] hover:bg-[#23452a] text-white cursor-pointer shadow-xs'
              }`}
            >
              {isChecking ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Checking leaf...
                </>
              ) : (
                <>
                  <Leaf className="w-4 h-4" />
                  Check leaf
                </>
              )}
            </button>

            <div className="mt-3 flex items-center gap-1.5 text-xs text-[#5d685e]">
              {checkError ? (
                <AlertCircle className="w-3.5 h-3.5 text-[#b42318] shrink-0" />
              ) : isChecking ? (
                <Loader2 className="w-3.5 h-3.5 text-[#2c5534] animate-spin shrink-0" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#5c7861] shrink-0" />
              )}
              <span className={checkError ? 'text-[#b42318]' : ''}>
                {checkError ? checkError : statusMessage}
              </span>
            </div>
          </div>

          {/* Card 2: Result */}
          <div className="bg-white border border-[#e5e8df] rounded-2xl shadow-[0_2px_10px_rgba(24,38,26,0.04)] p-6 flex flex-col">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#e9efe6] text-[#2c5534] text-xs font-semibold flex items-center justify-center font-mono">
                  2
                </span>
                <h2 className="font-display text-[15px] font-bold text-[#1a221b]">Result</h2>
              </div>
              <span className="text-xs font-medium text-[#687369] whitespace-nowrap">
                Teachable Machine
              </span>
            </div>

            {isChecking ? (
              <div className="mt-4 flex-1 rounded-xl bg-[#f8f9f4] p-5 min-h-[280px] flex flex-col items-center justify-center text-center">
                <div className="w-16 h-16 rounded-full border border-[#dce2d4] flex items-center justify-center">
                  <Loader2 className="w-6 h-6 text-[#2c5534] animate-spin" />
                </div>
                <p className="mt-4 text-sm font-semibold text-[#1a221b]">
                  Running on-device scan
                </p>
                <p className="mt-1 text-xs text-[#687369] max-w-[240px]">
                  Classifying your leaf locally with Teachable Machine.
                </p>
              </div>
            ) : result ? (
              <div className="mt-4 flex-1 flex flex-col">
                {/* Match breakdown box */}
                <div className="rounded-xl bg-[#f8f9f4] border border-[#e8ece2] p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span className="text-xs text-[#687369]">Top match</span>
                      <h3 className="font-display text-xl font-bold text-[#1a221b] mt-0.5">
                        {result.topMatch.className}
                      </h3>
                    </div>
                    <div className="text-right">
                      <div className="font-mono text-2xl font-bold text-[#1a221b] tabular-nums leading-none">
                        {Math.round(result.topMatch.probability * 100)}%
                      </div>
                      <span className="text-xs text-[#687369] mt-0.5 block">confidence</span>
                    </div>
                  </div>

                  <div className="mt-3 h-2 w-full rounded-full bg-[#e4e8de] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#2c5534] transition-all duration-300"
                      style={{ width: `${Math.round(result.topMatch.probability * 100)}%` }}
                    />
                  </div>

                  {result.otherMatches.length > 0 && (
                    <div className="mt-4">
                      <p className="text-xs font-medium text-[#5e685f] mb-2.5">Other matches</p>
                      <div className="space-y-2.5">
                        {result.otherMatches.map((match) => {
                          const pct = Math.round(match.probability * 100);
                          return (
                            <div key={match.className}>
                              <div className="flex items-center justify-between text-xs text-[#3b453c]">
                                <span>{match.className}</span>
                                <span className="font-mono text-[#525e53] tabular-nums">
                                  {pct}%
                                </span>
                              </div>
                              <div className="mt-1 h-1 w-full rounded-full bg-[#e4e8de] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[#8aa38d] transition-all duration-300"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Care steps */}
                <div id="care-steps" className="mt-5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#2c5534] shrink-0" />
                    <h3 className="font-display text-[15px] font-bold text-[#1a221b]">
                      Care steps
                    </h3>
                  </div>
                  <ul className="mt-3 space-y-2.5">
                    {result.careSteps.map((step, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 text-[13px] leading-relaxed text-[#2b362c]"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#8aa38d] shrink-0 mt-0.5" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Wrong result? */}
                <div className="mt-5 pt-4 border-t border-[#e8ece2]">
                  <h4 className="text-sm font-semibold text-[#1a221b]">Wrong result?</h4>
                  <p className="text-xs text-[#687369] mt-0.5">
                    Save the correct label locally to improve future checks.
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    <select
                      aria-label="Correct leaf label"
                      value={selectedCorrection}
                      onChange={(e) => setSelectedCorrection(e.target.value)}
                      className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-white border border-[#dce0d5] text-xs text-[#1a221b] focus:outline-none focus:border-[#2c5534]"
                    >
                      <option value="">Correct label...</option>
                      {(result.labels.length > 0 ? result.labels : DEFAULT_CLASS_OPTIONS).map((label) => (
                        <option key={label} value={label}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!selectedCorrection || isSavingCorrection}
                      onClick={handleSaveCorrectionClick}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 ${
                        !selectedCorrection || isSavingCorrection
                          ? 'bg-[#98ad9b] cursor-not-allowed'
                          : 'bg-[#2c5534] hover:bg-[#23452a] cursor-pointer'
                      }`}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      disabled={corrections.length === 0}
                      onClick={onClearCorrections}
                      className="px-3.5 py-2 rounded-lg bg-white border border-[#dce0d5] hover:bg-[#f2f4ec] disabled:opacity-55 text-xs font-medium text-[#1a221b] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                    >
                      Clear
                    </button>
                  </div>
                  {correctionSummary && (
                    <p className="mt-2.5 text-xs text-[#687369]">{correctionSummary}</p>
                  )}
                </div>

                {/* Plant chat */}
                <div id="ask-gemini" className="mt-5 pt-4 border-t border-[#e8ece2]">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-[#1a221b]">Plant chat</h4>
                    <span className="text-xs text-[#687369]">Gemini</span>
                  </div>

                  <div className="mt-2.5 rounded-xl bg-[#f8f9f4] border border-[#e8ece2] p-3 min-h-[72px] max-h-[210px] overflow-y-auto space-y-2.5">
                    {messages.length === 0 ? (
                      <div className="inline-block bg-white border border-[#e3e7dc] rounded-lg px-3 py-2 text-xs text-[#4b564c]">
                        Ask anything about this result or plant care.
                      </div>
                    ) : (
                      messages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`flex ${
                            msg.role === 'user' ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          <div
                            className={`max-w-[88%] rounded-lg px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                              msg.role === 'user'
                                ? 'bg-[#2c5534] text-white'
                                : msg.error
                                ? 'bg-[#fdf2f2] border border-[#f5d0ce] text-[#b42318]'
                                : 'bg-white border border-[#e3e7dc] text-[#1a221b]'
                            }`}
                          >
                            {msg.text}
                          </div>
                        </div>
                      ))
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span className="text-[#687369]">Try asking:</span>
                    {result.suggestedQuestions.map((question) => (
                      <button
                        key={question}
                        type="button"
                        disabled={isSendingChat}
                        onClick={() => onSendMessage(question)}
                        className="underline underline-offset-2 text-[#2b362c] hover:text-[#2c5534] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {question}
                      </button>
                    ))}
                  </div>

                  <form onSubmit={handleSendChat} className="mt-2.5 flex items-stretch gap-2">
                    <textarea
                      ref={chatInputRef}
                      rows={2}
                      value={chatDraft}
                      onChange={(e) => setChatDraft(e.target.value)}
                      onKeyDown={handleChatKeyDown}
                      placeholder="Ask a plant-care question..."
                      aria-label="Ask a plant-care question"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-[#dce0d5] text-xs text-[#1a221b] placeholder:text-[#788379] resize-none focus:outline-none focus:border-[#2c5534]"
                    />
                    <button
                      type="submit"
                      disabled={!chatDraft.trim() || isSendingChat}
                      className={`px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                        !chatDraft.trim() || isSendingChat
                          ? 'bg-[#98ad9b] cursor-not-allowed'
                          : 'bg-[#2c5534] hover:bg-[#23452a] cursor-pointer'
                      }`}
                    >
                      {isSendingChat ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      Ask
                    </button>
                  </form>

                  <p className="mt-2 text-[11px] text-[#687369]">
                    Question and result are sent to Gemini. Your photo stays on this device.
                  </p>

                  <button
                    type="button"
                    onClick={onNewPhoto}
                    className="mt-3.5 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-[#dce0d5] hover:bg-[#f2f4ec] text-xs font-medium text-[#1a221b] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[#5b665c]" />
                    New photo
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex-1 rounded-xl bg-[#f8f9f4] p-5 min-h-[280px] flex flex-col items-center justify-center text-center">
                <div className="w-20 h-20 rounded-full border border-[#e3e7dc] flex items-center justify-center">
                  <div className="w-14 h-14 rounded-full bg-[#edf2ea] flex items-center justify-center text-[#5c7861]">
                    <Leaf className="w-6 h-6" strokeWidth={1.8} />
                  </div>
                </div>
                <p className="mt-4 text-[15px] font-semibold text-[#1a221b]">
                  No photo checked yet
                </p>
                <p className="mt-1.5 text-xs text-[#687369] max-w-[235px] leading-relaxed">
                  Add a leaf photo to see the result and care steps.
                </p>
              </div>
            )}

            <p className="mt-4 pt-3 border-t border-[#ecefe7] text-xs text-[#6d786e]">
              Visual estimate only — inspect your plant before treating.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function formatCorrectionSummary(corrections: SavedCorrection[]): string {
  if (corrections.length === 0) return '';
  const counts = new Map<string, number>();
  for (const c of corrections) {
    counts.set(c.correctedLabel, (counts.get(c.correctedLabel) ?? 0) + 1);
  }
  const parts = Array.from(counts.entries()).map(([label, count]) => `${label}: ${count}`);
  return `Saved (${corrections.length}): ${parts.join(' · ')}`;
}
