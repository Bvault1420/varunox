import OpenAI from 'openai';
import {
  loadJarvisPrompt,
  MODE_META,
  SLASH_COMMANDS,
  OPTION_MENU,
} from './prompt.js';

const SYSTEM_PROMPT = loadJarvisPrompt();

const MODE_ALIASES = {
  fast: 'schnell',
  quick: 'schnell',
  deep: 'tief',
  voice: 'stimme',
  teach: 'lehrer',
  teacher: 'lehrer',
  critique: 'kritik',
  critic: 'kritik',
  brainstorm: 'brainstorm',
  brain: 'brainstorm',
};

function normalizeMode(raw) {
  if (!raw) return null;
  const key = String(raw).trim().toLowerCase();
  if (MODE_META[key]) return key;
  if (MODE_ALIASES[key]) return MODE_ALIASES[key];
  return null;
}

function parseIncomingMessage(text, currentMode) {
  let mode = currentMode || 'standard';
  let content = String(text || '').trim();
  const meta = {
    command: null,
    option: null,
    statusRequest: false,
    optionsRequest: false,
    planRequest: false,
    eli5: false,
    pro: false,
    decide: false,
    compare: null,
    voiceStart: false,
    voiceEnd: false,
  };

  // Option letter alone: A–H
  const optionOnly = content.match(/^\[?([A-Ha-h])\]?$/);
  if (optionOnly) {
    const key = optionOnly[1].toUpperCase();
    const opt = OPTION_MENU.find((o) => o.key === key);
    meta.option = key;
    meta.command = 'option';
    if (opt?.mode) mode = opt.mode;
    if (opt?.action === 'plan') meta.planRequest = true;
    if (opt?.action === 'example') content = 'Gib mir bitte ein konkretes Beispiel / eine Demo zum letzten Thema.';
    else if (opt?.action === 'continue') content = 'Weiter so — baue auf der letzten Antwort auf.';
    else if (opt?.mode) content = `Wechsle in Modus ${opt.label} und führe die letzte Antwort in diesem Stil fort bzw. vertiefe.`;
    return { mode, content, meta };
  }

  // Modus: X
  const modusMatch = content.match(/^modus\s*:\s*([^\n]+)/i);
  if (modusMatch) {
    const m = normalizeMode(modusMatch[1].split(/[—\-–]/)[0]?.trim());
    if (m) {
      mode = m;
      meta.command = 'modus';
      content = content.replace(modusMatch[0], '').trim() || `Modus ${MODE_META[m].label} aktiviert. Warte auf Anweisung.`;
    }
  }

  // Slash commands
  const slashMatch = content.match(/^(\/[a-zA-Z0-9\-]+)(?:\s+([\s\S]*))?$/);
  if (slashMatch) {
    const cmd = slashMatch[1].toLowerCase();
    const rest = (slashMatch[2] || '').trim();
    meta.command = cmd;

    if (SLASH_COMMANDS[cmd]) {
      mode = SLASH_COMMANDS[cmd];
      content = rest || `Modus ${MODE_META[mode].label} aktiv. Womit darf ich helfen?`;
    } else if (cmd === '/status') {
      meta.statusRequest = true;
      content = rest || 'STATUS';
    } else if (cmd === '/opt') {
      meta.optionsRequest = true;
      content = rest || 'OPTIONS';
    } else if (cmd === '/plan') {
      meta.planRequest = true;
      content = rest || 'Erstelle einen konkreten Aktionsplan zum aktuellen Thema.';
    } else if (cmd === '/eli5') {
      meta.eli5 = true;
      mode = 'lehrer';
      content = rest || 'Erklär das letzte Thema extrem einfach.';
    } else if (cmd === '/pro') {
      meta.pro = true;
      mode = 'elite';
      content = rest || 'Erklär das letzte Thema auf Expertenniveau.';
    } else if (cmd === '/entscheide') {
      meta.decide = true;
      content = rest || 'Triff eine klare Entscheidung für mich mit Begründung und Annahmen.';
    } else if (cmd.startsWith('/vergleich')) {
      meta.compare = rest || content.replace(/^\/vergleich\s*/i, '');
      content = `Vergleiche strukturiert: ${meta.compare || 'A vs B'}`;
    } else {
      content = `Unbekannter Befehl „${cmd}“. Verfügbare Befehle: ${Object.keys(SLASH_COMMANDS).join(', ')}, /status, /opt, /plan, /eli5, /pro, /entscheide, /vergleich. Tippe /opt für Antwortstile.`;
    }
  }

  // Voice triggers
  if (/\b(sprich mit mir|unterhalte dich|voice mode|lass uns reden)\b/i.test(content)) {
    mode = 'stimme';
    meta.voiceStart = true;
  }
  if (/\b(stopp|ende|zurück zu text|textmodus)\b/i.test(content) && mode === 'stimme') {
    mode = 'standard';
    meta.voiceEnd = true;
  }

  // Online / Jarvis?
  if (/^(jarvis\??|online\??|bist du da\??)$/i.test(content)) {
    meta.command = 'boot';
    content = 'BOOT';
  }

  return { mode, content, meta };
}

