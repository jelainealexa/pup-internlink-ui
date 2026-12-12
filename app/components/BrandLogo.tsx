
type BrandLogoProps = {
  variant?: "light" | "dark";
  className?: string;
};

export function BrandLogo({
  variant = "dark",
  className = "",
}: BrandLogoProps) {
  const logoSrc =
    variant === "light"
      ? "/brand/intrack-logo-light.png"
      : "/brand/intrack-logo-dark.png";

  return (
    <img
      src={logoSrc}
      alt="INtrack"
      className={`intrack-logo ${className}`}
    />
  );
}
