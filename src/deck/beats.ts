// Shared beat handling for a pitch slide. A slide is one paused GSAP timeline with labels L0..Ln.
// next/back move inside the slide and return false at the edge, so the controller can change slide.

import gsap from "gsap";

export interface SlideHandle {
  el: HTMLElement;
  /** Move one beat forward. False when already on the last beat. */
  next(): boolean;
  /** Move one beat back. False when already on the first beat. */
  back(): boolean;
  /** Arrive from another slide: at the last beat (going back) or at the first beat (going forward). */
  enter(atEnd: boolean): void;
  /** Play from the first beat again (dock chip for the current slide). */
  restart(): void;
  /** Called when the controller moves away from this slide. */
  leave(): void;
}

export interface BeatHooks {
  onSeek?: (beat: number) => void;
  onRestart?: () => void;
  onLeave?: () => void;
}

export function beatSlide(el: HTMLElement, tl: gsap.core.Timeline, last: number, hooks: BeatHooks = {}): SlideHandle {
  let beat = 0;

  const seek = (to: number) => {
    beat = to;
    tl.pause();
    tl.seek(`L${to}`);
    hooks.onSeek?.(to);
  };

  const restart = () => {
    beat = 0;
    hooks.onRestart?.();
    tl.pause(0);
    tl.tweenTo("L0");
  };

  return {
    el,
    next() {
      if (beat >= last) return false;
      beat += 1;
      tl.tweenTo(`L${beat}`);
      return true;
    },
    back() {
      if (beat <= 0) return false;
      seek(beat - 1);
      return true;
    },
    enter(atEnd) {
      if (atEnd) seek(last);
      else restart();
    },
    restart,
    leave() {
      hooks.onLeave?.();
    },
  };
}