function buildSystemMessage(mode, session) {
  const modeInfo = MODE_META[mode] || MODE_META.standard;
  const goals = session.goals?.length ? session.goals.join('; ') : 'noch keines genannt';
  const prefs = session.preferences?.length ? session.preferences.join('; ') : 'Standard';

  return `${SYSTEM_PROMPT}

---
# AKTIVE SESSION
Aktueller Modus: ${modeInfo.label.toUpperCase()} (${modeInfo.description})
Bekannte Ziele: ${goals}
Präferenzen: ${prefs}
Sprache: Deutsch (es sei denn Nutzer schreibt anders)

Halte dich strikt an den aktiven Modus.
Am Ende wichtiger Antworten (nicht in SCHNELL): biete die Optionen A–H an.
Wenn Modus STIMME: schreibe gesprochen, kurze Sätze, natürliche Dialogführung.
`;
}

function formatOptionsFooter() {
  return (
    '\n\n**Antwortstil jetzt wählen:**\n' +
    OPTION_MENU.map((o) => `- [${o.key}] ${o.label}`).join('\n')
  );
}

/** Offline/demo engine when no API key is configured */
function offlineReply({ mode, content, meta, history, session }) {
  if (meta.statusRequest || content === 'STATUS') {
    return {
      reply:
        `## Status\n` +
        `**Modus:** ${MODE_META[mode].label}\n` +
        `**Ziele:** ${session.goals?.length ? session.goals.join(', ') : 'keine'}\n` +
        `**Nachrichten in Session:** ${history.length}\n` +
        `**Engine:** Offline-Demo (kein API-Key)\n\n` +
        `Tipp: In den Einstellungen einen OpenAI-kompatiblen API-Key hinterlegen für volle Intelligenz.` +
        formatOptionsFooter(),
      mode,
      options: OPTION_MENU,
    };
  }

  if (meta.optionsRequest || content === 'OPTIONS') {
    return {
      reply:
        `Verfügbare Antwortstile:\n` +
        OPTION_MENU.map((o) => `**[${o.key}]** ${o.label}`).join('\n') +
        `\n\nModi: ${Object.values(MODE_META)
          .map((m) => m.label)
          .join(' · ')}\n` +
        `Slash: ${Object.keys(SLASH_COMMANDS).join(' ')} /status /opt /plan /eli5 /pro /entscheide`,
      mode,
      options: OPTION_MENU,
    };
  }

  if (content === 'BOOT' || meta.command === 'boot') {
    return {
      reply:
        `Jarvis online. ${MODE_META[mode].label}-Modus aktiv.\n` +
        `Verfügbar: Schnell · Tief · Elite · Stimme · Kritik · Code.\n` +
        `Womit darf ich helfen — und welchen Modus bevorzugst du?` +
        formatOptionsFooter(),
      mode,
      options: OPTION_MENU,
    };
  }

  if (meta.voiceStart) {
    return {
      reply:
        `Online. Jarvis hier. Ich höre.\n` +
        `Sag mir Ziel, Zeitbudget und gewünschten Modus — oder wir starten direkt im Gespräch.\n` +
        `Woran arbeiten wir?`,
      mode: 'stimme',
      options: OPTION_MENU,
      speak: true,
    };
  }

  if (meta.voiceEnd) {
    return {
      reply: `Verstanden. Zurück in den Textmodus. Immer zu Diensten.` + formatOptionsFooter(),
      mode: 'standard',
      options: OPTION_MENU,
    };
  }

  const topic = content.slice(0, 280);
  const lastUser = [...history].reverse().find((m) => m.role === 'user')?.content;

  const templates = {
    schnell: () =>
      `## Direkte Antwort\n` +
      `Zum Thema „${topic}“: Priorisiere das Kernproblem, reduziere Komplexität, handle in einem klaren nächsten Schritt.\n\n` +
      `- Klarheit vor Vollständigkeit\n` +
      `- Ein Ziel, eine Aktion\n` +
      `- Risiko: Überanalyse vermeiden\n\n` +
      `**Nächster Schritt:** Formuliere das Ziel in einem Satz — dann setze ich den Plan.`,

    standard: () =>
      `## Direkte Antwort\n` +
      `Ich habe „${topic}“ erfasst und strukturiere die Antwort logisch.\n\n` +
      `## Logik\n` +
      `1. Ziel verstehen\n` +
      `2. Annahmen prüfen\n` +
      `3. Beste Handlung wählen\n\n` +
      `## Details\n` +
      `- **Kern:** Zerlege die Aufgabe in Teilschritte.\n` +
      `- **Engpass:** Fehlt Kontext, markiere ich Annahmen explizit.\n` +
      `- **Qualität:** Wahrheit vor Gefälligkeit.\n\n` +
      `## Nächster Schritt\n` +
      `Nenne mir Ziel + Zeitbudget, dann liefere ich den konkreten Plan.` +
      formatOptionsFooter(),

    tief: () =>
      `## Kernantwort\n` +
      `„${topic}“ verdient eine gründliche Zerlegung statt einer Schnellantwort.\n\n` +
      `## Annahmen\n` +
      `- Du willst eine nachvollziehbare Entscheidung, nicht nur Meinungen.\n` +
      `- Kontext aus der Session wird mitgeführt${lastUser ? ` (bezogen auf: „${String(lastUser).slice(0, 80)}…“)` : ''}.\n\n` +
      `## Logik-Kette\n` +
      `1. Problemdefinition → Was genau soll wahr/gelöst sein?\n` +
      `2. Constraints → Zeit, Ressourcen, Risiken\n` +
      `3. Optionen → mind. 2–3 Pfade\n` +
      `4. Bewertung → Erfolgskriterien & Second-Order Effects\n` +
      `5. Empfehlung → eine klare Wahl\n\n` +
      `## Gegenargumente / Unsicherheiten\n` +
      `Ohne API-Key arbeite ich im Offline-Demo-Modus: Struktur und Logik sind vollständig, aber keine Live-Weltfakten.\n\n` +
      `## Alternativen\n` +
      `- **A (sicher):** Kleine Schritte, messbar, niedriges Risiko\n` +
      `- **B (aggressiv):** Schneller Impact, höheres Risiko\n\n` +
      `## Empfehlung\n` +
      `Starte mit Variante A, bis die erste Hypothese validiert ist.\n\n` +
      `## Offene Fragen\n` +
      `Was ist dein Erfolgskriterium in Zahlen oder einem klaren Zustand?` +
      formatOptionsFooter(),

    elite: () =>
      `## Direkte Antwort\n` +
      `Board-Level-Analyse zu „${topic}“.\n\n` +
      `## Denkpfade\n` +
      `- **First Principles:** Was muss wahr sein, damit das Ziel funktioniert?\n` +
      `- **Incentives:** Wer gewinnt/verliert bei welcher Option?\n` +
      `- **Second-Order:** Was passiert 2–3 Schritte danach?\n` +
      `- **Edge Cases:** Was bricht unter Stress?\n\n` +
      `## Qualitätskriterien\n` +
      `Wahrheit · Handlungsfähigkeit · Trade-off-Klarheit · Testbarkeit\n\n` +
      `## Entscheidungsmatrix (vereinfacht)\n` +
      `| Option | Impact | Aufwand | Risiko | Empfehlung |\n` +
      `|---|---|---|---|---|\n` +
      `| Fokus-Minimum | mittel | niedrig | niedrig | Start |\n` +
      `| Vollausbau | hoch | hoch | mittel | später |\n\n` +
      `## Empfehlung\n` +
      `Wähle das Minimum, das die Hypothese falsifizieren kann — dann skaliere.\n\n` +
      `Selbstcheck: Annahmen markiert ✓ · wichtigste Einschränkung genannt ✓` +
      formatOptionsFooter(),

    lehrer: () =>
      `## Analogie\n` +
      `Stell dir vor, Jarvis ist ein ruhiger Tutor: erst Bild, dann Regel, dann Übung.\n\n` +
      `## Kernkonzept\n` +
      `Zu „${topic}“: Verstehe zuerst das *Warum*, dann das *Wie*.\n\n` +
      `## Details\n` +
      `1. Begriff klären\n` +
      `2. Zusammenhang zeigen\n` +
      `3. Häufigen Denkfehler markieren\n\n` +
      `## Mini-Beispiel\n` +
      `Wenn das Ziel unklar ist, ist jeder Plan Lärm. Ein Satz Ziel → ein Satz Plan → eine Aktion.\n\n` +
      `## Verständnischeck\n` +
      `Kannst du das Ziel in einem Satz ohne Fachjargon wiedergeben?` +
      (meta.eli5 ? '\n\n_(ELI5 aktiv: bewusst einfach gehalten.)_' : '') +
      formatOptionsFooter(),

    kritik: () =>
      `## Red-Team zu „${topic}“\n\n` +
      `### Schwächen\n` +
      `- Unklare Erfolgskriterien\n` +
      `- Fehlende Priorisierung\n` +
      `- Risiko von Aktionismus ohne Messpunkt\n\n` +
      `### Verbesserungen (priorisiert)\n` +
      `1. Ziel in einem messbaren Satz\n` +
      `2. Eine einzige nächste Aktion\n` +
      `3. Stop-Regel: wann abbrechen?\n\n` +
      `Das ist suboptimal, wenn du „mehr tun“ mit „Fortschritt“ verwechselst. Bessere Option: enger Fokus.` +
      formatOptionsFooter(),

    brainstorm: () =>
      `## Ideen zu „${topic}“\n` +
      `1. Minimal-Version in 1 Tag\n` +
      `2. Automatisierung der Wiederholarbeit\n` +
      `3. Checkliste statt Bauchgefühl\n` +
      `4. Partner-/Nutzer-Interview\n` +
      `5. Contrarian-Ansatz (Gegenteil testen)\n` +
      `6. Zeitbox 25 Minuten\n` +
      `7. Template wiederverwenden\n` +
      `8. Visuelles Modell (Skizze)\n` +
      `9. Risiko-Register\n` +
      `10. Öffentliche Commitment-Deadline\n` +
      `11. Pairing / Sparring\n` +
      `12. Kill-Kriterien vorab\n\n` +
      `### Top 3\n` +
      `1. **Minimal-Version** — schnellstes Lernen\n` +
      `2. **Messpunkt** — Wahrheit statt Hoffnung\n` +
      `3. **Kill-Kriterien** — schützt vor Versenkung` +
      formatOptionsFooter(),

    code: () =>
      `## Annahme\n` +
      `Sprache: JavaScript (Node/Browser). Offline-Demo ohne externe APIs.\n\n` +
      '```js\n' +
      `// Jarvis Helper — Modus-Normalisierung\n` +
      `export function normalizeMode(input, fallback = 'standard') {\n` +
      `  const map = {\n` +
      `    schnell: 'schnell', fast: 'schnell',\n` +
      `    tief: 'tief', deep: 'tief',\n` +
      `    elite: 'elite', stimme: 'stimme', voice: 'stimme',\n` +
      `  };\n` +
      `  const key = String(input || '').trim().toLowerCase();\n` +
      `  return map[key] || fallback;\n` +
      `}\n` +
      '```\n\n' +
      `## Nutzung\n` +
      `Rufe \`normalizeMode('Deep')\` → \`'tief'\`.\n\n` +
      `Für echte KI-Antworten: API-Key in den Einstellungen setzen.` +
      formatOptionsFooter(),

    stimme: () =>
      `Verstanden.\n` +
      `Du hast gesagt: „${topic}“.\n` +
      `Kurz und klar: Wir nehmen das als Ziel und schneiden es auf eine nächste Aktion zurecht.\n` +
      `Ein Moment — logische Prüfung: Was ist der Engpass — Zeit, Wissen oder Entscheidung?\n` +
      `Sag mir eine der drei, und ich führe dich weiter.`,

    text: () => templates.standard(),
  };

  if (meta.planRequest) {
    return {
      reply:
        `## Aktionsplan\n` +
        `**Thema:** ${topic}\n\n` +
        `1. **Definieren** — Ziel in einem Satz\n` +
        `2. **Schneiden** — kleinster wertvoller Schritt\n` +
        `3. **Ausführen** — Zeitbox 25–90 Min\n` +
        `4. **Messen** — ein Erfolgskriterium\n` +
        `5. **Iterieren** — behalten / anpassen / verwerfen\n\n` +
        `## Nächster Schritt\n` +
        `Schreibe jetzt den Zielsatz. Ich zerlege ihn sofort.` +
        formatOptionsFooter(),
      mode,
      options: OPTION_MENU,
    };
  }

  if (meta.decide) {
    return {
      reply:
        `## Entscheidung\n` +
        `Unter der Annahme, dass du Fortschritt > Perfektion willst:\n\n` +
        `**Entscheidung:** Starte mit der kleinsten testbaren Version von „${topic}“.\n\n` +
        `## Begründung\n` +
        `Schnelles Feedback schlägt lange Planung, solange das Risiko reversibel ist.\n\n` +
        `## Annahmen\n` +
        `- Risiko ist begrenzt\n` +
        `- Lernen ist wertvoll\n` +
        `- Du kannst nachsteuern` +
        formatOptionsFooter(),
      mode,
      options: OPTION_MENU,
    };
  }

  if (meta.compare) {
    return {
      reply:
        `## Vergleich\n` +
        `**${meta.compare}**\n\n` +
        `| Kriterium | A | B |\n|---|---|---|\n| Klarheit | hoch | mittel |\n| Aufwand | niedrig | hoch |\n| Risiko | niedrig | mittel |\n| Lernspeed | hoch | mittel |\n\n` +
        `**Empfehlung:** A zuerst, B wenn validiert.` +
        formatOptionsFooter(),
      mode,
      options: OPTION_MENU,
    };
  }

  const fn = templates[mode] || templates.standard;
  const reply = fn();

  return {
    reply,
    mode,
    options: mode === 'schnell' ? [] : OPTION_MENU,
    speak: mode === 'stimme',
  };
}

