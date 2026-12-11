import {useEffect, useMemo, useRef, useState, type CSSProperties} from "react";
import {AGENCY_NAMES, type Request} from "../../contract";
import {BOROUGH_COLORS} from "../../design/palette";
import {WhatToExpect} from "../components/WhatToExpect";
import {computeExpectations, deriveSampleWindow, titleBorough} from "../expectations";
import {animateStampIn} from "../motion";
import {isComplaintSaved, saveComplaintLocally} from "../storage";
import type {SubmittedComplaintReceipt} from "./ReportScreen";

interface Props {
  refCode: string;
  receipt: SubmittedComplaintReceipt | null;
  requests: Request[];
  loadingData: boolean;
  onSavedChange: () => void;
}

export function ConfirmationScreen({
  refCode,
  receipt,
  requests,
  loadingData,
  onSavedChange,
}: Props) {
  const stampRef = useRef<HTMLHeadingElement | null>(null);
  const [copiedField, setCopiedField] = useState<"ref" | "pin" | null>(null);
  const [saved, setSaved] = useState(() => isComplaintSaved(refCode));

  useEffect(() => {
    setSaved(isComplaintSaved(refCode));
    return animateStampIn(stampRef.current);
  }, [refCode]);

  const windowStats = useMemo(() => deriveSampleWindow(requests), [requests]);

  const expectations = useMemo(() => {
    if (!receipt || requests.length === 0) return null;
    return computeExpectations(requests, {
      agency: receipt.agency,
      borough: receipt.borough,
      asOf: windowStats.asOf,
      dayCount: windowStats.dayCount,
    });
  }, [receipt, requests, windowStats]);

  async function copyValue(kind: "ref" | "pin", text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(kind);
      window.setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  }

  function handleSaveToDevice() {
    if (!receipt) return;
    saveComplaintLocally({
      ref: receipt.ref,
      pin: receipt.pin,
      complaintType: receipt.complaintType,
      agency: receipt.agency,
      borough: receipt.borough,
      createdAt: receipt.createdAt,
    });
    setSaved(true);
    onSavedChange();
  }

  const borough = receipt?.borough ?? "QUEENS";
  const accent = BOROUGH_COLORS[borough] ?? "#d9623b";
  const agencyName = receipt ? (AGENCY_NAMES[receipt.agency] ?? receipt.agency) : null;

  return (
    <>
      <section
        className="c-band is-boro-wash"
        style={{"--active-boro": accent} as CSSProperties}
      >
        <div className="c-grid c-stamp-band">
          <div className="c-stamp-left">
            <span className="c-eyebrow">
              <span className="c-dot" style={{background: accent}} aria-hidden="true" />
              Report received
            </span>

            <h1 ref={stampRef} className="c-display c-stamp-ref">
              {receipt?.ref ?? refCode}
            </h1>

            {receipt ? (
              <p className="c-home-lede">
                Routed to <strong>{agencyName}</strong> ({receipt.agency}) ·{" "}
                {titleBorough(receipt.borough)}. Save your reference and one-time PIN below to
                check progress anytime.
              </p>
            ) : (
              <p className="c-home-lede">
                Your tracking PIN is shown once right after submission. If you already copied your
                PIN or saved this report on this device, you can look it up on the Track page.
              </p>
            )}

            <div className="c-home-actions">
              <button
                type="button"
                className="c-pill c-pill-outline"
                onClick={() => void copyValue("ref", receipt?.ref ?? refCode)}
              >
                {copiedField === "ref" ? "Copied reference ✓" : "Copy reference"}
              </button>

              {receipt && (
                <button
                  type="button"
                  className={saved ? "c-pill c-pill-quiet" : "c-pill c-pill-primary"}
                  onClick={handleSaveToDevice}
                  disabled={saved}
                >
                  {saved ? "Saved in My complaints ✓" : "Add to My complaints"}
                </button>
              )}

              <a href={`#/track?q=${encodeURIComponent(receipt?.ref ?? refCode)}`} className="c-pill c-pill-quiet">
                Track status →
              </a>
            </div>
          </div>

          <div className="c-stamp-right">
            <span className="c-eyebrow">One-time tracking PIN</span>
            {receipt ? (
              <>
                <div className="c-pin-value" aria-label={`Tracking PIN ${receipt.pin}`}>
                  {receipt.pin}
                </div>
                <p className="c-step-hint" style={{margin: 0}}>
                  Shown once and stored only as a cryptographic hash on the server. Keep this PIN
                  safe—nobody can recover it later.
                </p>
                <div>
                  <button
                    type="button"
                    className="c-pill c-pill-primary"
                    onClick={() => void copyValue("pin", receipt.pin)}
                  >
                    {copiedField === "pin" ? "Copied PIN ✓" : "Copy PIN"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="c-pin-value">••••••</div>
                <p className="c-step-hint" style={{margin: 0}}>
                  This page was opened without an active submission session, so the one-time PIN is
                  no longer displayed.
                </p>
                <div>
                  <a href="#/mine" className="c-pill c-pill-outline">
                    Check My complaints →
                  </a>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      <WhatToExpect expectations={expectations} loading={loadingData} />
    </>
  );
}
