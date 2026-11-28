import React from "react";
import { Globe2, ShieldAlert } from "lucide-react";

export default function LanguageLock({ onSelectLanguage, isLoading }) {
  return (
    <section className="flex flex-1 flex-col justify-between px-4 py-6">
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2 text-emerald-700">
            <Globe2 className="h-5 w-5" />
            <span className="text-xs font-bold uppercase tracking-wider">
              Step 0 • Language Lock
            </span>
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            Choose Your Language
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            మీ భాషను ఎంచుకోండి • अपनी भाषा चुनें
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 pt-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => onSelectLanguage("te")}
            className="flex min-h-[88px] w-full items-center justify-between rounded-2xl border-2 border-emerald-600 bg-emerald-600 px-6 py-4 text-left text-white shadow-md transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60"
          >
            <div>
              <div className="text-2xl font-bold">తెలుగు</div>
              <div className="mt-0.5 text-sm font-medium text-emerald-100">
                Telugu • ఆంధ్రప్రదేశ్ &amp; కేంద్ర పథకాలు
              </div>
            </div>
            <span className="rounded-xl bg-white/20 px-3 py-1.5 text-xs font-bold">
              Tap
            </span>
          </button>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => onSelectLanguage("hi")}
            className="flex min-h-[88px] w-full items-center justify-between rounded-2xl border-2 border-slate-900 bg-slate-900 px-6 py-4 text-left text-white shadow-md transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-60"
          >
            <div>
              <div className="text-2xl font-bold">हिन्दी</div>
              <div className="mt-0.5 text-sm font-medium text-slate-300">
                Hindi • केंद्रीय एवं राज्य योजनाएं
              </div>
            </div>
            <span className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold">
              Tap
            </span>
          </button>
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">100% Ephemeral &amp; Privacy-Safe</p>
            <p className="mt-0.5 text-amber-800">
              No login required. Your details stay in temporary RAM for 15 minutes
              and are never saved to any database.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
