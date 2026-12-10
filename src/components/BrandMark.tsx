// Rafal logo (crimson lockup), used in the login card and app header.
// Served from public/brand/ so it travels with the repository to any hosting.
const LOGO_URL = "/files/brand--rafal-logo.png";

export function BrandMark({ className = "" }: { className?: string; compact?: boolean }) {
  return <img src={LOGO_URL} alt="رافال للطاقة المتجددة" className={`w-auto object-contain dark:brightness-125 ${className}`} />;
}
