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
    w: typeof window !== 'undefined' ? window.visualViewport?.width ?? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.visualViewport?.height ?? window.innerHeight : 720,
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

    const updateViewport = () => {
      const vw = Math.ceil(window.visualViewport?.width ?? window.innerWidth);
      const vh = Math.ceil(window.visualViewport?.height ?? window.innerHeight);
      setViewport({ w: vw, h: vh });
      document.documentElement.dataset.forceLandscape = vh > vw ? 'true' : 'false';
      window.dispatchEvent(new Event('resize'));
    };

    updateViewport();
    attemptSilentOrientationLock();

    const onOrientationChange = () => {
      updateViewport();
      attemptSilentOrientationLock();
      window.setTimeout(updateViewport, 120);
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
          className="overflow-hidden bg-[#050507]"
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
