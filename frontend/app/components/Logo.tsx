import Link from 'next/link';

export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect width="40" height="40" rx="13" fill="#1F4E4A" />
      {/* soft leaf */}
      <path
        d="M12 26c0-8 5-13 15-13 0 9-4 15-11 15-1.6 0-3-.5-4-2z"
        fill="#8FBF9C"
      />
      {/* path / curve running through the leaf */}
      <path
        d="M10.5 30c4-1 6-4 8-8s5-6 9.5-7"
        stroke="#FAF7F2"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="29" cy="14" r="2" fill="#F2A65A" />
    </svg>
  );
}

export default function Logo({ href = '/', className = '' }: { href?: string | null; className?: string }) {
  const inner = (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark />
      <span className="font-heading text-xl font-semibold tracking-tight text-teal-deep">Sanavia</span>
    </span>
  );
  return href ? (
    <Link href={href} aria-label="Sanavia home">{inner}</Link>
  ) : inner;
}
