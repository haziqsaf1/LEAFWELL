import { useCallback, useEffect, useRef, useState } from 'react';
import { Heart } from 'lucide-react';
import { Header } from './components/Header';
import { LeafCheckWorkspace } from './components/LeafCheckWorkspace';
import type {
  ChatMessage,
  LeafCheckResult,
  PreparedLeafImage,
  SavedCorrection,
} from './types/leafwell';
import {
  clearCorrections,
  detectLeafWithTeachableMachine,
  loadCorrections,
  preloadTeachableModel,
  prepareLeafImageFromFile,
  prepareLeafImageFromVideo,
  saveCorrection,
} from './utils/leafScanner';

export default function App() {
  const [activeSection, setActiveSection] = useState<'leaf-check' | 'care-steps' | 'ask-gemini'>('leaf-check');
  const [preparedImage, setPreparedImage] = useState<PreparedLeafImage | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Ready');
  const [checkError, setCheckError] = useState<string | null>(null);
  const [result, setResult] = useState<LeafCheckResult | null>(null);
  const [corrections, setCorrections] = useState<SavedCorrection[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSendingChat, setIsSendingChat] = useState(false);

  const chatInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    loadCorrections()
      .then(setCorrections)
      .catch(() => setCorrections([]));

    preloadTeachableModel().catch(() => {
      // Model will retry cleanly when Check leaf is clicked
    });
  }, []);

  const handleNavigate = useCallback(
    (section: 'leaf-check' | 'care-steps' | 'ask-gemini') => {
      setActiveSection(section);
      if (section === 'leaf-check') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const target = document.getElementById(section);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (section === 'ask-gemini') {
          setTimeout(() => chatInputRef.current?.focus(), 250);
        }
      } else {
        document.getElementById('leaf-check')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    []
  );

  const handleImageSelected = useCallback(async (file: File) => {
    try {
      setCheckError(null);
      setResult(null);
      setMessages([]);
      setStatusMessage('Preparing photo...');
      const prepared = await prepareLeafImageFromFile(file);
      setPreparedImage(prepared);
      setStatusMessage('Photo ready');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to read that image file.';
      setCheckError(msg);
      setStatusMessage('Ready');
    }
  }, []);

  const handleCameraCaptured = useCallback(async (video: HTMLVideoElement) => {
    try {
      setCheckError(null);
      setResult(null);
      setMessages([]);
      setStatusMessage('Preparing camera photo...');
      const prepared = await prepareLeafImageFromVideo(video);
      setPreparedImage(prepared);
      setStatusMessage('Photo ready');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to capture camera frame.';
      setCheckError(msg);
      setStatusMessage('Ready');
    }
  }, []);

  const handleNewCheck = useCallback(() => {
    setPreparedImage(null);
    setResult(null);
    setCheckError(null);
    setMessages([]);
    setStatusMessage('Ready');
    setActiveSection('leaf-check');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleCheckLeaf = useCallback(async () => {
    if (!preparedImage || isChecking) return;

    setIsChecking(true);
    setCheckError(null);
    setStatusMessage('Checking leaf...');

    try {
      const tmResult = await detectLeafWithTeachableMachine(preparedImage.dataUrl);
      setResult(tmResult);
      setStatusMessage('Done');
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not run the Teachable Machine model on this photo.';
      setCheckError(message);
    } finally {
      setIsChecking(false);
    }
  }, [preparedImage, isChecking]);

  const handleSaveCorrection = useCallback(
    async (label: string) => {
      if (!preparedImage || !result) return;
      const updated = await saveCorrection(label, result.rawProbabilities, preparedImage.dataUrl);
      setCorrections(updated);
      const updatedResult = await detectLeafWithTeachableMachine(preparedImage.dataUrl);
      setResult(updatedResult);
    },
    [preparedImage, result]
  );

  const handleClearCorrections = useCallback(async () => {
    await clearCorrections();
    setCorrections([]);
    if (preparedImage && result) {
      const refreshed = await detectLeafWithTeachableMachine(preparedImage.dataUrl);
      setResult(refreshed);
    }
  }, [preparedImage, result]);

  const handleSendMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || isSendingChat) return;

      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        text: text.trim(),
      };

      const historyPayload = [...messages, userMsg]
        .filter((m) => !m.error && m.text.trim().length > 0)
        .map((m) => ({ role: m.role, text: m.text }));

      setMessages((prev) => [...prev, userMsg]);
      setIsSendingChat(true);

      try {
        const context = result
          ? {
              diagnosis: result.topMatch.className,
              confidence: `${Math.round(result.topMatch.probability * 100)}%`,
              alternatives: result.otherMatches.map(
                (m) => `${m.className}: ${Math.round(m.probability * 100)}%`
              ),
              careSteps: result.careSteps,
            }
          : {};

        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: historyPayload,
            context,
          }),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data?.error || 'Could not reach Gemini.');
        }

        const assistantMsg: ChatMessage = {
          id: `assistant-${Date.now() + 1}`,
          role: 'assistant',
          text: String(data.reply ?? '').trim(),
        };
        setMessages((prev) => [...prev, assistantMsg]);
      } catch (err) {
        const errorText = err instanceof Error ? err.message : 'Unable to reach Gemini right now.';
        setMessages((prev) => [
          ...prev,
          {
            id: `assistant-err-${Date.now() + 1}`,
            role: 'assistant',
            text: errorText,
            error: true,
          },
        ]);
      } finally {
        setIsSendingChat(false);
      }
    },
    [messages, isSendingChat, result]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#f6f7f1] text-[#1a221b]">
      <Header
        activeSection={activeSection}
        onNavigate={handleNavigate}
        onNewCheck={handleNewCheck}
      />

      <main className="flex-1">
        <LeafCheckWorkspace
          preparedImage={preparedImage}
          onImageSelected={handleImageSelected}
          onCameraCaptured={handleCameraCaptured}
          onNewPhoto={handleNewCheck}
          onCheckLeaf={handleCheckLeaf}
          isChecking={isChecking}
          statusMessage={statusMessage}
          checkError={checkError}
          result={result}
          corrections={corrections}
          onSaveCorrection={handleSaveCorrection}
          onClearCorrections={handleClearCorrections}
          messages={messages}
          isSendingChat={isSendingChat}
          onSendMessage={handleSendMessage}
          chatInputRef={chatInputRef}
        />
      </main>

      <footer className="border-t border-[#e5e8df] bg-[#f6f7f1]">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#687369]">
          <span>Leafwell · Plant leaf checker</span>
          <span className="inline-flex items-center gap-1.5">
            <Heart className="w-3.5 h-3.5 text-[#5c7861]" />
            Local scan &amp; Gemini chat
          </span>
        </div>
      </footer>
    </div>
  );
}
