// Iconos a color, como los de la imagen de referencia.

const ART: Record<string, React.ReactNode> = {
  briefcase: (
    <>
      <path d="M11 9V7a3 3 0 0 1 3-3h4a3 3 0 0 1 3 3v2h-3V7h-4v2z" fill="#163a73" />
      <rect x="3" y="8" width="26" height="19" rx="4" fill="#1f4f9e" />
      <path d="M3 16h26" stroke="#123061" strokeWidth="2" />
      <rect x="13" y="14" width="6" height="5" rx="1.5" fill="#8db4ee" />
    </>
  ),
  user: (
    <>
      <circle cx="16" cy="10" r="7" fill="#17a07b" />
      <path d="M3 29c0-7 6-11 13-11s13 4 13 11z" fill="#13936f" />
    </>
  ),
  cap: (
    <>
      <path d="M8 17v6c4 4 12 4 16 0v-6l-8 4z" fill="#5a37bd" />
      <path d="M16 5L1 12l15 7 15-7z" fill="#7b4be8" />
      <path d="M28 14v9" stroke="#5a37bd" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  home: (
    <>
      <path d="M6 14v13a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V14L16 6z" fill="#f59a23" />
      <path d="M16 3L2 15l2.5 3L16 8l11.500 10L30 15z" fill="#e8830c" />
      <rect x="13" y="20" width="6" height="9" rx="1" fill="#fff" />
    </>
  ),
  package: (
    <>
      <path d="M3 9l13-6 13 6-13 6z" fill="#e0b070" />
      <path d="M3 9v14l13 6V15z" fill="#c68a48" />
      <path d="M29 9v14l-13 6V15z" fill="#a96f35" />
      <path d="M9 6l13 6v6l-3 1.400v-6L6.500 7.600z" fill="#f4dcae" />
    </>
  ),
  bulb: (
    <>
      <path d="M16 3a9 9 0 0 0-5 16.500c1 .8 1.500 1.700 1.500 2.500h7c0-.8.5-1.700 1.500-2.500A9 9 0 0 0 16 3z" fill="#fbbf24" />
      <rect x="12.500" y="23" width="7" height="3" rx="1.500" fill="#8a93ab" />
      <rect x="13.500" y="27" width="5" height="3" rx="1.500" fill="#8a93ab" />
    </>
  ),
  note: (
    <>
      <rect x="6" y="3" width="20" height="26" rx="4" fill="#f6a50f" />
      <path d="M11 11h10M11 16h10M11 21h6" stroke="#fff" strokeWidth="2.500" strokeLinecap="round" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5" width="24" height="24" rx="5" fill="#0a6cf5" />
      <path d="M11 3v6M21 3v6" stroke="#0a4fb8" strokeWidth="3" strokeLinecap="round" />
      <rect x="8" y="13" width="16" height="12" rx="2" fill="#fff" />
      <path d="M11 17h4M11 21h10" stroke="#0a6cf5" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  agenda: (
    <>
      <rect x="4" y="5" width="24" height="24" rx="5" fill="#139a8a" />
      <rect x="8" y="12" width="16" height="13" rx="2" fill="#fff" />
      <path d="M11 17h4M11 21h9" stroke="#139a8a" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  check: (
    <>
      <circle cx="16" cy="16" r="13" fill="#27a844" />
      <path d="M10 16.500l4 4 8-8.500" fill="none" stroke="#fff" strokeWidth="3.200" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  mic: (
    <>
      <rect x="11" y="3" width="10" height="17" rx="5" fill="#1585e0" />
      <path d="M7 15a9 9 0 0 0 18 0M16 24v5" fill="none" stroke="#1585e0" strokeWidth="2.800" strokeLinecap="round" />
    </>
  ),
  done: (
    <>
      <circle cx="16" cy="16" r="14" fill="#1668f0" />
      <path d="M9.500 16.500l4.500 4.500 8.500-9" fill="none" stroke="#fff" strokeWidth="3.200" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  taskTile: (
    <>
      <rect x="3" y="3" width="26" height="26" rx="7" fill="#1668f0" />
      <path d="M10 16.500l4 4 8-8.500" fill="none" stroke="#fff" strokeWidth="3.200" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  eventTile: (
    <>
      <rect x="4" y="5" width="24" height="24" rx="6" fill="#8b5cf6" />
      <path d="M11 3v5M21 3v5" stroke="#6d3fd9" strokeWidth="3" strokeLinecap="round" />
      <rect x="8" y="13" width="16" height="12" rx="2" fill="#ede7fd" />
      <path d="M12 18h.01M16 18h.01M20 18h.01M12 22h.01M16 22h.01" stroke="#7c4ddf" strokeWidth="2.600" strokeLinecap="round" />
    </>
  ),
  folder: (
    <>
      <path d="M3 8a3 3 0 0 1 3-3h7l3 4h10a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z" fill="#22a866" />
      <path d="M3 13h26v11a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z" fill="#34c27c" />
    </>
  ),
  bolt: <path d="M18 2L6 18h8l-2 12 14-18h-9z" fill="#f59a23" />,
};

export function ColorIcon({ name, size = 24 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      {ART[name]}
    </svg>
  );
}
