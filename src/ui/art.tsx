// El logo del diseño.

export function Logo({ size = 56 }: { size?: number }) {
  return <img className="r-logo" src="/logo.png" width={size} alt="" />;
}
