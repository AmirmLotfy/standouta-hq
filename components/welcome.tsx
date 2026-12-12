"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowLeft, Loader2, Target, MessagesSquare, ListChecks, Trophy, Eye, Mail } from "lucide-react";
import { Wordmark } from "@/components/brand";
import { ProfileForm } from "@/components/profile-form";
import { InstallCard, NotificationSettings } from "@/components/pwa";
import { finishOnboarding } from "@/app/team-actions";

type Me = { user_id: string; full_name: string; role: string; color: string; title: string | null; phone: string | null; bio: string | null; avatar_v: string | null; target: number };
type Prefs = Parameters<typeof NotificationSettings>[0]["prefs"];

const ROLE: Record<string, { line: string; points: { icon: React.ComponentType<{ size?: number; className?: string }>; text: string }[] }> = {
  owner: { line: "You run Standouta HQ. You set prices, approve documents and see everything.", points: [] },
  manager: {
    line: "You run the team's day: you hand out prospects, give tasks, check work and brief Amir on the big ones.",
    points: [
      { icon: Target, text: "Prospects: you assign them to yourself, Shahd and Osama. Smart assign spreads them fairly and keeps each city or industry with one person." },
      { icon: ListChecks, text: "Tasks: only you and Amir create them. Give each one steps, a due time and a priority; Claude can plan it from a rough line." },
      { icon: Mail, text: "Briefs: when a prospect deserves special effort, send Amir a brief with what to prepare before anyone contacts them." },
      { icon: MessagesSquare, text: "Chat and tickets: talk to the team, and open a ticket when something needs an owner and a deadline." },
    ],
  },
  member: {
    line: "You work the prospects Nouran gives you, write to them with Claude's help, and move them toward a meeting.",
    points: [
      { icon: Target, text: "Prospects: you see the ones given to you, so nobody's work overlaps. Research each one, then write and send from its page." },
      { icon: ListChecks, text: "Tasks: Amir and Nouran give you tasks with steps. Tick steps as you go and send a task for review when it's done." },
      { icon: MessagesSquare, text: "Chat and tickets: ask anything in chat, mention someone with @, and open a ticket when you need something by a time." },
      { icon: Trophy, text: "Points: research, emails, replies, meetings and wins all earn points on the leaderboard." },
    ],
  },
};

