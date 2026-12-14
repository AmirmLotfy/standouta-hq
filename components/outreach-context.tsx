"use client";
import { createContext, useCallback, useContext, useMemo, useState } from "react";

export type Lang = "ar" | "en";
export type Tone = "warm" | "direct" | "bold";
export type ResearchState = { checks: Record<string, boolean>; notes: string; offers: string[] };

type Ctx = {
  research: ResearchState;
  setResearch: (fn: (r: ResearchState) => ResearchState) => void;
  dirty: boolean;
  markSaved: () => void;
  language: Lang;
  setLanguage: (l: Lang) => void;
};
const OutreachCtx = createContext<Ctx | null>(null);

/**
 * Holds the research form and the email language for one prospect page, so the Write step uses what is on screen
 * (saved or not) and the language picked there.
 */
export function OutreachProvider({ initial, language: initialLanguage, children }: { initial: ResearchState; language: Lang; children: React.ReactNode }) {
  const [research, set] = useState<ResearchState>(initial);
  const [dirty, setDirty] = useState(false);
  const [language, setLanguage] = useState<Lang>(initialLanguage);
  const setResearch = useCallback((fn: (r: ResearchState) => ResearchState) => { set(fn); setDirty(true); }, []);
  const markSaved = useCallback(() => setDirty(false), []);
  const value = useMemo(() => ({ research, setResearch, dirty, markSaved, language, setLanguage }), [research, setResearch, dirty, markSaved, language]);
  return <OutreachCtx.Provider value={value}>{children}</OutreachCtx.Provider>;
}

export function useOutreach() {
  const c = useContext(OutreachCtx);
  if (!c) throw new Error("useOutreach needs OutreachProvider");
  return c;
}

export const LANGS: { key: Lang; label: string }[] = [{ key: "ar", label: "العربية" }, { key: "en", label: "English" }];
export const TONES: { key: Tone; label: string; hint: string }[] = [
  { key: "warm", label: "Warm", hint: "Friendly and human" },
  { key: "direct", label: "Direct", hint: "Brief and businesslike" },
  { key: "bold", label: "Bold", hint: "Confident, with one striking idea" },
];

/** A row of pill buttons for picking one option. */
export function Pills<T extends string>({ value, options, onChange, label, disabled }: { value: T; options: { key: T; label: string; hint?: string }[]; onChange: (v: T) => void; label: string; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full border border-line p-1">
      {options.map((o) => (
        <button key={o.key} type="button" role="radio" aria-checked={value === o.key} title={o.hint} disabled={disabled} onClick={() => onChange(o.key)}
          className={`rounded-full px-3 py-1 text-sm transition ${value === o.key ? "bg-mineral text-[#20211f]" : "text-zinc-400 hover:text-mineral"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
