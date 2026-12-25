import { useState } from 'react';

interface AppIconProps {
  name: string;
  iconUrl?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-10 h-10 text-sm rounded-lg',
  md: 'w-14 h-14 text-lg rounded-xl',
  lg: 'w-16 h-16 text-xl rounded-xl',
  xl: 'w-20 h-20 text-2xl rounded-2xl',
};

const PALETTE = [
  'bg-teal-700 text-white',
  'bg-slate-800 text-white',
  'bg-sky-700 text-white',
  'bg-emerald-700 text-white',
  'bg-indigo-700 text-white',
  'bg-cyan-800 text-white',
];

function hashString(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function AppIcon({ name, iconUrl, size = 'md', className = '' }: AppIconProps) {
  const [failed, setFailed] = useState(false);
  const initials = (name || 'A')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  const colorClass = PALETTE[hashString(name || 'app') % PALETTE.length];
  const sizeClass = SIZE_MAP[size];

  if (!iconUrl || failed) {
    return (
      <div
        className={`${sizeClass} ${colorClass} ${className} shrink-0 flex items-center justify-center font-semibold tracking-tight select-none`}
        aria-hidden="true"
      >
        {initials || 'A'}
      </div>
    );
  }

  return (
    <img
      src={iconUrl}
      alt={`${name} icon`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} ${className} shrink-0 object-cover border border-slate-200 bg-white`}
    />
  );
}
