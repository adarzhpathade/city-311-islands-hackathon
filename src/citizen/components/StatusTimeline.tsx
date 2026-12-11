import {useEffect, useRef} from "react";
import type {ComplaintEventItem, ComplaintStatus} from "../api";
import {animateTimelineSteps} from "../motion";

interface Props {
  status: ComplaintStatus;
  createdLabel: string;
  closedLabel?: string | null;
  events?: ComplaintEventItem[];
  statusBadgeLabel?: string;
}

const STEPS: Array<{key: ComplaintStatus; title: string; fallbackNote: string}> = [
  {
    key: "received",
    title: "Received",
    fallbackNote: "Logged with City 311.",
  },
  {
    key: "with_department",
    title: "With department",
    fallbackNote: "Assigned to the responsible city department.",
  },
  {
    key: "closed",
    title: "Closed",
    fallbackNote: "Department recorded a closed date.",
  },
];

function formatEventDate(value: string | null | undefined): string {
  if (!value) return "Pending";
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) return value;
  return new Date(ms).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function StatusTimeline({
  status,
  createdLabel,
  closedLabel,
  events,
  statusBadgeLabel,
}: Props) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return animateTimelineSteps(ref.current);
  }, [status, createdLabel, events?.length]);

  const currentIdx = status === "closed" ? 2 : status === "with_department" ? 1 : 0;

  return (
    <div ref={ref}>
      {statusBadgeLabel && (
        <div style={{marginBottom: 14}}>
          <span
            className={`c-status-pill ${
              status === "closed"
                ? "is-closed"
                : status === "with_department"
                  ? "is-progress"
                  : "is-open"
            }`}
          >
            {statusBadgeLabel}
          </span>
        </div>
      )}

      <div className="c-timeline" role="list" aria-label="Complaint status timeline">
        {STEPS.map((step, index) => {
          const isDone = index < currentIdx || (index === 2 && status === "closed");
          const isCurrent = index === currentIdx && !(index === 2 && status === "closed");
          const matchingEvent = events
            ? [...events].reverse().find(e => e.status === step.key)
            : undefined;

          let dateText = "Waiting";
          if (matchingEvent) {
            dateText = formatEventDate(matchingEvent.at);
          } else if (index === 0) {
            dateText = formatEventDate(createdLabel);
          } else if (index === 1 && currentIdx >= 1) {
            dateText = status === "closed" ? "Reviewed" : "Active";
          } else if (index === 2 && status === "closed") {
            dateText = formatEventDate(closedLabel);
          }

          return (
            <div
              key={step.key}
              role="listitem"
              data-tl-step
              className={`c-tl-step${isDone ? " is-done" : ""}${isCurrent ? " is-current" : ""}`}
            >
              <div className="c-tl-marker">
                <span className="c-tl-ring" aria-hidden="true">
                  {isDone ? "✓" : index + 1}
                </span>
                <span>{isDone ? "Done" : isCurrent ? "Current step" : "Next"}</span>
              </div>
              <h3 className="c-display c-tl-title">{step.title}</h3>
              <div className="c-num" style={{fontSize: 14, fontWeight: 600}}>
                {dateText}
              </div>
              <p className="c-step-hint" style={{margin: 0, fontSize: 14}}>
                {matchingEvent?.note ?? (index <= currentIdx ? step.fallbackNote : "Not reached yet.")}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
