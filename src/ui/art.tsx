// Dibujos propios: el paisaje de la cabecera y el logo del cerebro con marca.

export function Landscape() {
  return (
    <svg className="r-landscape" viewBox="0 0 390 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3f7fd6" />
          <stop offset="0.45" stopColor="#a9ccf0" />
          <stop offset="0.68" stopColor="#f6e1c3" />
        </linearGradient>
        <linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8fb4d8" />
          <stop offset="1" stopColor="#35648f" />
        </linearGradient>
      </defs>
      <rect width="390" height="250" fill="url(#sky)" />
      <path d="M0 168 60 150 120 160 190 128 240 118 285 96 318 108 352 92 390 104V180H0z" fill="#8a93b4" opacity="0.75" />
      <path d="M150 180 215 142 262 130 300 112 338 126 390 114V180z" fill="#b08763" />
      <path d="M230 180 300 112 322 130 345 122 390 150V180z" fill="#8d684d" />
      <path d="M0 165 40 158 92 172 150 176H0z" fill="#566b52" />
      <rect y="176" width="390" height="74" fill="url(#water)" />
      <path d="M40 196h70M150 210h110M260 192h60M70 228h90" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.5" />
    </svg>
  );
}

export function Logo({ size = 52 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" stroke="#0b5ed7" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M24 10c-6-1-11 3-11 8-5 1-8 5-7 10-3 4-2 10 3 13 0 6 6 10 12 8 3 6 12 7 16 2 6 3 13 0 14-6 6-1 9-8 6-13 3-5 0-11-6-12 0-6-6-10-12-8-4-5-12-5-15-2z" />
      <path d="M22 31l8 8 13-14" />
    </svg>
  );
}
