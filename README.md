# varunox

## JARVIS

Lokaler Web-Assistent mit dem detaillierten Jarvis-System-Prompt.

### Start (Localhost)

```bash
cd jarvis
npm install
npm run dev
```

Dann öffnen:

- **UI:** http://localhost:5173  
- **API:** http://localhost:8787  

Oder Production-Build:

```bash
cd jarvis
npm install
npm run build
npm start
# → http://localhost:8787
```

### Features

- Alle Antwortmodi: Schnell, Standard, Tief, Elite, Lehrer, Kritik, Brainstorm, Code, Stimme
- Slash-Befehle: `/elite`, `/stimme`, `/opt`, `/plan`, `/status`, …
- Interaktive Optionen A–H
- Spracheingabe / Sprachausgabe (Browser Web Speech API)
- Offline-Demo ohne API-Key; optional OpenAI-kompatibler Key in den Einstellungen

### Prompt

Siehe [`prompts/JARVIS_SYSTEM_PROMPT.md`](prompts/JARVIS_SYSTEM_PROMPT.md).
