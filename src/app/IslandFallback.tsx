// OWNER: island worker 3 (A-6.8). Shown instead of the 3D islands when WebGL is unavailable.
import type {Cell, Summary} from "../contract";

export interface IslandFallbackProps {
  summary: Summary;
  borough: string | null;
  onSelectLot: (cell: Cell) => void;
}

export function IslandFallback(_props: IslandFallbackProps) {
  return (
    <section className="island-stage" aria-label="Borough islands">
      <p className="island-placeholder">3D islands are not available in this browser.</p>
    </section>
  );
}
