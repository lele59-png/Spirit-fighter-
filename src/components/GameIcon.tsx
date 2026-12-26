import React, { useState } from 'react';

interface GameIconProps {
  className?: string;
  size?: number;
}

const SPIRIT_FIGHTER_ICON_URL = '/src/assets/images/spirit_fighter_duel_icon_1798294091978.jpg';

export const GameIcon: React.FC<GameIconProps> = ({ className = '', size = 40 }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`shrink-0 rounded-xl shadow-lg shadow-red-950/80 ${className}`}
        aria-hidden="true"
      >
        <rect x="2" y="2" width="60" height="60" rx="14" fill="#050507" stroke="#dc2626" strokeWidth="2.5" />
        <path d="M12 18L28 32L14 48L24 32L12 18Z" fill="#a855f7" stroke="#e9d5ff" strokeWidth="1.2" />
        <path d="M52 18L36 32L50 48L40 32L52 18Z" fill="#ef4444" stroke="#fecaca" strokeWidth="1.2" />
        <circle cx="32" cy="32" r="5" fill="#fde047" />
        <path d="M32 14V24M32 40V50M21 32H25M39 32H43" stroke="#fde047" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <img
      src={SPIRIT_FIGHTER_ICON_URL}
      alt="Spirit Fighter 1v1"
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-xl border border-amber-400/80 object-cover shadow-lg shadow-red-950/90 ${className}`}
    />
  );
};
