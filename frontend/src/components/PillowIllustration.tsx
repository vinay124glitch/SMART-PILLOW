import React from 'react'

export function PillowHeroIllustration({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 320 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Illustration of a smart pillow with gentle brainwave sensors"
      role="img"
    >
      <defs>
        <linearGradient id="pillowFill" x1="36" y1="68" x2="284" y2="162" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="60%" stopColor="#F0F7FF" />
          <stop offset="100%" stopColor="#EEF2FF" />
        </linearGradient>
        <linearGradient id="haloGrad" x1="60" y1="20" x2="260" y2="160" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0.45" />
          <stop offset="50%" stopColor="#DDD6FE" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#CCFBF1" stopOpacity="0.25" />
        </linearGradient>
        <linearGradient id="waveBlue" x1="40" y1="45" x2="280" y2="45" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.15" />
          <stop offset="50%" stopColor="#3B82F6" stopOpacity="0.75" />
          <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0.2" />
        </linearGradient>
        <linearGradient id="waveLav" x1="55" y1="30" x2="265" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A78BFA" stopOpacity="0.1" />
          <stop offset="50%" stopColor="#8B5CF6" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#14B8A6" stopOpacity="0.2" />
        </linearGradient>
        <filter id="softShadow" x="20" y="58" width="280" height="122" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <feDropShadow dx="0" dy="8" stdDeviation="10" floodColor="#64748B" floodOpacity="0.12" />
        </filter>
      </defs>

      {/* Ambient glow */}
      <ellipse cx="160" cy="108" rx="134" ry="74" fill="url(#haloGrad)" />

      {/* Subtle sleep stars */}
      <circle cx="52" cy="48" r="2.5" fill="#93C5FD" />
      <circle cx="268" cy="44" r="3" fill="#C4B5FD" />
      <circle cx="286" cy="78" r="2" fill="#99F6E4" />
      <path d="M242 26C240 31 244 36 249 36C245 38 240 36 238 31C237 27 239 24 242 26Z" fill="#A5B4FC" opacity="0.7" />

      {/* Gentle EEG brainwaves floating above pillow */}
      <path
        d="M44 58 C 72 36, 98 72, 126 52 C 154 32, 180 68, 208 48 C 236 28, 258 58, 278 46"
        stroke="url(#waveBlue)"
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M58 42 C 88 26, 114 54, 144 38 C 174 22, 200 50, 230 34 C 248 25, 260 36, 268 32"
        stroke="url(#waveLav)"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeDasharray="4 4"
        fill="none"
      />

      {/* Smart Pillow main body */}
      <g filter="url(#softShadow)">
        <path
          d="M46 88 C 46 76, 62 70, 96 73 C 132 76, 188 76, 224 73 C 258 70, 274 76, 274 88 C 277 110, 277 132, 274 150 C 272 162, 256 168, 224 165 C 186 162, 134 162, 96 165 C 64 168, 48 162, 46 150 C 43 132, 43 110, 46 88 Z"
          fill="url(#pillowFill)"
          stroke="#CBD5E1"
          strokeWidth="1.5"
        />
        {/* Inner quilted contour */}
        <path
          d="M66 94 C 102 88, 218 88, 254 94 C 258 112, 258 128, 254 144 C 218 150, 102 150, 66 144 C 62 128, 62 112, 66 94 Z"
          stroke="#E2E8F0"
          strokeWidth="1.2"
          strokeDasharray="3 3"
          fill="none"
        />
      </g>

      {/* Soft conductive EEG sensor strip along upper pillow curve */}
      <path
        d="M106 102 Q 160 95 214 102"
        stroke="#60A5FA"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity="0.65"
      />
      {/* EEG electrode nodes */}
      <circle cx="112" cy="101" r="5" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="1.8" />
      <circle cx="160" cy="98" r="5.5" fill="#F5F3FF" stroke="#8B5CF6" strokeWidth="1.8" />
      <circle cx="208" cy="101" r="5" fill="#F0FDFA" stroke="#14B8A6" strokeWidth="1.8" />

      {/* Gentle headrest dimple */}
      <ellipse cx="160" cy="126" rx="46" ry="16" fill="#E0F2FE" fillOpacity="0.45" />
      <path
        d="M132 124 Q 160 132 188 124"
        stroke="#94A3B8"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.45"
      />
    </svg>
  )
}
