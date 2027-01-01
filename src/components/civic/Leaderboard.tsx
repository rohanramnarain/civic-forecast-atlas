import { useEffect, useState } from "react";
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User, type Auth } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore/lite";
import { Trophy } from "lucide-react";
import { accounts } from "@/lib/civic/contributions";
import { forecastYear, releaseKey } from "@/lib/civic/release";
import { Popover, PopoverCloseButton, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

function Board() {
  const [auth, setAuth] = useState<Auth>();
  const [user, setUser] = useState<User | null>(null);
  const [score, setScore] = useState<{ uid: string; points: number }>();
  const [rows, setRows] = useState<{ rank: number; name: string }[]>();
  const [issue, setIssue] = useState("");
  const [boardFailed, setBoardFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    accounts().then(({ auth, db }) => {
      if (!active) return;
      unsubscribe = onAuthStateChanged(auth, current => {
        setAuth(auth);
        setUser(current);
        setScore(undefined);
      });
      return getDoc(doc(db, "config", `leaderboard_${releaseKey}`)).then(snapshot => {
        if (active) setRows(snapshot.get("leaders") ?? []);
      });
    }).catch(() => { if (active) { setBoardFailed(true); setIssue("Account or leaderboard data is unavailable. Reopen to retry."); } });
    return () => { active = false; unsubscribe?.(); };
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    async function refresh() {
      const { db } = await accounts();
      const result = await getDoc(doc(db, `scores_${releaseKey}`, user!.uid));
      if (active) setScore({ uid: user!.uid, points: result.get("points") ?? 0 });
    }
    const load = () => { void refresh().catch(() => { if (active) setIssue("Your points could not be loaded. Reopen to retry."); }); };
    load();
    window.addEventListener("civic-points-updated", load);
    return () => { active = false; window.removeEventListener("civic-points-updated", load); };
  }, [user]);

  async function changeAccount() {
    if (!auth) return;
    setBusy(true);
    setIssue("");
    try {
      if (user) await signOut(auth);
      else await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") {
        setIssue(code === "auth/popup-blocked" ? "Allow pop-ups for CivicGrid and try again." : "Google sign-in is unavailable. Please try again.");
      }
    } finally { setBusy(false); }
  }

  return <>
    <header className="flex items-center justify-between">
      <h2 className="font-display text-2xl">Leaderboard</h2><PopoverCloseButton label="Close leaderboard" />
    </header>
    <p>Earn one point for each distinct ZIP and complaint type you predict for {forecastYear} while signed in. Your Google display name and rank can appear in the public top 20. Only you see your points.</p>
    {user && <p aria-live="polite" className="rounded-lg bg-secondary p-3"><strong>{user.displayName || "Your account"}</strong><br />Your points · {score?.uid === user.uid ? score.points.toLocaleString() : "Loading…"}</p>}
    <button type="button" disabled={!auth || busy} className="min-h-11 rounded-lg bg-secondary px-3 text-primary disabled:opacity-60" onClick={changeAccount}>{user ? "Sign out" : "Sign in with Google"}</button>
    {issue && <p role="status">{issue}</p>}
    <h3 className="font-semibold">Community rankings</h3>
    {!boardFailed && (!rows ? <p role="status">Loading rankings…</p> : rows.length ?
      <ol className="space-y-2">{rows.map((row, i) => <li key={i} className="flex gap-3"><span className="font-mono text-primary">#{row.rank}</span><span className="break-words min-w-0">{row.name}</span></li>)}</ol> :
      <p>The first contributors will appear here after the rankings refresh.</p>)}
    <p className="text-xs text-muted-foreground">Rankings refresh weekly. Contributors with equal points share a rank.</p>
  </>;
}

export function Leaderboard() {
  return <Popover>
    <PopoverTrigger asChild><button className="flex items-center gap-2 rounded text-sm text-primary hover:underline"><Trophy size={15} aria-hidden="true" />Leaderboard</button></PopoverTrigger>
    <PopoverContent align="start" collisionPadding={12} aria-label="Leaderboard" className="max-h-[75dvh] w-[min(22rem,calc(100vw-24px))] space-y-3 overflow-y-auto rounded-xl p-5 text-sm"><Board /></PopoverContent>
  </Popover>;
}
