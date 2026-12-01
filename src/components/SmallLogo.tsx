import Image from "next/image";

// Company logos uploaded to JobLink's storage can be large (up to ~2 MB).
// Those go through the Next.js image optimizer at the size actually shown;
// anything else (our own icon, other hosts) stays a lazy plain image.
const STORAGE_LOGO = /^https:\/\/hfcfuvbyqxkvnenfykex\.supabase\.co\/storage\/v1\/object\/public\/company-logos\//;

export function isOptimizableLogo(src: string): boolean {
  return STORAGE_LOGO.test(src);
}

export default function SmallLogo({ src, alt, size = 44, className }: { src: string; alt: string; size?: number; className?: string }) {
  if (isOptimizableLogo(src)) {
    return <Image src={src} alt={alt} width={size} height={size} sizes={`${size}px`} className={className} />;
  }
  return <img src={src} alt={alt} width={size} height={size} loading="lazy" decoding="async" className={className} />;
}
