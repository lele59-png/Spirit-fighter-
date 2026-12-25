import React, { ReactNode, useEffect, useState } from 'react';

interface LandscapeStageProps {
  children: ReactNode;
}

type OrientationWithLock = ScreenOrientation & {
  lock?: (orientation: 'landscape' | 'landscape-primary' | 'landscape-secondary') => Promise<void>;
};

/**
 * Automatically locks the game into edge-to-edge landscape mode across all phones,
 * tablets, and Android devices with zero gaps or permission prompts.
 */
export const LandscapeStage: React.FC<LandscapeStageProps> = ({ children }) => {
  const [viewport, setViewport] = useState(() => ({
    w:
      typeof window !== 'undefined'
        ? Math.max(window.innerWidth, Math.ceil(window.visualViewport?.width ?? 0))
        : 1280,
    h:
      typeof window !== 'undefined'
        ? Math.max(window.innerHeight, Math.ceil(window.visualViewport?.height ?? 0))
        : 720,
  }));

  const isPortrait = viewport.h > viewport.w;

  useEffect(() => {
    const attemptSilentOrientationLock = () => {
      try {
        const orientation = window.screen?.orientation as OrientationWithLock | undefined;
        if (orientation && typeof orientation.lock === 'function') {
          orientation.lock('landscape').catch(() => {});
        }
      } catch {
        // Ignore when browser restricts orientation lock outside fullscreen/Android shell
      }
    };

    let lastW = 0;
    let lastH = 0;
    const updateViewport = () => {
      const vw = Math.max(window.innerWidth, Math.ceil(window.visualViewport?.width ?? 0));
      const vh = Math.max(window.innerHeight, Math.ceil(window.visualViewport?.height ?? 0));
      if (vw === lastW && vh === lastH) return;
      lastW = vw;
      lastH = vh;
      setViewport({ w: vw, h: vh });
      document.documentElement.dataset.forceLandscape = vh > vw ? 'true' : 'false';
    };

    updateViewport();
    attemptSilentOrientationLock();

    const onOrientationChange = () => {
      updateViewport();
      attemptSilentOrientationLock();
      window.setTimeout(updateViewport, 120);
      window.setTimeout(updateViewport, 350);
    };

    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', onOrientationChange);
    window.visualViewport?.addEventListener('resize', updateViewport);
    window.screen?.orientation?.addEventListener?.('change', onOrientationChange);

    return () => {
      document.documentElement.dataset.forceLandscape = 'false';
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', onOrientationChange);
      window.visualViewport?.removeEventListener('resize', updateViewport);
      window.screen?.orientation?.removeEventListener?.('change', onOrientationChange);
    };
  }, []);

  if (isPortrait) {
    return (
      <div className="fixed inset-0 h-full w-full overflow-hidden bg-[#050507]">
        <div
          style={{
            position: 'fixed',
            top: '50%',
            left: '50%',
            width: `${viewport.h}px`,
            height: `${viewport.w}px`,
            transform: 'translate(-50%, -50%) rotate(90deg)',
            transformOrigin: 'center center',
          }}
          className="safe-pad-stage overflow-hidden bg-[#050507]"
        >
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 h-full w-full overflow-hidden bg-[#050507]">
      {children}
    </div>
  );
};
