// OWNER: island worker 1 (A-6.2, A-6.3, A-6.5, A-6.7). Placeholder until the scene is mounted here.
import {forwardRef} from "react";
import type {IslandHandle, IslandStageProps} from "./islandTypes";

export const IslandStage = forwardRef<IslandHandle, IslandStageProps>(function IslandStage(_props, _ref) {
  return (
    <section className="island-stage" aria-label="Borough islands">
      <p className="island-placeholder">The five borough islands go here next.</p>
    </section>
  );
});
