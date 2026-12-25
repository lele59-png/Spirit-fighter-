import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Dices, RefreshCw, Upload, X } from 'lucide-react';
import { SPIRIT_LIST, SPIRITS } from '../data/spirits.ts';
import { soundSynth } from '../game/soundSynth.ts';
import { UITranslations } from '../i18n/translations.ts';
import { generatePlayerFriendId } from '../services/profileService.ts';
import { SpiritId } from '../types/game.ts';

interface CameraRegisterModalProps {
  initialName: string;
  initialHeroAvatar: string | null;
  t: UITranslations;
  onClose: () => void;
  onConfirmRegistration: (payload: {
    displayName: string;
    friendId: string;
    spiritId: SpiritId;
    avatarDataUrl: string | null;
  }) => void;
}

export const CameraRegisterModal: React.FC<CameraRegisterModalProps> = ({
  initialName,
  initialHeroAvatar,
  t,
  onClose,
  onConfirmRegistration,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [heroName, setHeroName] = useState(initialName || 'Pemanggil');
  const [cameraError, setCameraError] = useState(false);
  const [capturedAvatar, setCapturedAvatar] = useState<string | null>(initialHeroAvatar);
  const [rolling, setRolling] = useState(false);
  const [selectedSpirit, setSelectedSpirit] = useState<SpiritId | null>(null);
  const [previewFriendId, setPreviewFriendId] = useState(() =>
    generatePlayerFriendId(initialName || 'Pemanggil'),
  );

  useEffect(() => {
    setPreviewFriendId((prev) => generatePlayerFriendId(heroName, prev));
  }, [heroName]);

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

    if (!capturedAvatar) {
      startCam();
    }

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
    };
  }, [capturedAvatar]);

  const rollRandomSpirit = () => {
    setRolling(true);
    soundSynth.playStandSummon(2);
    let ticks = 0;
    const interval = window.setInterval(() => {
      const rand = SPIRIT_LIST[Math.floor(Math.random() * SPIRIT_LIST.length)].id;
      setSelectedSpirit(rand);
      ticks += 1;
      if (ticks >= 10) {
        clearInterval(interval);
        const finalPick = SPIRIT_LIST[Math.floor(Math.random() * SPIRIT_LIST.length)].id;
        setSelectedSpirit(finalPick);
        setRolling(false);
        soundSynth.playStandSummon(3);
      }
    }, 90);
  };

  const handleCaptureCamera = () => {
    const video = videoRef.current;
    if (video && video.videoWidth > 0 && video.videoHeight > 0) {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const minSide = Math.min(video.videoWidth, video.videoHeight);
        const sx = (video.videoWidth - minSide) / 2;
        const sy = (video.videoHeight - minSide) / 2;
        ctx.translate(size, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, sx, sy, minSide, minSide, 0, 0, size, size);
        setCapturedAvatar(canvas.toDataURL('image/jpeg', 0.82));
      }
    }
    rollRandomSpirit();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          setCapturedAvatar(canvas.toDataURL('image/jpeg', 0.82));
        }
        rollRandomSpirit();
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const spiritObj = selectedSpirit ? SPIRITS[selectedSpirit] : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-4">
      <div className="crimson-panel flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-red-950/80 px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white">{t.cameraTitle}</h2>
            <p className="mt-0.5 text-xs text-zinc-400">{t.cameraHint}</p>
          </div>
          <button
            onClick={onClose}
            aria-label={t.back}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-900/60 bg-black/70 text-zinc-200 hover:bg-red-950/70 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto p-6">
          {/* Hero Name + Generated Player ID Preview */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-zinc-300">
                {t.heroNameLabel}
              </label>
              <input
                type="text"
                maxLength={24}
                value={heroName}
                onChange={(e) => setHeroName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-red-950 bg-black px-3.5 py-2 text-sm font-semibold text-white focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <div className="text-xs font-semibold text-zinc-300">{t.yourPlayerId}</div>
              <div className="mt-1.5 flex h-[38px] items-center rounded-lg border border-red-700/60 bg-red-950/35 px-3.5 font-mono-num text-sm font-bold text-red-300">
                {previewFriendId}
              </div>
            </div>
          </div>

          {/* Camera Viewfinder + Random Spirit Pairing */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {/* Hero Camera / Captured Portrait */}
            <div className="flex flex-col items-center rounded-xl border border-red-950/90 bg-black/75 p-4">
              <div className="mb-2 text-xs font-semibold text-red-400">
                Wajah Hero ({heroName.trim() || 'Pemain'})
              </div>
              <div className="relative h-52 w-52 overflow-hidden rounded-xl border-2 border-red-700/70 bg-zinc-950">
                {capturedAvatar ? (
                  <img
                    src={capturedAvatar}
                    alt="Hero Camera"
                    className="h-full w-full object-cover"
                  />
                ) : cameraError ? (
                  <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center text-xs text-zinc-400">
                    <Camera className="mb-2 h-8 w-8 text-red-500/70" />
                    <span>{t.cameraUnavailable}</span>
                  </div>
                ) : (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-full w-full scale-x-[-1] object-cover"
                  />
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                {!capturedAvatar ? (
                  <>
                    <button
                      onClick={handleCaptureCamera}
                      className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-500 cursor-pointer"
                    >
                      <Camera className="h-4 w-4" />
                      <span>{t.captureAndSummon}</span>
                    </button>
                    <label className="flex items-center gap-1.5 rounded-lg border border-red-900/60 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-red-950/60 cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Muat Naik</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                  </>
                ) : (
                  <button
                    onClick={() => {
                      setCapturedAvatar(null);
                      setSelectedSpirit(null);
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-red-900/60 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-red-950/60 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{t.retakePhoto}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Randomly Selected Guardian Spirit */}
            <div className="flex flex-col items-center justify-between rounded-xl border border-red-950/90 bg-black/75 p-4">
              <div className="mb-2 text-xs font-semibold text-red-400">
                {t.randomSpiritResult}
              </div>

              <div className="relative flex h-52 w-52 items-center justify-center overflow-hidden rounded-xl border-2 border-red-600/80 bg-zinc-950">
                {spiritObj ? (
                  <>
                    <img
                      src={spiritObj.portraitUrl}
                      alt={spiritObj.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-2.5 text-center">
                      <div className="font-display text-base font-bold text-white">
                        {spiritObj.name}
                      </div>
                      <div className="text-[11px] text-red-300">
                        {spiritObj.role} · {spiritObj.element}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-center gap-2 p-4 text-center text-xs text-zinc-400">
                    <Dices className="h-10 w-10 text-red-500/80" />
                    <span>Tangkap wajah untuk menyeru Roh Penjaga rawak</span>
                  </div>
                )}
              </div>

              <button
                disabled={rolling}
                onClick={rollRandomSpirit}
                className="mt-3 flex items-center gap-1.5 rounded-lg border border-red-700/70 bg-red-950/50 px-3.5 py-2 text-xs font-bold text-red-200 hover:bg-red-900/60 disabled:opacity-50 cursor-pointer"
              >
                <Dices className="h-4 w-4" />
                <span>{rolling ? 'Memilih Roh...' : 'Rawak Roh Semula'}</span>
              </button>
            </div>
          </div>

          {/* Confirm Action */}
          <div className="flex justify-end gap-3 border-t border-red-950/80 pt-4">
            <button
              onClick={onClose}
              className="rounded-lg border border-red-900/60 bg-black/70 px-4 py-2.5 text-sm font-semibold text-zinc-200 hover:bg-red-950/60 cursor-pointer"
            >
              {t.back}
            </button>
            <button
              disabled={rolling || !heroName.trim()}
              onClick={() => {
                const chosenSpirit =
                  selectedSpirit || SPIRIT_LIST[Math.floor(Math.random() * SPIRIT_LIST.length)].id;
                const cleanName = heroName.trim().slice(0, 24) || 'Pemain';
                onConfirmRegistration({
                  displayName: cleanName,
                  friendId: generatePlayerFriendId(cleanName, previewFriendId),
                  spiritId: chosenSpirit,
                  avatarDataUrl: capturedAvatar,
                });
              }}
              className="flex items-center gap-2 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-red-500 disabled:opacity-50 cursor-pointer"
            >
              <Check className="h-4 w-4" />
              <span>{t.confirmHero}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
