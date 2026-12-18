import { Check, LockKeyhole, PenLine } from "lucide-react";
import type { Verdict } from "@/lib/types";

// Each ring is centered on the gateway. Three physical seams echo the brand mark.
export function Boundary({ verdict, active }: { verdict?: Verdict; active: boolean }) {
  const Icon = verdict === "BLOCKED" ? LockKeyhole : verdict === "REWRITTEN" ? PenLine : Check;
  return (
    <div className={`boundary ${active ? "scanning" : (verdict ?? "")}`} aria-hidden="true">
      <svg viewBox="0 0 320 320" fill="none">
        <defs>
          <radialGradient id="corona">
            <stop stopColor="currentColor" stopOpacity=".42" />
            <stop offset=".7" stopColor="currentColor" stopOpacity=".09" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="plate" x1="0" y1="0" x2=".7" y2="1">
            <stop stopColor="#e5fbff" />
            <stop offset=".28" stopColor="currentColor" />
            <stop offset=".95" stopColor="var(--depth)" />
          </linearGradient>
          <linearGradient id="interior" x1="1" x2="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".4" />
            <stop offset="1" stopColor="var(--depth)" stopOpacity=".65" />
          </linearGradient>
        </defs>
        <circle cx="160" cy="160" r="160" fill="url(#corona)" />
        <g stroke="currentColor">
          <circle cx="160" cy="160" r="149" opacity=".17" strokeDasharray="2 6" />
          <circle cx="160" cy="160" r="132" opacity=".16" />
          <circle cx="160" cy="160" r="116" strokeWidth="5" strokeDasharray="1 6.59" opacity=".48" />
          <circle cx="160" cy="160" r="104" opacity=".43" />
          <circle cx="160" cy="160" r="99" opacity=".14" />
          <g className="scan-arcs" strokeWidth="2.6" strokeLinecap="round">
            <path d="M84 89A104 104 0 0 1 147 57 M174 263A104 104 0 0 0 236 231 M259 128A104 104 0 0 1 259 192 M61 128A104 104 0 0 0 61 192" />
          </g>
          <g fill="#081626" strokeWidth="1.6">
            <circle cx="160" cy="28" r="3" />
            <circle cx="160" cy="292" r="3" />
            <circle cx="28" cy="160" r="3" />
            <circle cx="292" cy="160" r="3" />
          </g>
        </g>
        <path
          d="M160 78 227 104V153Q227 207 160 244Q93 207 93 153V104Z"
          fill="#07162f"
          stroke="currentColor"
          strokeWidth="1.5"
          opacity=".9"
        />
        <g stroke="#b2eeff" strokeOpacity=".55" strokeLinejoin="round">
          <path fill="url(#plate)" d="M160 84 221 107 205 121 160 104 115 121 99 107Z" />
          <path fill="url(#plate)" d="M99 113 114 126V154Q114 189 158 217V236Q99 201 99 153Z" />
          <path fill="url(#plate)" d="M221 113 206 126V154Q206 189 162 217V236Q221 201 221 153Z" />
          <path fill="url(#interior)" d="M160 109 201 125V154Q201 185 160 212Q119 185 119 154V125Z" />
        </g>
        <path
          d="M160 109 201 125 119 162 119 125ZM160 212 160 144 201 125V154Q201 185 160 212Z"
          fill="currentColor"
          opacity=".13"
        />
        <path d="M99 107 160 84V104L115 121Z M99 113 114 126V154L99 168Z" fill="#fff" opacity=".25" />
        <path d="M221 113 206 126V163L216 182Z M160 84 205 121 160 104Z" fill="var(--depth)" opacity=".48" />
        <g stroke="currentColor" opacity=".6" strokeWidth="1.4">
          <path d="M160 40v12m0 216v12M40 160h12m216 0h12" />
        </g>
      </svg>
      {verdict && !active ? (
        <Icon className="shield-glyph" strokeWidth={2.5} />
      ) : (
        <svg className="shield-glyph" viewBox="0 0 40 44" fill="none" stroke="white" strokeWidth="2.6">
          <path d="m8 12 24 10-24 10M8 12v20" />
          <g fill="white">
            <circle cx="8" cy="12" r="4" />
            <circle cx="8" cy="32" r="4" />
            <circle cx="32" cy="22" r="4" />
          </g>
        </svg>
      )}
    </div>
  );
}
