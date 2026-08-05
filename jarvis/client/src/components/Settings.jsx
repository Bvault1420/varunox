export function Settings({ open, settings, onChange, onClose, onSave }) {
  if (!open) return null;

  return (
    <div className="settings" onClick={onClose} role="presentation">
      <div
        className="settings-panel"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Jarvis Einstellungen"
      >
        <h2>EINSTELLUNGEN</h2>
        <p>
          Optional: OpenAI-kompatiblen API-Key hinterlegen für volle Intelligenz. Ohne Key läuft
          Jarvis im Offline-Demo-Modus mit allen Modi und Befehlen.
        </p>

        <div className="field">
          <label htmlFor="apiKey">API Key</label>
          <input
            id="apiKey"
            type="password"
            placeholder="sk-… oder Groq/Ollama-Key"
            value={settings.apiKey || ''}
            onChange={(e) => onChange({ ...settings, apiKey: e.target.value })}
            autoComplete="off"
          />
        </div>

        <div className="field">
          <label htmlFor="baseURL">Base URL (optional)</label>
          <input
            id="baseURL"
            type="text"
            placeholder="https://api.openai.com/v1 oder http://localhost:11434/v1"
            value={settings.baseURL || ''}
            onChange={(e) => onChange({ ...settings, baseURL: e.target.value })}
          />
        </div>

        <div className="field">
          <label htmlFor="model">Modell</label>
          <input
            id="model"
            type="text"
            placeholder="gpt-4o-mini"
            value={settings.model || ''}
            onChange={(e) => onChange({ ...settings, model: e.target.value })}
          />
        </div>

        <div className="settings-actions">
          <button type="button" className="icon-btn" style={{ width: 'auto', padding: '0 12px' }} onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="send-btn" onClick={onSave}>
            Speichern
          </button>
        </div>
      </div>
    </div>
  );
}
