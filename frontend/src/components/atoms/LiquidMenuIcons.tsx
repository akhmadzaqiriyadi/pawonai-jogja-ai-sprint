"use client";

export function IosStokIcon({ size = 44 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0, filter: "drop-shadow(0 6px 12px rgba(217, 119, 6, 0.22))" }}
    >
      <defs>
        <linearGradient id="stokBg" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde68a" stopOpacity="0.95" />
          <stop offset="52%" stopColor="#f59e0b" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#d97706" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id="stokRim" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#ffffff" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#fef3c7" stopOpacity="0.7" />
        </linearGradient>
        <linearGradient id="stokGlass" x1="12" y1="12" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#fffbeb" stopOpacity="0.62" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#stokBg)" />
      <rect x="2.75" y="2.75" width="42.5" height="42.5" rx="12.25" stroke="url(#stokRim)" strokeWidth="1.5" />
      <path d="M9 11C14 6.5 34 6.5 39 11" stroke="#ffffff" strokeOpacity="0.48" strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M24 12.5 34.5 18.2v11.6L24 35.5l-10.5-5.7V18.2L24 12.5Z"
        fill="url(#stokGlass)"
        stroke="#ffffff"
        strokeOpacity="0.9"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M13.5 18.2 24 24l10.5-5.8M24 24v11.5" stroke="#b45309" strokeOpacity="0.75" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IosSupplierIcon({ size = 44 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0, filter: "drop-shadow(0 6px 12px rgba(2, 132, 199, 0.24))" }}
    >
      <defs>
        <linearGradient id="supBg" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#0ea5e9" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#0369a1" stopOpacity="0.96" />
        </linearGradient>
        <linearGradient id="supRim" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.7" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#supBg)" />
      <rect x="2.75" y="2.75" width="42.5" height="42.5" rx="12.25" stroke="url(#supRim)" strokeWidth="1.5" />
      <path d="M9 11C14 6.5 34 6.5 39 11" stroke="#ffffff" strokeOpacity="0.48" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="20.5" cy="18.5" r="4.8" fill="#ffffff" fillOpacity="0.92" />
      <path d="M12.5 33.5c0-4.2 3.6-7.2 8-7.2s8 3 8 7.2" fill="#ffffff" fillOpacity="0.88" />
      <circle cx="31.5" cy="20" r="3.4" fill="#e0f2fe" fillOpacity="0.82" />
      <path d="M29.2 27.6c3.2.5 5.8 2.8 6.3 5.9" stroke="#ffffff" strokeOpacity="0.92" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function IosKasirIcon({ size = 44 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0, filter: "drop-shadow(0 6px 12px rgba(16, 185, 129, 0.24))" }}
    >
      <defs>
        <linearGradient id="kasirBg" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6ee7b7" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#10b981" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#047857" stopOpacity="0.96" />
        </linearGradient>
        <linearGradient id="kasirRim" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#a7f3d0" stopOpacity="0.7" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#kasirBg)" />
      <rect x="2.75" y="2.75" width="42.5" height="42.5" rx="12.25" stroke="url(#kasirRim)" strokeWidth="1.5" />
      <path d="M9 11C14 6.5 34 6.5 39 11" stroke="#ffffff" strokeOpacity="0.48" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="13" y="13" width="22" height="22" rx="5.5" fill="#ffffff" fillOpacity="0.9" />
      <rect x="16.5" y="16.5" width="15" height="4.5" rx="2" fill="#047857" fillOpacity="0.82" />
      <circle cx="18.5" cy="25.5" r="1.6" fill="#059669" />
      <circle cx="24" cy="25.5" r="1.6" fill="#059669" />
      <circle cx="29.5" cy="25.5" r="1.6" fill="#059669" />
      <rect x="17" y="29" width="7" height="2.6" rx="1.3" fill="#059669" />
      <circle cx="29.5" cy="30.3" r="1.6" fill="#10b981" />
    </svg>
  );
}

export function IosLaporanIcon({ size = 44 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0, filter: "drop-shadow(0 6px 12px rgba(8, 61, 98, 0.24))" }}
    >
      <defs>
        <linearGradient id="lapBg" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.95" />
          <stop offset="48%" stopColor="#0c4a6e" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#082f49" stopOpacity="0.97" />
        </linearGradient>
        <linearGradient id="lapRim" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#7dd3fc" stopOpacity="0.7" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#lapBg)" />
      <rect x="2.75" y="2.75" width="42.5" height="42.5" rx="12.25" stroke="url(#lapRim)" strokeWidth="1.5" />
      <path d="M9 11C14 6.5 34 6.5 39 11" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="13.5" y="24" width="5" height="10.5" rx="2.5" fill="#bae6fd" fillOpacity="0.88" />
      <rect x="21.5" y="18.5" width="5" height="16" rx="2.5" fill="#e0f2fe" fillOpacity="0.94" />
      <rect x="29.5" y="13.5" width="5" height="21" rx="2.5" fill="#ffffff" fillOpacity="0.98" />
    </svg>
  );
}
