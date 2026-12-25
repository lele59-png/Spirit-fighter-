import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  Mail,
  ShieldAlert,
  Smartphone,
  User as UserIcon,
  UserPlus,
  X,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase.ts';

const LOCAL_ACCOUNTS_KEY = 'spirit_fighter_local_accounts_v1';
const ACTIVE_LOCAL_ACCOUNT_KEY = 'spirit_fighter_active_local_account_v1';

interface StoredLocalAccount {
  email: string;
  displayName: string;
  passHash: string;
  createdAt: number;
}

export interface LocalAccountSession {
  email: string;
  displayName: string;
}

function hashPassword(email: string, password: string): string {
  // Deterministic lightweight hash for local in-APK account switching (never leaves device)
  const raw = `sf:${email.toLowerCase().trim()}:${password}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < raw.length; i++) {
    const c = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
}

function loadLocalAccounts(): StoredLocalAccount[] {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalAccounts(accounts: StoredLocalAccount[]): void {
  try {
    localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadActiveLocalAccount(): LocalAccountSession | null {
  try {
    const raw = localStorage.getItem(ACTIVE_LOCAL_ACCOUNT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalAccountSession>;
    if (parsed.email && parsed.displayName) {
      return { email: parsed.email, displayName: parsed.displayName };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearActiveLocalAccount(): void {
  try {
    localStorage.removeItem(ACTIVE_LOCAL_ACCOUNT_KEY);
  } catch {
    // Ignore storage errors
  }
}

function saveActiveLocalAccount(session: LocalAccountSession): void {
  try {
    localStorage.setItem(ACTIVE_LOCAL_ACCOUNT_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}

function isRunningInsideNativeApk(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  if (w.Capacitor?.isNativePlatform?.()) return true;
  if (window.location.protocol === 'capacitor:' || window.location.protocol === 'file:') {
    return true;
  }
  const ua = navigator.userAgent || '';
  // Android WebView signature ("; wv") or localhost inside Android APK
  if (/; wv\)/i.test(ua)) return true;
  if (/Android/i.test(ua) && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    return true;
  }
  return false;
}

function translateFirebaseAuthError(code: string): string {
  switch (code) {
    case 'auth/invalid-email':
      return 'Format emel tidak sah. Sila semak semula emel anda.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Emel atau kata laluan salah. Sila cuba lagi.';
    case 'auth/email-already-in-use':
      return 'Emel ini sudah didaftarkan. Sila tukar ke tab Log Masuk.';
    case 'auth/weak-password':
      return 'Kata laluan terlalu lemah (minimum 6 aksara).';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percubaan. Sila tunggu sebentar dan cuba lagi.';
    case 'auth/network-request-failed':
      return 'Tiada sambungan internet. Anda masih boleh guna Akaun Dalam APK.';
    case 'auth/operation-not-allowed':
      return 'Log masuk Emel/Kata Laluan belum diaktifkan di Firebase Console.';
    default:
      return 'Log masuk awan gagal. Anda boleh teruskan dengan Akaun Dalam APK.';
  }
}

interface InAppLoginModalProps {
  currentDisplayName: string;
  onClose: () => void;
  onFirebaseSuccess: (user: User) => void;
  onLocalAccountSuccess: (session: LocalAccountSession) => void;
}

export const InAppLoginModal: React.FC<InAppLoginModalProps> = ({
  currentDisplayName,
  onClose,
  onFirebaseSuccess,
  onLocalAccountSuccess,
}) => {
  const isApk = isRunningInsideNativeApk();
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState(
    currentDisplayName && currentDisplayName !== 'Pemanggil' ? currentDisplayName : '',
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [showLocalFallbackBtn, setShowLocalFallbackBtn] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const performLocalAccountAuth = (cleanEmail: string, cleanPass: string, cleanName: string) => {
    const accounts = loadLocalAccounts();
    const hash = hashPassword(cleanEmail, cleanPass);
    const existing = accounts.find((a) => a.email === cleanEmail);

    if (tab === 'register') {
      if (existing) {
        if (existing.passHash !== hash) {
          setErrorMsg('Akaun tempatan dengan emel ini sudah wujud dengan kata laluan lain.');
          return;
        }
        const session = { email: existing.email, displayName: existing.displayName };
        saveActiveLocalAccount(session);
        setInfoMsg('Berjaya log masuk dalam APK!');
        onLocalAccountSuccess(session);
        return;
      }
      const next: StoredLocalAccount = {
        email: cleanEmail,
        displayName: cleanName || cleanEmail.split('@')[0] || 'Pemanggil',
        passHash: hash,
        createdAt: Date.now(),
      };
      saveLocalAccounts([...accounts, next]);
      const session = { email: next.email, displayName: next.displayName };
      saveActiveLocalAccount(session);
      setInfoMsg('Akaun dalam APK berjaya didaftarkan!');
      onLocalAccountSuccess(session);
      return;
    }

    // Login tab
    if (existing) {
      if (existing.passHash !== hash) {
        setErrorMsg('Kata laluan akaun dalam APK tidak sepadan.');
        return;
      }
      const session = { email: existing.email, displayName: existing.displayName };
      saveActiveLocalAccount(session);
      setInfoMsg('Berjaya log masuk dalam APK!');
      onLocalAccountSuccess(session);
    } else {
      setErrorMsg('Akaun belum ditemui di peranti ini. Sila pilih tab Daftar Akaun dahulu.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setShowLocalFallbackBtn(false);

    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = password.trim();
    const cleanName = displayName.trim().slice(0, 30);

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Sila masukkan alamat emel yang sah.');
      return;
    }
    if (cleanPass.length < 6) {
      setErrorMsg('Kata laluan mesti sekurang-kurangnya 6 aksara.');
      return;
    }
    if (tab === 'register' && cleanName.length < 2) {
      setErrorMsg('Sila masukkan nama pemain (sekurang-kurangnya 2 huruf).');
      return;
    }

    setBusy(true);
    try {
      // 100% in-app Firebase Auth (no browser redirect, no external app, no popup!)
      if (tab === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, cleanPass);
        if (cleanName) {
          await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
        }
        onFirebaseSuccess(cred.user);
      } else {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, cleanPass);
        onFirebaseSuccess(cred.user);
      }
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      // If offline / operation-not-allowed / user exists locally, fall back seamlessly inside APK
      if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/network-request-failed' ||
        code === 'auth/unauthorized-domain'
      ) {
        setErrorMsg(translateFirebaseAuthError(code));
        setShowLocalFallbackBtn(true);
      } else {
        setErrorMsg(translateFirebaseAuthError(code));
        if (isApk && (code === 'auth/invalid-credential' || code === 'auth/user-not-found')) {
          setShowLocalFallbackBtn(true);
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleUseLocalOnly = () => {
    setErrorMsg(null);
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = password.trim();
    const cleanName = displayName.trim().slice(0, 30);

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Sila masukkan alamat emel yang sah dahulu.');
      return;
    }
    if (cleanPass.length < 4) {
      setErrorMsg('Kata laluan / PIN mesti sekurang-kurangnya 4 aksara.');
      return;
    }
    performLocalAccountAuth(cleanEmail, cleanPass, cleanName);
  };

  const handleDesktopGooglePopup = async () => {
    if (isApk) return; // Strictly forbidden inside APK so Chrome never opens!
    setBusy(true);
    setErrorMsg(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      onFirebaseSuccess(cred.user);
    } catch {
      setErrorMsg('Log masuk Google dibatalkan atau disekat. Sila guna Emel & Kata Laluan di atas.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="safe-pad fixed inset-0 z-50 flex items-center justify-center bg-black/88"
    >
      <div className="crimson-panel relative flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-2xl border shadow-2xl shadow-red-950/80">
        {/* Prominent Fixed Crimson X Exit Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup Log Masuk"
          title="Tutup"
          className="absolute right-2.5 top-2.5 z-20 flex h-9 w-9 items-center justify-center rounded-full border-2 border-red-300/80 bg-red-600 text-white shadow-xl shadow-red-950 hover:bg-red-500 active:scale-95 transition-all cursor-pointer"
        >
          <X className="h-5 w-5 stroke-[2.8]" />
        </button>

        {/* Header */}
        <div className="border-b border-red-950/90 bg-[#070405]/95 px-5 py-3.5 pr-14">
          <div className="flex items-center gap-2 text-red-400">
            <Smartphone className="h-4 w-4" />
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Log Masuk Terus Dalam APK
            </span>
          </div>
          <h2 className="mt-0.5 font-display text-lg sm:text-xl font-bold text-white">
            {tab === 'login' ? 'Log Masuk Akaun' : 'Daftar Akaun Baharu'}
          </h2>
          <p className="text-[11px] text-zinc-400">
            Kekal di dalam aplikasi tanpa membuka pelayar web atau aplikasi lain.
          </p>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {/* Tabs */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-red-950 bg-black/70 p-1">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setErrorMsg(null);
                setInfoMsg(null);
                setShowLocalFallbackBtn(false);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all cursor-pointer ${
                tab === 'login'
                  ? 'bg-red-600 text-white shadow'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Log Masuk</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setErrorMsg(null);
                setInfoMsg(null);
                setShowLocalFallbackBtn(false);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all cursor-pointer ${
                tab === 'register'
                  ? 'bg-red-600 text-white shadow'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Daftar Akaun</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {tab === 'register' && (
              <div className="space-y-1">
                <label
                  htmlFor="inapp-login-name"
                  className="flex items-center gap-1.5 text-[11px] font-bold text-red-300"
                >
                  <UserIcon className="h-3.5 w-3.5" />
                  <span>Nama Pemain</span>
                </label>
                <input
                  id="inapp-login-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={30}
                  placeholder="Taip nama anda..."
                  className="w-full rounded-xl border border-red-900/80 bg-[#070405] px-3.5 py-2.5 text-sm font-semibold text-white placeholder-zinc-500 focus:border-red-400 focus:outline-none"
                />
              </div>
            )}

            <div className="space-y-1">
              <label
                htmlFor="inapp-login-email"
                className="flex items-center gap-1.5 text-[11px] font-bold text-red-300"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Emel</span>
              </label>
              <input
                id="inapp-login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@emel.com"
                className="w-full rounded-xl border border-red-900/80 bg-[#070405] px-3.5 py-2.5 text-sm font-semibold text-white placeholder-zinc-500 focus:border-red-400 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="inapp-login-password"
                className="flex items-center gap-1.5 text-[11px] font-bold text-red-300"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Kata Laluan</span>
              </label>
              <div className="relative">
                <input
                  id="inapp-login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={tab === 'register' ? 'new-password' : 'current-password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 aksara"
                  className="w-full rounded-xl border border-red-900/80 bg-[#070405] px-3.5 py-2.5 pr-10 text-sm font-semibold text-white placeholder-zinc-500 focus:border-red-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Sorok kata laluan' : 'Tunjuk kata laluan'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-lg border border-red-500/70 bg-red-950/70 px-3 py-2 text-[11px] font-semibold text-red-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            {infoMsg && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-500/60 bg-emerald-950/60 px-3 py-2 text-[11px] font-semibold text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>{infoMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-400/50 bg-gradient-to-b from-red-600 to-red-800 py-2.5 text-sm font-bold text-white shadow-lg shadow-red-950 hover:from-red-500 hover:to-red-700 disabled:opacity-60 cursor-pointer"
            >
              {tab === 'login' ? <LogIn className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
              <span>
                {busy
                  ? 'Memproses...'
                  : tab === 'login'
                    ? 'Log Masuk Sekarang'
                    : 'Daftar & Log Masuk'}
              </span>
            </button>

            {/* Explicit In-APK Account Button (always works offline / without Firebase Console setup) */}
            {(showLocalFallbackBtn || isApk) && (
              <button
                type="button"
                disabled={busy}
                onClick={handleUseLocalOnly}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-800/80 bg-[#12070a] py-2 text-xs font-bold text-red-200 hover:border-red-500 hover:bg-red-950/60 cursor-pointer"
              >
                <Smartphone className="h-3.5 w-3.5 text-red-400" />
                <span>
                  {tab === 'login'
                    ? 'Log Masuk Akaun Dalam APK (Offline)'
                    : 'Simpan Akaun Dalam APK (Offline)'}
                </span>
              </button>
            )}
          </form>

          {/* Desktop web browsers ONLY — never shown inside Android APK so Chrome never opens */}
          {!isApk && (
            <div className="border-t border-red-950/80 pt-3">
              <button
                type="button"
                disabled={busy}
                onClick={handleDesktopGooglePopup}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900/90 py-2 text-xs font-semibold text-zinc-200 hover:border-red-600 cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5 text-red-400" />
                <span>Log Masuk dengan Google (Pelayar Web)</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
