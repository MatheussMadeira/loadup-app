/** Símbolo do Loadup (design/brand/logo-symbol.svg) nas cores do tema. */
export function LogoSymbol({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path d="M16 6 H60 L48 58 H4 Z" fill="var(--lu-brand)" />
      <polygon points="13,48 20,48 22.3,38 15.3,38" fill="var(--lu-on-brand)" />
      <polygon points="24,48 31,48 35.1,30 28.1,30" fill="var(--lu-on-brand)" />
      <polygon points="35,48 42,48 48.5,20 41.5,20" fill="var(--lu-on-brand)" />
    </svg>
  );
}
