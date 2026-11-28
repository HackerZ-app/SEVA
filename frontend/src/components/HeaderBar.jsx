import React from "react";
import { ShieldCheck, Trash2, Volume2, VolumeX } from "lucide-react";

export default function HeaderBar({
  capabilities,
  sessionId,
  isMuted,
  onToggleMute,
  onWipeSession,
  isWiping,
}) {
  const isEnhanced = capabilities?.mode === "enhanced";
  const badgeText = isEnhanced
    ? "Wispr Flow + Gemini Active"
    : "Keyless Demo Mode";

  return (
    <header className="sticky top-0 z-30 bg-slate-900 text-white shadow-md">
      <div className="mx-auto flex max-w-[460px] items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 font-bold text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-wide">SEVA</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  isEnhanced
                    ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40"
                    : "bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40"
                }`}
              >
                {badgeText}
              </span>
            </div>
            <p className="text-[11px] text-slate-300">
              Zero-Middleman Welfare Co-Pilot
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? "Unmute voice readback" : "Mute voice readback"}
            title={isMuted ? "Unmute audio" : "Mute audio"}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-slate-200 transition hover:bg-slate-700 active:scale-95"
          >
            {isMuted ? (
              <VolumeX className="h-4 w-4 text-amber-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-emerald-400" />
            )}
          </button>

          {sessionId && (
            <button
              type="button"
              onClick={onWipeSession}
              disabled={isWiping}
              className="flex h-10 items-center gap-1.5 rounded-xl bg-rose-600/90 px-3 text-xs font-semibold text-white transition hover:bg-rose-600 active:scale-95 disabled:opacity-50"
              title="Immediately erase all session data from RAM"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Wipe Data</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
