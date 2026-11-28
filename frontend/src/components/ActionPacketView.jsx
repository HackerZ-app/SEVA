import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  BadgeIndianRupee,
  CheckCircle2,
  ExternalLink,
  FileDown,
  QrCode,
  ShieldCheck,
} from "lucide-react";
import { downloadPacketPdf, fetchPacket } from "../api/client";

export default function ActionPacketView({ sessionId, language, onStartOver }) {
  const [packet, setPacket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pdfNotice, setPdfNotice] = useState("");
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchPacket(sessionId)
      .then((data) => {
        if (active) {
          setPacket(data);
          setError("");
        }
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to load Action Packet");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sessionId]);

  const handleDownloadPdf = async () => {
    setPdfNotice("");
    setDownloadingPdf(true);
    try {
      await downloadPacketPdf(sessionId);
    } catch (err) {
      if (err.isPdfUnavailable) {
        setPdfNotice(err.message);
      } else {
        setPdfNotice(err.message || "Unable to download PDF right now.");
      }
    } finally {
      setDownloadingPdf(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-sm font-medium text-slate-600">
        Preparing your Offline Action Packet...
      </div>
    );
  }

  if (error || !packet) {
    return (
      <div className="p-4">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error || "Packet not available."}
        </div>
      </div>
    );
  }

  const badge = packet.fee_transparency_badge;
  const badgeLocal = language === "te" ? badge.label_te : badge.label_hi;

  return (
    <div className="space-y-4 px-4 py-4 pb-8">
      {/* Official Fee Transparency Badge */}
      <div className="rounded-2xl border-2 border-emerald-600 bg-emerald-50 p-4 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <BadgeIndianRupee className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-emerald-950">
              {badge.label_en}
            </div>
            <div className="mt-0.5 text-xs font-semibold text-emerald-800">
              {badgeLocal}
            </div>
          </div>
        </div>
      </div>

      {/* Download Offline PDF Button + Non-Breaking 503 Tooltip */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={downloadingPdf}
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-bold text-white shadow-md transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-60"
        >
          <FileDown className="h-5 w-5 text-emerald-400" />
          <span>
            {downloadingPdf ? "Generating PDF..." : "Download Offline PDF"}
          </span>
        </button>

        {pdfNotice && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>{pdfNotice}</span>
          </div>
        )}
      </div>

      {/* Privacy-Safe QR Code */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm">
        <div className="mb-2 flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
          <QrCode className="h-4 w-4 text-emerald-600" />
          <span>Privacy-Safe Verification QR</span>
        </div>
        <img
          src={`data:image/png;base64,${packet.qr_code_base64}`}
          alt="Privacy-Safe Verification QR"
          className="mx-auto h-40 w-40 rounded-xl border border-slate-200 p-1"
        />
        <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
          <ShieldCheck className="h-4 w-4" />
          <span>No government ID numbers stored in QR</span>
        </p>
      </div>

      {/* Rejection-Proof Document Checklist */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2.5 text-sm font-bold text-slate-900">
          Rejection-Proof Document Checklist
        </h2>
        <ul className="space-y-2">
          {packet.document_checklist.map((doc) => {
            const isReady = doc.status === "ready";
            return (
              <li
                key={doc.id}
                className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs ${
                  isReady
                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                    : "border-amber-300 bg-amber-50 text-amber-950"
                }`}
              >
                {isReady ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                )}
                <div>
                  <div className="font-bold">
                    {language === "te" ? doc.label_te : doc.label_hi}
                  </div>
                  <div className="text-[11px] opacity-80">{doc.label_en}</div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Direct Official Portal Deep-Links */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2.5 text-sm font-bold text-slate-900">
          Official Self-Service Portals
        </h2>
        <div className="space-y-2.5">
          {packet.matched_schemes.map((s) => (
            <div
              key={s.id}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3"
            >
              <div className="text-sm font-bold text-slate-900">
                {language === "te" ? s.name_te : s.name_hi}
              </div>
              <div className="text-xs text-slate-600">{s.name_en}</div>
              <p className="mt-1 text-[11px] text-slate-600">
                {s.csc_capped_fee_note}
              </p>
              <a
                href={s.official_portal_url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
              >
                <span>Open Official Portal</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={onStartOver}
        className="flex min-h-[48px] w-full items-center justify-center rounded-2xl border border-slate-300 bg-white text-sm font-bold text-slate-700 transition hover:bg-slate-50"
      >
        Start New Citizen Session
      </button>
    </div>
  );
}
