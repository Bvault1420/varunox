import { useCallback, useEffect, useRef, useState } from 'react';
import { BootScreen } from './components/BootScreen';
import { Message, Typing } from './components/Message';
import { Settings } from './components/Settings';
import { useSpeech } from './hooks/useSpeech';
import { fetchMeta, loadSettings, resetSession, saveSettings, sendChat } from './lib/api';

const DEFAULT_MODES = [
  { id: 'schnell', label: 'Schnell' },
  { id: 'standard', label: 'Standard' },
  { id: 'tief', label: 'Tief' },
  { id: 'elite', label: 'Elite' },
  { id: 'lehrer', label: 'Lehrer' },
  { id: 'kritik', label: 'Kritik' },
  { id: 'brainstorm', label: 'Brainstorm' },
  { id: 'code', label: 'Code' },
  { id: 'stimme', label: 'Stimme' },
];

const WELCOME = {
  role: 'assistant',
  content:
    'Jarvis online. Standardmodus aktiv. Verfügbar: Schnell · Tief · Elite · Stimme · Kritik · Code.\n\nWomit darf ich helfen — und welchen Modus bevorzugst du?\n\n**Antwortstil jetzt wählen:**\n- [A] Schneller & kürzer\n- [B] Tiefer & gründlicher\n- [C] Elite-Qualität\n- [D] Als Gespräch / Stimme\n- [E] Als Checkliste / Plan\n- [F] Als Kritik / Gegenposition\n- [G] Beispiel / Demo\n- [H] Weiter so',
  modeLabel: 'Standard',
  engine: 'offline',
  options: [
    { key: 'A', label: 'Schneller & kürzer' },
    { key: 'B', label: 'Tiefer & gründlicher' },
    { key: 'C', label: 'Elite-Qualität' },
    { key: 'D', label: 'Als Gespräch / Stimme' },
    { key: 'E', label: 'Als Checkliste / Plan' },
    { key: 'F', label: 'Als Kritik / Gegenposition' },
    { key: 'G', label: 'Beispiel / Demo' },
    { key: 'H', label: 'Weiter so' },
  ],
};

