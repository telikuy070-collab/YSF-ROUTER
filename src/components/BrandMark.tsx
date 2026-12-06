export function BrandMark({
  size = 36,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label="YSF Router"
    >
      <rect width="64" height="64" rx="15" fill="#07110D" />
      <path
        d="M17 18.5 31.8 33.3V48"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M47 18.5 31.8 33.3"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="47" cy="18.5" r="4.6" fill="#2DD4A7" />
    </svg>
  );
}
