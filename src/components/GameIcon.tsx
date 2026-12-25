import React, { useState } from 'react';

interface GameIconProps {
  className?: string;
  size?: number;
}

const SPIRIT_FIGHTER_ICON_URL = '/src/assets/images/spirit_fighter_crimson_icon_1798203783713.jpg';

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
        <path
          d="M12 8L22 22L28 9L32 19L36 9L42 22L52 8L46 31L50 40L32 57L14 40L18 31Z"
          fill="#12080a"
          stroke="#ef4444"
          strokeWidth="2.4"
        />
        <path d="M19 30L29 35L22 40Z" fill="#ff1f1f" />
        <path d="M45 30L35 35L42 40Z" fill="#ff1f1f" />
        <path d="M23 46L27 42L32 46L37 42L41 46L32 52Z" fill="#991b1b" stroke="#ef4444" strokeWidth="1.2" />
      </svg>
    );
  }

  return (
    <img
      src={SPIRIT_FIGHTER_ICON_URL}
      alt="Spirit Fighter"
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-xl border border-red-600/80 object-cover shadow-lg shadow-red-950/90 ${className}`}
    />
  );
};
