import type { FormEvent } from 'react';

export type AuthMode = 'login' | 'register' | 'forgot' | 'reset' | 'offline';

type Props = {
  mode: AuthMode;
  setMode: (mode: AuthMode) => void;
  name: string;
  setName: (value: string) => void;
  email: string;
  setEmail: (value: string) => void;
  password: string;
  setPassword: (value: string) => void;
  error: string;
  busy: boolean;
  onSubmit: (event: FormEvent) => void;
};

const panel: React.CSSProperties = {
  background: '#fff', border: '1px solid #e8edf4', borderRadius: 18,
  padding: 22, boxShadow: '0 8px 30px #1c35520a'
};
const field: React.CSSProperties = {
  width: '100%', padding: '12px 14px', border: '1px solid #dbe3ed',
  borderRadius: 10, font: 'inherit', marginTop: 6, boxSizing: 'border-box'
};
const button: React.CSSProperties = {
  border: 0, borderRadius: 10, padding: '11px 16px', background: '#3157d5',
  color: '#fff', fontWeight: 700, cursor: 'pointer'
};
const muted: React.CSSProperties = { color: '#718096', fontSize: 13 };

export default function AuthPage(props: Props) {
  const { mode, setMode, name, setName, email, setEmail, password, setPassword, error, busy, onSubmit } = props;
  return <div style={{ minHeight: '100vh', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,320px),1fr))', background: '#f5f7fb', fontFamily: 'Inter,system-ui,sans-serif', color: '#18243a' }}>
    <section style={{ padding: 'clamp(24px,8vw,96px)', background: 'linear-gradient(140deg,#14284b,#3157d5)', color: '#fff', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      <div style={{ fontSize: 14, letterSpacing: 2 }}>ETHIOPREP AI · ETHIOPIA</div>
      <h1 style={{ fontSize: 'clamp(36px,5vw,64px)', lineHeight: 1.08, margin: '22px 0' }}>Your next step<br/>starts <span style={{ color: '#b9d1ff' }}>here.</span></h1>
      <p style={{ fontSize: 18, lineHeight: 1.7, maxWidth: 510, color: '#dce6ff' }}>Prepare with structured subjects, practice questions and measurable progress. Study with purpose, one topic at a time.</p>
      <div style={{ marginTop: 28, color: '#dce6ff' }}>English · Afaan Oromoo · አማርኛ</div>
    </section>
    <section style={{ display: 'grid', placeItems: 'center', padding: 24 }}>
      <form onSubmit={onSubmit} style={{ ...panel, width: 'min(100%,390px)', boxSizing: 'border-box' }}>
        <div style={{ fontSize: 13, color: '#3157d5', fontWeight: 800, letterSpacing: 1 }}>WELCOME TO ETHIOPREP</div>
        <h2 style={{ fontSize: 27, margin: '8px 0 4px' }}>{mode === 'login' ? 'Sign in' : mode === 'register' ? 'Create your account' : mode === 'forgot' ? 'Reset your password' : mode === 'offline' ? 'Continue offline' : 'Choose a new password'}</h2>
        <p style={muted}>{mode === 'login' ? 'Continue your exam preparation.' : mode === 'register' ? 'Start your learning journey today.' : mode === 'forgot' ? 'We will email a secure reset link if an account exists.' : mode === 'offline' ? 'Enter your password to unlock this device’s saved study packs.' : 'Your reset link is valid for 30 minutes.'}</p>
        {mode === 'register' && <label style={{ display: 'block', marginTop: 16 }}>Full name<input required minLength={2} maxLength={80} value={name} onChange={e => setName(e.target.value)} style={field}/></label>}
        {mode !== 'reset' && <label style={{ display: 'block', marginTop: 16 }}>Email<input required type="email" value={email} onChange={e => setEmail(e.target.value)} style={field}/></label>}
        {mode !== 'forgot' && <label style={{ display: 'block', marginTop: 16 }}>{mode === 'reset' ? 'New password' : 'Password'}<input required minLength={mode === 'register' || mode === 'reset' ? 8 : 1} type="password" value={password} onChange={e => setPassword(e.target.value)} style={field}/></label>}
        {error && <p role="status" style={{ color: '#b42318', fontSize: 13 }}>{error}</p>}
        <button disabled={busy} type="submit" style={{ ...button, width: '100%', marginTop: 22, opacity: busy ? 0.65 : 1 }}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : mode === 'register' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : mode === 'offline' ? 'Unlock offline study' : 'Update password'}</button>
        {mode === 'login' && <p style={{ ...muted, textAlign: 'right', margin: '10px 0 0' }}><button type="button" onClick={() => setMode('forgot')} style={{ border: 0, background: 'none', color: '#3157d5', fontWeight: 700, cursor: 'pointer' }}>Forgot password?</button></p>}
        <p style={{ ...muted, textAlign: 'center', marginTop: 18 }}>{mode === 'login' ? 'New to EthioPrep?' : mode === 'register' ? 'Already have an account?' : 'Remembered your password?'} <button type="button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')} style={{ border: 0, background: 'none', color: '#3157d5', fontWeight: 700, cursor: 'pointer' }}>{mode === 'login' ? 'Create account' : 'Sign in'}</button></p>
        <p style={{ ...muted, textAlign: 'center' }}>Admin access is assigned securely by an existing administrator.</p>
      </form>
    </section>
  </div>;
}