export function Welcome({ me, manager, points, vapidKey, prefs, devices }: { me: Me; manager: string | null; points: Record<string, number>; vapidKey: string | null; prefs: Prefs; devices: number }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [busy, start] = useTransition();
  const first = me.full_name.split(" ")[0];
  const role = ROLE[me.role] ?? ROLE.member;
  const steps = ["Hello", "Your profile", "Install and notifications", "What HQ records", "Ready"];
  const next = () => setStep((s) => Math.min(steps.length - 1, s + 1));
  const done = () => start(async () => { await finishOnboarding(); router.replace("/"); router.refresh(); });

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-5 pb-10 pt-8">
      <div className="mb-8 flex items-center justify-between"><Wordmark /><span className="text-xs text-zinc-500">{step + 1} of {steps.length}</span></div>
      <div className="mb-8 flex gap-1.5">{steps.map((s, i) => <span key={s} className={`h-1 flex-1 rounded-full ${i <= step ? "bg-citron" : "bg-raised"}`} />)}</div>

      <div className="flex-1">
        {step === 0 && (
          <div>
            <h1 className="text-3xl font-semibold leading-tight">Welcome to Standouta HQ, {first}.</h1>
            <p className="mt-3 text-zinc-300">{role.line}</p>
            {role.points.length > 0 && <ul className="mt-6 space-y-4">{role.points.map((p, i) => <li key={i} className="flex gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-raised text-citron"><p.icon size={17} /></span><span className="text-sm leading-6 text-zinc-300">{p.text}</span></li>)}</ul>}
            <p className="mt-6 text-sm text-zinc-500">This takes about two minutes.</p>
          </div>
        )}
        {step === 1 && (
          <div>
            <h1 className="mb-1 text-2xl font-semibold">Put a face to the name</h1>
            <p className="mb-6 text-sm text-zinc-400">Your photo shows in chat, on tasks and on the leaderboard. You can change it any time in App & notifications.</p>
            <ProfileForm me={me} submitLabel="Save and continue" onSaved={next} />
          </div>
        )}
        {step === 2 && (
          <div>
            <h1 className="mb-1 text-2xl font-semibold">Keep HQ one tap away</h1>
            <p className="mb-6 text-sm text-zinc-400">Install the app on your phone and computer, then turn on notifications so replies, tasks and messages reach you.</p>
            <div className="card mb-4 p-4"><InstallCard /></div>
            <div className="card p-4"><NotificationSettings vapidKey={vapidKey} prefs={prefs} devices={devices} /></div>
          </div>
        )}
        {step === 3 && (
          <div>
            <h1 className="mb-1 flex items-center gap-2 text-2xl font-semibold"><Eye size={22} className="text-citron" /> What HQ records, plainly</h1>
            <p className="mb-5 text-sm text-zinc-400">So nothing is hidden: this is everything HQ keeps about your work, and where you can see it.</p>
            <ul className="space-y-3 text-sm leading-6 text-zinc-300">
              <li className="flex gap-2"><span className="dot mt-2 text-citron" /><span><b className="font-medium text-mineral">Time active in HQ.</b> Minutes count only while an HQ tab is open, on screen, and you've used it in the last 3 minutes. Close it or step away and the count stops.</span></li>
              <li className="flex gap-2"><span className="dot mt-2 text-citron" /><span><b className="font-medium text-mineral">Your work in HQ.</b> Prospects researched, emails sent and replies, stage changes, tasks and tickets done, and messages sent.</span></li>
              <li className="flex gap-2"><span className="dot mt-2 text-citron" /><span><b className="font-medium text-mineral">Nothing outside HQ.</b> No other apps, websites, files, location, camera or screen. HQ can't see them and doesn't try.</span></li>
              <li className="flex gap-2"><span className="dot mt-2 text-citron" /><span><b className="font-medium text-mineral">You see it all.</b> My activity shows you exactly what {manager && me.role === "member" ? `${manager.split(" ")[0]} and Amir see` : "Amir sees"} about you, plus suggestions from Claude to help you hit your target.</span></li>
            </ul>
          </div>
        )}
        {step === 4 && (
          <div>
            <h1 className="text-3xl font-semibold leading-tight">You're set, {first}.</h1>
            {me.role !== "owner" && <div className="card mt-6 flex items-center gap-4 p-4"><span className="grid h-12 w-12 place-items-center rounded-full bg-citron text-[#20211f]"><Target size={22} /></span><div><div className="text-2xl font-semibold">{me.target}</div><div className="text-sm text-zinc-400">prospects to contact this month</div></div></div>}
            {Object.keys(points).length > 0 && me.role !== "owner" && (
              <div className="mt-4 text-sm text-zinc-400">Points: {[["researched", "research"], ["email_sent", "first email"], ["reply", "reply"], ["meeting", "meeting"], ["won", "win"]].filter(([k]) => points[k]).map(([k, l]) => `${l} +${points[k]}`).join(" · ")}</div>
            )}
            <p className="mt-6 text-zinc-300">{me.role === "member" ? `Your prospects and tasks are waiting on Home. Say hi to the team in chat when you're in.` : "Home shows what needs you today."}</p>
          </div>
        )}
      </div>

      <div className="mt-10 flex items-center justify-between">
        {step > 0 ? <button onClick={() => setStep(step - 1)} className="btn-ghost"><ArrowLeft size={15} /> Back</button> : <span />}
        {step === steps.length - 1 ? <button onClick={done} disabled={busy} className="btn-primary">{busy ? <Loader2 size={15} className="animate-spin" /> : null} Open HQ <ArrowRight size={15} /></button>
          : step === 1 ? <button onClick={next} className="text-sm text-zinc-500 hover:text-zinc-200">Skip for now</button>
          : <button onClick={next} className="btn-primary">Continue <ArrowRight size={15} /></button>}
      </div>
    </div>
  );
}