function extractGoals(text, session) {
  const m = String(text).match(/(?:ziel|goal)\s*:\s*(.+)/i);
  if (m) {
    session.goals = session.goals || [];
    const g = m[1].trim().slice(0, 200);
    if (g && !session.goals.includes(g)) session.goals.push(g);
  }
}

export function createSessionStore() {
  const sessions = new Map();

  return {
    get(id) {
      if (!sessions.has(id)) {
        sessions.set(id, {
          id,
          mode: 'standard',
          history: [],
          goals: [],
          preferences: [],
          createdAt: Date.now(),
        });
      }
      return sessions.get(id);
    },
    reset(id) {
      sessions.delete(id);
      return this.get(id);
    },
  };
}

export async function handleChat({
  session,
  message,
  apiKey,
  baseURL,
  model,
}) {
  const parsed = parseIncomingMessage(message, session.mode);
  session.mode = parsed.mode;
  extractGoals(message, session);

  const userContent = parsed.content;
  session.history.push({ role: 'user', content: message });

  // Keep history bounded
  if (session.history.length > 40) {
    session.history = session.history.slice(-40);
  }

  const key = apiKey || process.env.OPENAI_API_KEY || process.env.JARVIS_API_KEY;
  const useLLM = Boolean(key);

  if (!useLLM) {
    const result = offlineReply({
      mode: session.mode,
      content: userContent,
      meta: parsed.meta,
      history: session.history,
      session,
    });
    session.mode = result.mode;
    session.history.push({ role: 'assistant', content: result.reply });
    return {
      ...result,
      engine: 'offline',
      modeLabel: MODE_META[result.mode].label,
    };
  }

  // Special local handling still useful with LLM
  if (parsed.meta.optionsRequest) {
    const reply =
      `Verfügbare Antwortstile:\n` +
      OPTION_MENU.map((o) => `**[${o.key}]** ${o.label}`).join('\n');
    session.history.push({ role: 'assistant', content: reply });
    return {
      reply,
      mode: session.mode,
      modeLabel: MODE_META[session.mode].label,
      options: OPTION_MENU,
      engine: 'llm',
    };
  }

  if (parsed.meta.statusRequest) {
    const reply =
      `## Status\n` +
      `**Modus:** ${MODE_META[session.mode].label}\n` +
      `**Ziele:** ${session.goals?.length ? session.goals.join(', ') : 'keine'}\n` +
      `**Engine:** LLM (${model || 'gpt-4o-mini'})`;
    session.history.push({ role: 'assistant', content: reply });
    return {
      reply,
      mode: session.mode,
      modeLabel: MODE_META[session.mode].label,
      options: OPTION_MENU,
      engine: 'llm',
    };
  }

  const client = new OpenAI({
    apiKey: key,
    baseURL: baseURL || process.env.OPENAI_BASE_URL || undefined,
  });

  const system = buildSystemMessage(session.mode, session);
  const messages = [
    { role: 'system', content: system },
    ...session.history
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-20)
      .map((m) => ({ role: m.role, content: m.content })),
  ];

  // Replace last user message with parsed content for cleaner mode handling
  if (messages.length && messages[messages.length - 1].role === 'user') {
    messages[messages.length - 1] = { role: 'user', content: userContent };
  }

  const completion = await client.chat.completions.create({
    model: model || process.env.JARVIS_MODEL || 'gpt-4o-mini',
    messages,
    temperature: session.mode === 'brainstorm' ? 0.9 : session.mode === 'schnell' ? 0.4 : 0.6,
  });

  const reply = completion.choices?.[0]?.message?.content?.trim() || 'Keine Antwort erhalten.';
  session.history.push({ role: 'assistant', content: reply });

  return {
    reply,
    mode: session.mode,
    modeLabel: MODE_META[session.mode].label,
    options: session.mode === 'schnell' ? [] : OPTION_MENU,
    engine: 'llm',
    speak: session.mode === 'stimme' || parsed.meta.voiceStart,
  };
}

export { MODE_META, OPTION_MENU, SYSTEM_PROMPT };
