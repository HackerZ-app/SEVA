import React from "react";
import { Check } from "lucide-react";

const STAGES = [
  { id: "intake", label: "Intake" },
  { id: "doc_audit", label: "Doc Audit" },
  { id: "form_mirror", label: "Form Mirror" },
  { id: "ready_for_packet", label: "Action Packet" },
];

export default function StageStepper({ currentStage }) {
  const activeIdx = Math.max(
    0,
    STAGES.findIndex((s) => s.id === currentStage)
  );

  return (
    <nav
      aria-label="Progress"
      className="border-b border-slate-200 bg-white px-3 py-2.5"
    >
      <ol className="flex items-center justify-between gap-1">
        {STAGES.map((stage, idx) => {
          const isDone = idx < activeIdx;
          const isCurrent = idx === activeIdx;
          return (
            <li key={stage.id} className="flex flex-1 flex-col items-center">
              <div className="flex w-full items-center">
                <div
                  className={`h-0.5 flex-1 ${
                    idx === 0
                      ? "bg-transparent"
                      : idx <= activeIdx
                      ? "bg-emerald-600"
                      : "bg-slate-200"
                  }`}
                />
                <div
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition ${
                    isDone
                      ? "bg-emerald-600 text-white"
                      : isCurrent
                      ? "bg-slate-900 text-white ring-4 ring-emerald-100"
                      : "bg-slate-200 text-slate-500"
                  }`}
                >
                  {isDone ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                </div>
                <div
                  className={`h-0.5 flex-1 ${
                    idx === STAGES.length - 1
                      ? "bg-transparent"
                      : idx < activeIdx
                      ? "bg-emerald-600"
                      : "bg-slate-200"
                  }`}
                />
              </div>
              <span
                className={`mt-1 text-center text-[10px] font-semibold ${
                  isCurrent
                    ? "text-slate-900"
                    : isDone
                    ? "text-emerald-700"
                    : "text-slate-400"
                }`}
              >
                {stage.label}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
