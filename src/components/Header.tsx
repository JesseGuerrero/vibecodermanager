export function Header() {
  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  return (
    <header className="header">
      <div className="header-title">
        <div className="header-logo">V</div>
        Vibe Coder Manager
      </div>
      <div className="header-date">{today}</div>
    </header>
  );
}
