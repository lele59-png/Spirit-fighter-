import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Gift,
  ImagePlus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { getAgeByYear, getCurrentYear } from '../data/spiritFaces.ts';
import { generatePlayerFriendId } from '../services/profileService.ts';
import { GameIcon } from './GameIcon.tsx';

interface PlayerRegisterGateProps {
  initialName: string;
  initialBirthYear?: number | null;
  initialHeroAvatar?: string | null;
  backdropUrl: string;
  canClose?: boolean;
  age18AlreadyClaimed?: boolean;
  onClose?: () => void;
  onSubmit: (payload: {
    displayName: string;
    friendId: string;
    birthYear: number;
    age: number;
    avatarDataUrl: string;
  }) => void;
}

type OnboardingStep = 1 | 2 | 3;
type PhotoSource = 'camera' | 'import';

function cropImageToSquareDataUrl(source: HTMLVideoElement | HTMLImageElement): string | null {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const srcW = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const srcH = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!srcW || !srcH) return null;

  const side = Math.min(srcW, srcH);
  const sx = (srcW - side) / 2;
  const sy = (srcH - side) / 2;
  ctx.drawImage(source, sx, sy, side, side, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.84);
}

export const PlayerRegisterGate: React.FC<PlayerRegisterGateProps> = ({
  initialName,
  initialBirthYear,
  initialHeroAvatar = null,
  backdropUrl,
  canClose = false,
  age18AlreadyClaimed = false,
  onClose,
  onSubmit,
}) => {
  const currentYear = getCurrentYear();
  const minYear = currentYear - 100;
  const maxYear = currentYear - 5;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [step, setStep] = useState<OnboardingStep>(1);
  const [photoSource, setPhotoSource] = useState<PhotoSource>('import');
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(initialHeroAvatar);
  const [cameraError, setCameraError] = useState(false);

  const [name, setName] = useState(
    initialName && initialName !== 'Pemanggil' ? initialName : '',
  );
  const [birthYearStr, setBirthYearStr] = useState(
    initialBirthYear ? String(initialBirthYear) : '',
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const startCam = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCameraError(true);
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCameraError(false);
      } catch {
        if (!cancelled) setCameraError(true);
      }
    };

    if (step === 1 && photoSource === 'camera' && !avatarDataUrl) {
      startCam();
    } else {
      stopCamera();
    }

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [step, photoSource, avatarDataUrl, stopCamera]);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  useEffect(() => {
    if (!canClose || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canClose, onClose]);

  const trimmedName = name.trim().slice(0, 30);
  const previewFriendId = useMemo(
    () => generatePlayerFriendId(trimmedName || 'Pemain'),
    [trimmedName],
  );

  const parsedYear = useMemo(() => {
    if (birthYearStr.length !== 4) return null;
    const n = Number(birthYearStr);
    if (!Number.isInteger(n) || n < minYear || n > maxYear) return null;
    return n;
  }, [birthYearStr, minYear, maxYear]);

  const computedAge = useMemo(() => getAgeByYear(parsedYear), [parsedYear]);
  const isAge18Bonus = computedAge === 18 && !age18AlreadyClaimed;

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) {
      setErrorMsg('Kamera belum sedia. Sila guna pilihan Import Gambar.');
      return;
    }
    const url = cropImageToSquareDataUrl(video);
    if (url) {
      setAvatarDataUrl(url);
      setErrorMsg(null);
      stopCamera();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Sila pilih fail gambar yang sah (JPG / PNG / WEBP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const url = cropImageToSquareDataUrl(img);
        if (url) {
          setAvatarDataUrl(url);
          setErrorMsg(null);
        }
      };
      img.onerror = () => setErrorMsg('Gagal membaca fail gambar. Sila cuba gambar lain.');
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleNextStep1 = () => {
    if (!avatarDataUrl) {
      setErrorMsg('Gambar wajib diisi! Sila tangkap dari kamera atau import gambar dahulu.');
      return;
    }
    setErrorMsg(null);
    setStep(2);
  };

  const handleNextStep2 = () => {
    if (trimmedName.length < 2) {
      setErrorMsg('Nama wajib diisi (sekurang-kurangnya 2 huruf).');
      return;
    }
    setErrorMsg(null);
    setStep(3);
  };

  const handleFinalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!avatarDataUrl) {
      setStep(1);
      setErrorMsg('Gambar wajib diisi dahulu.');
      return;
    }
    if (trimmedName.length < 2) {
      setStep(2);
      setErrorMsg('Nama wajib diisi (sekurang-kurangnya 2 huruf).');
      return;
    }
    if (!parsedYear || computedAge === null) {
      setErrorMsg(`Tahun lahir wajib diisi (4 digit antara ${minYear} – ${maxYear}).`);
      return;
    }
    setErrorMsg(null);
    stopCamera();
    onSubmit({
      displayName: trimmedName,
      friendId: previewFriendId,
      birthYear: parsedYear,
      age: computedAge,
      avatarDataUrl,
    });
  };

  const STEP_LABELS = [
    { num: 1 as OnboardingStep, title: 'Gambar' },
    { num: 2 as OnboardingStep, title: 'Nama' },
    { num: 3 as OnboardingStep, title: 'Tahun Lahir' },
  ];

  return (
    <div className="safe-pad relative flex h-full w-full items-center justify-center overflow-hidden bg-[#050507]">
      {/* Blood-moon Arena Backdrop */}
      <div className="pointer-events-none absolute inset-0">
        <img
          src={backdropUrl}
          alt="Spirit Fighter Arena"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#050507]/96 via-[#140407]/82 to-[#050507]/96" />
        <div className="crimson-vignette absolute inset-0" />
      </div>

      <form
        onSubmit={handleFinalSubmit}
        className="crimson-panel relative z-10 flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-2xl border"
      >
        {canClose && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup / Keluar"
            title="Keluar"
            className="absolute right-2.5 top-2.5 z-20 flex h-9 w-9 items-center justify-center rounded-full border-2 border-red-300/80 bg-red-600 text-white shadow-xl shadow-red-950 hover:bg-red-500 active:scale-95 transition-all cursor-pointer"
          >
            <X className="h-5 w-5 stroke-[2.8]" />
          </button>
        )}

        {/* Header + 3-Step Indicator */}
        <div className="border-b border-red-950/90 bg-[#070405]/95 px-4 py-3 sm:px-6 sm:py-3.5 pr-14">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <GameIcon size={36} />
              <div>
                <h1 className="font-display text-base sm:text-xl font-bold text-white drop-shadow-[0_2px_10px_rgba(220,38,38,0.65)]">
                  {canClose ? 'Kemaskini Profil Pemanggil' : 'Pendaftaran Spirit Fighter'}
                </h1>
                <p className="text-[11px] text-red-300/90">
                  Langkah {step}/3 · Semua maklumat wajib diisi.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {STEP_LABELS.map((s, idx) => {
                const done = s.num < step;
                const active = s.num === step;
                return (
                  <React.Fragment key={s.num}>
                    <div
                      className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] sm:text-xs font-bold ${
                        active
                          ? 'border-red-500 bg-red-950/80 text-white'
                          : done
                            ? 'border-emerald-500/60 bg-emerald-950/40 text-emerald-300'
                            : 'border-zinc-800 bg-black/70 text-zinc-500'
                      }`}
                    >
                      <span className="font-mono-num">
                        {done ? <Check className="h-3 w-3" /> : s.num}
                      </span>
                      <span className="hidden sm:inline">{s.title}</span>
                    </div>
                    {idx < STEP_LABELS.length - 1 && (
                      <ChevronRight className="h-3.5 w-3.5 text-zinc-600" />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
          {/* Hidden file input for Import Gambar */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          {/* STEP 1: GAMBAR (IMPORT ATAU KAMERA) */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="text-center">
                <h2 className="font-display text-lg sm:text-2xl font-bold text-white">
                  1. Dapatkan Gambar Anda Dahulu
                </h2>
                <p className="mt-0.5 text-xs text-zinc-300">
                  Pilih <strong className="text-red-300">Import Gambar</strong> atau{' '}
                  <strong className="text-red-300">Guna Kamera</strong> (wajib, tidak boleh kosong).
                </p>
              </div>

              {/* Two clear choices */}
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setPhotoSource('import');
                    setErrorMsg(null);
                    if (!avatarDataUrl) fileInputRef.current?.click();
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 px-3 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    photoSource === 'import'
                      ? 'border-red-500 bg-red-950/70 text-white shadow-lg shadow-red-950/80'
                      : 'border-zinc-800 bg-[#070405] text-zinc-300 hover:border-red-900'
                  }`}
                >
                  <ImagePlus className="h-4 w-4 text-red-400" />
                  <span>Import Gambar</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPhotoSource('camera');
                    setErrorMsg(null);
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 px-3 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    photoSource === 'camera'
                      ? 'border-red-500 bg-red-950/70 text-white shadow-lg shadow-red-950/80'
                      : 'border-zinc-800 bg-[#070405] text-zinc-300 hover:border-red-900'
                  }`}
                >
                  <Camera className="h-4 w-4 text-red-400" />
                  <span>Guna Kamera</span>
                </button>
              </div>

              {/* Preview / Camera / Dropzone Stage */}
              <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-red-950/90 bg-[#070405]/90 p-4">
                {avatarDataUrl ? (
                  <>
                    <div className="relative h-36 w-36 sm:h-44 sm:w-44 overflow-hidden rounded-2xl border-2 border-red-500 shadow-xl shadow-red-950">
                      <img
                        src={avatarDataUrl}
                        alt="Gambar Pemain"
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white shadow">
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoSource('import');
                          setAvatarDataUrl(null);
                          fileInputRef.current?.click();
                        }}
                        className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-red-600 cursor-pointer"
                      >
                        <ImagePlus className="h-3.5 w-3.5 text-red-400" />
                        <span>Tukar (Import)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoSource('camera');
                          setAvatarDataUrl(null);
                        }}
                        className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-red-600 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-red-400" />
                        <span>Ambil Semula (Kamera)</span>
                      </button>
                    </div>
                  </>
                ) : photoSource === 'camera' ? (
                  <div className="flex flex-col items-center gap-3">
                    <div className="relative h-40 w-40 sm:h-48 sm:w-48 overflow-hidden rounded-2xl border-2 border-red-800 bg-black">
                      {cameraError ? (
                        <div className="flex h-full w-full flex-col items-center justify-center p-3 text-center text-xs text-zinc-400">
                          <Camera className="mb-1.5 h-6 w-6 text-red-500" />
                          <span>Kamera tidak tersedia. Sila guna Import Gambar.</span>
                        </div>
                      ) : (
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          className="h-full w-full object-cover -scale-x-100"
                        />
                      )}
                    </div>
                    {!cameraError ? (
                      <button
                        type="button"
                        onClick={handleCapturePhoto}
                        className="flex items-center gap-2 rounded-xl border border-red-400/60 bg-red-600 px-5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-red-500 cursor-pointer"
                      >
                        <Camera className="h-4 w-4" />
                        <span>Tangkap Gambar</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoSource('import');
                          fileInputRef.current?.click();
                        }}
                        className="flex items-center gap-2 rounded-xl border border-red-400/60 bg-red-600 px-5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-red-500 cursor-pointer"
                      >
                        <ImagePlus className="h-4 w-4" />
                        <span>Buka Galeri / Import Gambar</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full max-w-sm flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-red-700/80 bg-black/70 px-6 py-8 text-center transition-colors hover:border-red-400 hover:bg-red-950/25 cursor-pointer"
                  >
                    <ImagePlus className="h-10 w-10 text-red-400" />
                    <span className="font-display text-sm font-bold text-white">
                      Klik untuk Import Gambar dari Peranti
                    </span>
                    <span className="text-[11px] text-zinc-400">JPG, PNG, atau WEBP</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* STEP 2: DAFTAR NAMA */}
          {step === 2 && (
            <div className="mx-auto max-w-md space-y-4">
              <div className="flex flex-col items-center gap-2 text-center">
                {avatarDataUrl && (
                  <img
                    src={avatarDataUrl}
                    alt="Gambar Pemain"
                    className="h-20 w-20 rounded-full border-2 border-red-500 object-cover shadow-lg shadow-red-950"
                  />
                )}
                <h2 className="font-display text-lg sm:text-2xl font-bold text-white">
                  2. Daftar Nama Pemain
                </h2>
                <p className="text-xs text-zinc-300">
                  Masukkan nama panggilan anda untuk dikenali dalam arena 5v5 (wajib diisi).
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="player-name-input"
                  className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-300"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  Nama Pemain
                </label>
                <input
                  id="player-name-input"
                  type="text"
                  autoFocus
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  maxLength={30}
                  placeholder="Taip nama anda (cth: Ariff, Kira, Wira)..."
                  className="w-full rounded-xl border border-red-800/90 bg-[#070405] px-4 py-3 text-base font-bold text-white placeholder-zinc-500 focus:border-red-400 focus:outline-none"
                />
                <div className="flex items-center justify-between text-[11px] text-zinc-400">
                  <span>Minimum 2 huruf</span>
                  <span className="font-mono-num text-red-300">ID: {previewFriendId}</span>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: TAIP TAHUN LAHIR */}
          {step === 3 && (
            <div className="mx-auto max-w-md space-y-4">
              <div className="flex items-center justify-center gap-3">
                {avatarDataUrl && (
                  <img
                    src={avatarDataUrl}
                    alt={trimmedName}
                    className="h-14 w-14 rounded-full border-2 border-red-500 object-cover"
                  />
                )}
                <div>
                  <div className="font-display text-base font-bold text-white">{trimmedName}</div>
                  <div className="font-mono-num text-[11px] text-red-400">
                    ID: {previewFriendId}
                  </div>
                </div>
              </div>

              <div className="text-center">
                <h2 className="font-display text-lg sm:text-2xl font-bold text-white">
                  3. Taip Tahun Lahir Anda
                </h2>
                <p className="text-xs text-zinc-300">
                  Umur dikira mengikut tahun semasa {currentYear} (wajib diisi, 4 digit).
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="birth-year-input"
                  className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-300"
                >
                  <Calendar className="h-3.5 w-3.5" />
                  Tahun Lahir
                </label>
                <div className="relative">
                  <input
                    id="birth-year-input"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{4}"
                    maxLength={4}
                    autoFocus
                    required
                    value={birthYearStr}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                      setBirthYearStr(digits);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder={`Taip 4 digit (cth: ${currentYear - 18})`}
                    className="w-full rounded-xl border border-red-800/90 bg-[#070405] px-4 py-3 pr-24 font-mono-num text-lg font-bold tracking-widest text-white placeholder-zinc-500 focus:border-red-400 focus:outline-none"
                  />
                  {computedAge !== null && (
                    <span
                      className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border px-2.5 py-0.5 font-mono-num text-xs font-bold ${
                        isAge18Bonus
                          ? 'border-yellow-400/70 bg-yellow-500/20 text-yellow-300'
                          : 'border-red-800/70 bg-red-950/70 text-red-200'
                      }`}
                    >
                      {computedAge} thn
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-zinc-500">
                  Julat sah: {minYear} – {maxYear}
                </div>
              </div>

              {/* Live Age & Age-18 Free Upgrade Card */}
              <div
                className={`rounded-xl border p-3.5 transition-all ${
                  isAge18Bonus
                    ? 'border-yellow-400/80 bg-gradient-to-r from-red-950/90 via-[#2a0c04]/90 to-red-950/90'
                    : 'border-red-950/90 bg-[#070405]/90'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-300">
                    Umur Mengikut Tahun {currentYear}
                  </span>
                  <span
                    className={`font-mono-num text-base font-bold ${
                      isAge18Bonus ? 'text-yellow-300' : 'text-red-400'
                    }`}
                  >
                    {computedAge !== null ? `${computedAge} Tahun` : '—'}
                  </span>
                </div>

                {isAge18Bonus ? (
                  <div className="mt-2 flex items-start gap-2 rounded-lg border border-yellow-500/40 bg-yellow-500/10 p-2 text-[11px] text-yellow-100">
                    <Gift className="mt-0.5 h-4 w-4 shrink-0 text-yellow-300" />
                    <span>
                      <strong className="text-yellow-300">Bonus Umur 18 Tahun!</strong> Spirit yang
                      anda seru akan terus dinaik taraf dengan <strong className="text-white">muka baru secara PERCUMA</strong>.
                    </span>
                  </div>
                ) : (
                  <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-zinc-400">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-red-400" />
                    <span>
                      Umur <strong className="text-red-300">18 tahun</strong> (lahir{' '}
                      <strong className="font-mono-num text-red-300">{currentYear - 18}</strong>)
                      menerima naik taraf Spirit + muka baru <strong className="text-white">PERCUMA</strong>.
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="mx-auto mt-4 flex max-w-md items-center gap-2 rounded-lg border border-red-500/70 bg-red-950/75 px-3 py-2 text-xs font-semibold text-red-200">
              <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex items-center justify-between gap-3 border-t border-red-950/90 bg-[#070405]/95 px-4 py-3 sm:px-6">
          <div>
            {step > 1 && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setStep((s) => (s > 1 ? ((s - 1) as OnboardingStep) : s));
                }}
                className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-bold text-zinc-200 hover:border-red-700 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Kembali</span>
              </button>
            )}
          </div>

          <div>
            {step === 1 && (
              <button
                type="button"
                disabled={!avatarDataUrl}
                onClick={handleNextStep1}
                className="flex items-center gap-1.5 rounded-xl border border-red-400/50 bg-red-600 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-lg shadow-red-950 hover:bg-red-500 disabled:cursor-not-allowed disabled:border-zinc-800 disabled:bg-zinc-900 disabled:text-zinc-500 cursor-pointer"
              >
                <span>Seterusnya: Daftar Nama</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
            {step === 2 && (
              <button
                type="button"
                disabled={trimmedName.length < 2}
                onClick={handleNextStep2}
                className="flex items-center gap-1.5 rounded-xl border border-red-400/50 bg-red-600 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-lg shadow-red-950 hover:bg-red-500 disabled:cursor-not-allowed disabled:border-zinc-800 disabled:bg-zinc-900 disabled:text-zinc-500 cursor-pointer"
              >
                <span>Seterusnya: Tahun Lahir</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
            {step === 3 && (
              <button
                type="submit"
                disabled={!parsedYear || computedAge === null}
                className={`flex items-center gap-2 rounded-xl border px-5 py-2.5 font-display text-sm sm:text-base font-bold text-white shadow-lg transition-all cursor-pointer disabled:cursor-not-allowed disabled:border-zinc-800 disabled:bg-zinc-900 disabled:text-zinc-500 ${
                  isAge18Bonus
                    ? 'border-yellow-400/70 bg-gradient-to-r from-red-700 via-red-600 to-amber-600 shadow-red-950 hover:from-red-600 hover:to-amber-500'
                    : 'border-red-400/50 bg-gradient-to-b from-red-600 to-red-800 shadow-red-950 hover:from-red-500 hover:to-red-700'
                }`}
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {canClose
                    ? 'Simpan Profil'
                    : isAge18Bonus
                      ? 'Sahkan & Seru Spirit (+ Percuma!)'
                      : 'Sahkan & Seru Spirit'}
                </span>
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};
