import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function loadJarvisPrompt() {
  const candidates = [
    path.resolve(__dirname, '../../prompts/JARVIS_SYSTEM_PROMPT.md'),
    path.resolve(__dirname, '../prompts/JARVIS_SYSTEM_PROMPT.md'),
  ];

  for (const file of candidates) {
    if (fs.existsSync(file)) {
      const raw = fs.readFileSync(file, 'utf8');
      const match = raw.match(/=== BEGIN PROMPT ===([\s\S]*?)=== END PROMPT ===/);
      if (match) return match[1].trim();
      return raw.trim();
    }
  }

  throw new Error('JARVIS_SYSTEM_PROMPT.md not found');
}

export const MODE_META = {
  schnell: { id: 'schnell', label: 'Schnell', description: 'Kurz & präzise' },
  standard: { id: 'standard', label: 'Standard', description: 'Ausgewogen' },
  tief: { id: 'tief', label: 'Tief', description: 'Gründliche Analyse' },
  elite: { id: 'elite', label: 'Elite', description: 'Beste Qualität' },
  lehrer: { id: 'lehrer', label: 'Lehrer', description: 'Erklären & lernen' },
  kritik: { id: 'kritik', label: 'Kritik', description: 'Red Team' },
  brainstorm: { id: 'brainstorm', label: 'Brainstorm', description: 'Ideenmenge' },
  code: { id: 'code', label: 'Code', description: 'Lauffähiger Code' },
  stimme: { id: 'stimme', label: 'Stimme', description: 'Gesprächsstil' },
  text: { id: 'text', label: 'Text', description: 'Textmodus' },
};

export const SLASH_COMMANDS = {
  '/schnell': 'schnell',
  '/standard': 'standard',
  '/tief': 'tief',
  '/elite': 'elite',
  '/lehrer': 'lehrer',
  '/kritik': 'kritik',
  '/brain': 'brainstorm',
  '/code': 'code',
  '/stimme': 'stimme',
  '/text': 'standard',
  '/reset-modus': 'standard',
};

export const OPTION_MENU = [
  { key: 'A', label: 'Schneller & kürzer', mode: 'schnell' },
  { key: 'B', label: 'Tiefer & gründlicher', mode: 'tief' },
  { key: 'C', label: 'Elite-Qualität', mode: 'elite' },
  { key: 'D', label: 'Als Gespräch / Stimme', mode: 'stimme' },
  { key: 'E', label: 'Als Checkliste / Plan', action: 'plan' },
  { key: 'F', label: 'Als Kritik / Gegenposition', mode: 'kritik' },
  { key: 'G', label: 'Beispiel / Demo', action: 'example' },
  { key: 'H', label: 'Weiter so', action: 'continue' },
];