export default function App() {
  const [booted, setBooted] = useState(false);
  const [messages, setMessages] = useState([WELCOME]);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState('standard');
  const [modes, setModes] = useState(DEFAULT_MODES);
  const [busy, setBusy] = useState(false);
  const [engine, setEngine] = useState('offline');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState(() => loadSettings());
  const [voiceOut, setVoiceOut] = useState(true);
  const chatRef = useRef(null);
  const inputRef = useRef(null);

  const handleVoiceResult = useCallback((text) => {
    setInput((prev) => (prev ? `${prev} ${text}` : text));
  }, []);

  const speech = useSpeech({ onResult: handleVoiceResult });

  useEffect(() => {
    const t = setTimeout(() => setBooted(true), 2600);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    fetchMeta()
      .then((meta) => {
        if (meta.modes?.length) setModes(meta.modes.filter((m) => m.id !== 'text'));
      })
      .catch(() => {});

    fetch('/api/health')
      .then((r) => r.json())
      .then((h) => {
        if (h.hasApiKey || settings.apiKey) setEngine('llm');
      })
      .catch(() => {});
  }, [settings.apiKey]);

  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, busy]);

  const submit = async (raw) => {
    const text = String(raw ?? input).trim();
    if (!text || busy) return;

    setInput('');
    setBusy(true);
    setMessages((m) => [...m, { role: 'user', content: text }]);

    try {
      const data = await sendChat({ message: text, mode, settings });
      if (data.mode) setMode(data.mode);
      if (data.engine) setEngine(data.engine);

      const assistantMsg = {
        role: 'assistant',
        content: data.reply,
        modeLabel: data.modeLabel,
        engine: data.engine,
        options: data.options || [],
      };
      setMessages((m) => [...m, assistantMsg]);

      if (voiceOut && (data.speak || data.mode === 'stimme') && speech.ttsSupported) {
        speech.speak(data.reply);
      }
    } catch (err) {
      setMessages((m) => [
        ...m,
        {
          role: 'assistant',
          content: `Störung erkannt: ${err.message}\n\nPrüfe die Verbindung zum Server oder die API-Einstellungen.`,
          modeLabel: 'System',
          engine: 'error',
          options: [],
        },
      ]);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const switchMode = (id) => {
    setMode(id);
    if (id === 'stimme') {
      setMessages((m) => [
        ...m,
        {
          role: 'assistant',
          content:
            'Online. Jarvis hier. Ich höre. Sag mir Ziel, Zeitbudget und gewünschten Modus — oder wir starten direkt im Gespräch.',
          modeLabel: 'Stimme',
          engine,
          options: WELCOME.options,
        },
      ]);
      if (voiceOut) speech.speak('Online. Jarvis hier. Ich höre.');
    }
  };

  const handleReset = async () => {
    speech.stopSpeak();
    await resetSession().catch(() => {});
    setMessages([WELCOME]);
    setMode('standard');
    setInput('');
  };

  const save = () => {
    saveSettings(settings);
    setEngine(settings.apiKey ? 'llm' : 'offline');
    setSettingsOpen(false);
  };

  return (
    <>
      <BootScreen done={booted} />

      <div className="app">
        <header className="header">
          <div className="brand">
            <div className="brand-mark" aria-hidden>
              <span />
            </div>
            <div>
              <h1>JARVIS</h1>
              <p>Just A Rather Very Intelligent System</p>
            </div>
          </div>
          <div className="header-actions">
            <span className="chip">{modes.find((m) => m.id === mode)?.label || mode}</span>
            <button
              type="button"
              className={`icon-btn ${voiceOut ? 'active' : ''}`}
              title="Sprachausgabe"
              onClick={() => {
                setVoiceOut((v) => !v);
                speech.stopSpeak();
              }}
            >
              <span className="btn-label">{voiceOut ? 'TON' : 'STUMM'}</span>
            </button>
            <button
              type="button"
              className="icon-btn"
              title="Einstellungen"
              onClick={() => setSettingsOpen(true)}
            >
              <span className="btn-label">SET</span>
            </button>
            <button type="button" className="icon-btn" title="Session zurücksetzen" onClick={handleReset}>
              <span className="btn-label">RST</span>
            </button>
          </div>
        </header>

        <div className="modes" role="tablist" aria-label="Antwortmodi">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              className={`mode-btn ${mode === m.id ? 'active' : ''}`}
              onClick={() => switchMode(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="main">
          <div className="chat" ref={chatRef}>
            {messages.map((msg, i) => (
              <Message key={i} msg={msg} onOption={(key) => submit(key)} />
            ))}
            {busy ? <Typing /> : null}
          </div>

          <div className="composer-wrap">
            <div className="composer">
              <button
                type="button"
                className={`icon-btn ${speech.listening ? 'listening' : ''}`}
                title={speech.supported ? 'Spracheingabe' : 'Spracheingabe nicht unterstützt'}
                disabled={!speech.supported || busy}
                onClick={() => (speech.listening ? speech.stop() : speech.start())}
              >
                <span className="btn-label">MIC</span>
              </button>
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Frag Jarvis…  (/elite  /stimme  /opt  oder A–H)"
                rows={2}
                disabled={busy}
              />
              <button
                type="button"
                className="send-btn"
                disabled={busy || !input.trim()}
                onClick={() => submit()}
              >
                Senden
              </button>
            </div>
            <div className="hint-row">
              <span className={`engine-dot ${engine === 'llm' ? '' : 'offline'}`}>
                {engine === 'llm' ? 'LLM aktiv' : 'Offline-Demo · API-Key optional'}
              </span>
              <span>Enter senden · Shift+Enter neue Zeile · „Sprich mit mir“ für Voice</span>
            </div>
          </div>
        </div>
      </div>

      <Settings
        open={settingsOpen}
        settings={settings}
        onChange={setSettings}
        onClose={() => setSettingsOpen(false)}
        onSave={save}
      />
    </>
  );
}
