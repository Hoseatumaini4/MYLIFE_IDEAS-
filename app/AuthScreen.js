"use client";
import { useEffect, useState } from "react";
import { sb } from "../lib/supabase";
import { t } from "../lib/i18n";
import Settings from "./Settings";
import Disclaimer from "./Disclaimer";
import { InstallButton } from "./Install";

const Eye = ({ off }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{off && <path d="M3 3l18 18" />}
  </svg>
);
const Google = () => (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.5 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.1z" /><path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" /></svg>
);

function PasswordField({ label, value, onChange, show, setShow, autoComplete, placeholder }) {
  return (
    <label className="field"><span>{label}</span>
      <span className="pw">
        <input type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} placeholder={placeholder} required />
        <button type="button" className="eye" aria-label={show ? t("Hide password") : t("Show password")} aria-pressed={show} onClick={() => setShow(!show)}><Eye off={show} /></button>
      </span>
    </label>
  );
}

const strength = (p) => [p.length >= 8, /[a-z]/.test(p) && /[A-Z]/.test(p), /\d/.test(p), /[^A-Za-z0-9]/.test(p) || p.length >= 12].filter(Boolean).length;

export default function AuthScreen({ prefs, set, recovery, onRecovered }) {
  const [mode, setMode] = useState("in"); // in | up | forgot
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [show, setShow] = useState(false);
  const [agree, setAgree] = useState(false);
  const [msg, setMsg] = useState(null); // { ok, text }
  const [busy, setBusy] = useState(false);
  const [google, setGoogle] = useState(false);
  const m = recovery ? "recover" : mode;

  // Only show the Google button when Google sign-in is switched on for this project.
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return;
    fetch(url.trim() + "/auth/v1/settings", { headers: { apikey: key.trim() } }).then((r) => r.json()).then((j) => setGoogle(!!j?.external?.google)).catch(() => {});
  }, []);

  const err = (e) => /invalid login/i.test(e.message) ? t("Wrong email or password.") : /not confirmed/i.test(e.message) ? t("Please confirm your email first, then sign in.") : e.message;
  const go = (m2) => { setMode(m2); setMsg(null); setShow(false); };

  async function submit(ev) {
    ev.preventDefault();
    setMsg(null);
    if (m === "up" && pw.length < 8) return setMsg({ text: t("Use at least 8 characters for your password.") });
    if (m === "up" && !agree) return setMsg({ text: t("Please read and accept the disclaimer to create an account.") });
    if (m === "recover" && pw.length < 8) return setMsg({ text: t("Use at least 8 characters for your password.") });
    if (m === "recover" && pw !== pw2) return setMsg({ text: t("The two passwords do not match.") });
    setBusy(true);
    try {
      if (m === "in") { const { error } = await sb.auth.signInWithPassword({ email, password: pw }); if (error) throw error; }
      else if (m === "up") {
        const { data, error } = await sb.auth.signUp({ email, password: pw, options: { emailRedirectTo: window.location.origin } });
        if (error) throw error;
        if (!data.session) setMsg({ ok: true, text: t("Check your email to confirm, then sign in.") });
      } else if (m === "forgot") {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
        if (error) throw error;
        setMsg({ ok: true, text: t("If this email has an account, a reset link is on its way. Check your inbox and spam folder.") });
      } else {
        const { error } = await sb.auth.updateUser({ password: pw });
        if (error) throw error;
        setPw(""); setPw2("");
        history.replaceState(null, "", window.location.pathname);
        onRecovered();
      }
    } catch (e) { setMsg({ text: err(e) }); }
    setBusy(false);
  }
  async function withGoogle() {
    setMsg(null);
    const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
    if (error) setMsg({ text: err(error) });
  }

  const title = { in: t("Welcome back"), up: t("Create your account"), forgot: t("Reset your password"), recover: t("Choose a new password") }[m];
  const cta = { in: t("Sign in"), up: t("Create account"), forgot: t("Send reset link"), recover: t("Save new password") }[m];
  const s = strength(pw);

  return (
    <div className="auth">
      <Settings prefs={prefs} set={set} />
      <div className="welcome">
        <svg className="logo" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1a2342" /><stop offset="1" stopColor="#34457a" /></linearGradient></defs><circle cx="32" cy="32" r="30" fill="url(#lg)" stroke="#d4af5f" strokeWidth="2" /><path d="M10 32c6-10 14-15 22-15s16 5 22 15c-6 10-14 15-22 15S16 42 10 32z" fill="none" stroke="#d4af5f" strokeWidth="2.4" /><circle cx="32" cy="32" r="7" fill="#d4af5f" /><circle cx="32" cy="32" r="2.6" fill="#1a2342" /></svg>
        <h1>MyLifeSeen</h1>
        <div className="rule" />
        <p className="lead">{t("Your life, remembered in time.")}</p>
      </div>
      <div className="card authcard">
        {(m === "in" || m === "up") && (
          <div className="seg" role="tablist">
            <button type="button" role="tab" aria-selected={m === "in"} onClick={() => go("in")}>{t("Sign in")}</button>
            <button type="button" role="tab" aria-selected={m === "up"} onClick={() => go("up")}>{t("Create account")}</button>
          </div>
        )}
        <h2 className="atitle">{title}</h2>
        {m === "forgot" && <p className="hint">{t("Enter your email and we will send you a link to choose a new password.")}</p>}
        {(m === "in" || m === "up") && google && (
          <>
            <button type="button" className="gbtn" onClick={withGoogle}><Google />{m === "up" ? t("Sign up with Google") : t("Continue with Google")}</button>
            <div className="or"><span>{t("or")}</span></div>
          </>
        )}
        <form onSubmit={submit} noValidate={false}>
          {m !== "recover" && <label className="field"><span>{t("Email")}</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" required /></label>}
          {(m === "in" || m === "up") && <PasswordField label={t("Password")} value={pw} onChange={setPw} show={show} setShow={setShow} autoComplete={m === "up" ? "new-password" : "current-password"} placeholder={m === "up" ? t("8 or more characters") : ""} />}
          {m === "recover" && <>
            <PasswordField label={t("New password")} value={pw} onChange={setPw} show={show} setShow={setShow} autoComplete="new-password" placeholder={t("8 or more characters")} />
            <PasswordField label={t("Repeat new password")} value={pw2} onChange={setPw2} show={show} setShow={setShow} autoComplete="new-password" />
          </>}
          {(m === "up" || m === "recover") && pw && <div className={"meter s" + Math.min(s, 3)} aria-hidden="true">{[1, 2, 3, 4].map((i) => <i key={i} className={i <= s ? "on" : ""} />)}</div>}
          {m === "in" && <div className="forgot"><button type="button" className="textlink" onClick={() => go("forgot")}>{t("Forgot password?")}</button></div>}
          {m === "up" && (
            <label className="agree"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>{t("I have read and accept the")} <Disclaimer /></span></label>
          )}
          {msg && <p className={msg.ok ? "okmsg" : "warn"} role="status">{msg.text}</p>}
          <button className="primary wide" disabled={busy}>{busy ? "…" : cta}</button>
        </form>
        {m === "forgot" && <p className="center"><button type="button" className="textlink" onClick={() => go("in")}>← {t("Back to sign in")}</button></p>}
      </div>
      <div className="authfoot">
        <InstallButton />
        <span>{t("By continuing you accept the")} <Disclaimer /></span>
      </div>
    </div>
  );
}
