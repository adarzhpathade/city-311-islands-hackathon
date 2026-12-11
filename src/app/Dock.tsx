export type View = "morning" | "compare" | "datacheck" | "requests";

const ITEMS: {view: View; label: string}[] = [
  {view: "morning", label: "Morning Review"},
  {view: "compare", label: "Compare"},
  {view: "datacheck", label: "Data Check"},
  {view: "requests", label: "All Requests"},
];

interface Props {
  view: View;
  onChange: (view: View) => void;
  dataCheckCount: number;
}

export function Dock({view, onChange, dataCheckCount}: Props) {
  return (
    <nav className="dock-pill" aria-label="Views">
      {ITEMS.map(item => (
        <button
          key={item.view}
          type="button"
          className="dock-item"
          aria-current={item.view === view ? "page" : undefined}
          onClick={() => onChange(item.view)}
        >
          {item.label}
          {item.view === "datacheck" && dataCheckCount > 0 && (
            <span className="dock-badge" aria-label={`${dataCheckCount} issues`}>{dataCheckCount}</span>
          )}
        </button>
      ))}
    </nav>
  );
}
