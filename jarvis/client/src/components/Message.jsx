import { renderMarkdown } from '../lib/markdown';

export function Message({ msg, onOption }) {
  const isUser = msg.role === 'user';

  return (
    <div className={`msg ${msg.role}`}>
      <div className="msg-meta">
        <span>{isUser ? 'DU' : 'JARVIS'}</span>
        {msg.modeLabel && !isUser ? <span>· {msg.modeLabel}</span> : null}
        {msg.engine && !isUser ? <span>· {msg.engine === 'llm' ? 'LLM' : 'DEMO'}</span> : null}
      </div>
      {isUser ? (
        <div className="bubble">{msg.content}</div>
      ) : (
        <div
          className="bubble"
          dangerouslySetInnerHTML={{ __html: renderMarkdown(msg.content) }}
        />
      )}
      {!isUser && msg.options?.length > 0 ? (
        <div className="options">
          {msg.options.map((opt) => (
            <button
              key={opt.key}
              type="button"
              className="option-btn"
              onClick={() => onOption(opt.key)}
            >
              <span>[{opt.key}]</span>
              {opt.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function Typing() {
  return (
    <div className="msg assistant">
      <div className="msg-meta">
        <span>JARVIS</span>
      </div>
      <div className="bubble">
        <span className="typing" aria-label="denkt">
          <i />
          <i />
          <i />
        </span>
      </div>
    </div>
  );
}
