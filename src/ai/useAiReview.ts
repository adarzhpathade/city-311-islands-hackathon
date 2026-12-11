// One AI review per file and Data Check setting. Morning Review and Data Check share the cached answer.
import {useEffect, useState} from "react";
import type {FactsPack} from "./facts";
import {askAi} from "./client";
import type {ReviewReply} from "./review";

export type ReviewState =
  | {status: "loading"}
  | {status: "ready"; reply: ReviewReply}
  | {status: "unavailable"};

export function useAiReview(key: string, facts: FactsPack): ReviewState {
  const [state, setState] = useState<ReviewState>({status: "loading"});

  useEffect(() => {
    let alive = true;
    setState({status: "loading"});
    askAi<ReviewReply>("review", {facts}, {cacheKey: key}).then(outcome => {
      if (!alive) return;
      setState(outcome.ok ? {status: "ready", reply: outcome.result} : {status: "unavailable"});
    });
    return () => {
      alive = false;
    };
    // facts is fully determined by key (source name, rows, as-of and Data Check switches).
  }, [key]);

  return state;
}
