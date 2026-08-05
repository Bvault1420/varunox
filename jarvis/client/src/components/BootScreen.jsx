export function BootScreen({ done }) {
  return (
    <div className={`boot ${done ? 'done' : ''}`} aria-hidden={done}>
      <div>
        <div className="boot-core">
          <div className="boot-ring" />
        </div>
        <div className="boot-text">JARVIS</div>
        <div className="boot-sub">Systeme werden initialisiert…</div>
      </div>
    </div>
  );
}
