interface BrandLogoProps {
  compact?: boolean;
  dark?: boolean;
  size?: 'sm' | 'lg';
}

export function BrandLogo({ compact = false, dark = false, size = 'sm' }: BrandLogoProps) {
  const badgeSize =
    size === 'lg' ? 'h-20 w-20 sm:h-28 sm:w-28' : 'h-9 w-9 sm:h-12 sm:w-12';

  return (
    <span className="inline-flex items-center gap-2 sm:gap-3 select-none min-w-0">
      <img
        src={`${import.meta.env.BASE_URL}images/sunleaf-logo.png`}
        alt="SUNLEAF FOOD INDUSTRIES — Be Delicious Every Moment"
        width={512}
        height={512}
        className={`${badgeSize} shrink-0 object-contain drop-shadow-sm`}
      />

      {!compact && (
        <span className="flex flex-col leading-none">
          <span
            style={{ fontFamily: '"Cinzel", "Cormorant Garamond", Georgia, serif' }}
            className={`${
              size === 'lg' ? 'text-2xl sm:text-3xl' : 'text-[16px] sm:text-[21px]'
            } font-semibold uppercase tracking-[0.12em] sm:tracking-[0.14em] ${
              dark ? 'text-cream' : 'text-[#133B22]'
            }`}
          >
            SUNLEAF
          </span>
          <span
            className={`mt-0.5 sm:mt-1 ${
              size === 'lg' ? 'text-[10px] sm:text-[11px]' : 'text-[8px] sm:text-[10px]'
            } font-semibold uppercase tracking-[0.18em] sm:tracking-[0.26em] whitespace-nowrap ${
              dark ? 'text-sun' : 'text-[#B5842A]'
            }`}
          >
            FOOD INDUSTRIES
          </span>
        </span>
      )}
    </span>
  );
}
