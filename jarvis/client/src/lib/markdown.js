/** Lightweight markdown → React-ish HTML for Jarvis replies */
export function renderMarkdown(text) {
  if (!text) return '';

  const escaped = String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  // fenced code
  let html = escaped.replace(/```(\w+)?\n([\s\S]*?)```/g, (_m, _lang, code) => {
    return `<pre><code>${code.replace(/\n$/, '')}</code></pre>`;
  });

  // tables (simple)
  html = html.replace(/(^|\n)(\|.+\|)\n(\|[-:\s|]+\|)\n((?:\|.+\|\n?)*)/g, (match) => {
    const lines = match.trim().split('\n').filter(Boolean);
    if (lines.length < 2) return match;
    const header = lines[0]
      .split('|')
      .filter(Boolean)
      .map((c) => `<th>${inline(c.trim())}</th>`)
      .join('');
    const body = lines
      .slice(2)
      .map((row) => {
        const cells = row
          .split('|')
          .filter(Boolean)
          .map((c) => `<td>${inline(c.trim())}</td>`)
          .join('');
        return `<tr>${cells}</tr>`;
      })
      .join('');
    return `\n<table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table>\n`;
  });

  const lines = html.split('\n');
  const out = [];
  let inList = false;

  for (const line of lines) {
    const h = line.match(/^(#{1,4})\s+(.+)$/);
    const li = line.match(/^[-*]\s+(.+)$/);
    const ol = line.match(/^\d+\.\s+(.+)$/);

    if (h) {
      if (inList) {
        out.push('</ul>');
        inList = false;
      }
      const level = Math.min(h[1].length + 1, 4);
      out.push(`<h${level}>${inline(h[2])}</h${level}>`);
      continue;
    }

    if (li || ol) {
      if (!inList) {
        out.push(ol ? '<ol>' : '<ul>');
        inList = ol ? 'ol' : 'ul';
      }
      out.push(`<li>${inline((li || ol)[1])}</li>`);
      continue;
    }

    if (inList) {
      out.push(inList === 'ol' ? '</ol>' : '</ul>');
      inList = false;
    }

    if (line.trim() === '') {
      out.push('');
      continue;
    }

    if (line.startsWith('<pre>') || line.startsWith('<table>')) {
      out.push(line);
    } else {
      out.push(`<p>${inline(line)}</p>`);
    }
  }

  if (inList) out.push(inList === 'ol' ? '</ol>' : '</ul>');
  return out.join('\n');
}

function inline(text) {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([A-H])\]/g, '<strong>[$1]</strong>');
}
