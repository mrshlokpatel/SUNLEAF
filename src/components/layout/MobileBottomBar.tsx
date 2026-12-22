import { MessageCircle, ShoppingBag } from 'lucide-react';
import { useCartStore } from '@/stores/cartStore';
import { useSiteSettings } from '@/hooks/useCatalog';
import { DEFAULT_SETTINGS } from '@/data/categories';
import { buildWhatsAppUrl, formatINR } from '@/lib/format';

export function MobileBottomBar() {
  const items = useCartStore((s) => s.items);
  const openDrawer = useCartStore((s) => s.openDrawer);
  const { data: settings = DEFAULT_SETTINGS } = useSiteSettings();

  const totalCount = items.reduce((sum, i) => sum + i.qty, 0);
  const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);

  return (
    <div className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-cream/95 backdrop-blur-md border-t border-ink/10 px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-lg">
      <div className="flex items-center gap-2">
        <a
          href={buildWhatsAppUrl(
            settings.whatsapp,
            'Hello Sunleaf Spices team, I would like to order / request a quote.'
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 min-w-0 flex items-center justify-center gap-1.5 rounded-full bg-leaf py-2.5 px-3 text-xs sm:text-sm font-semibold text-cream whitespace-nowrap"
        >
          <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>WhatsApp</span>
        </a>
        <button
          type="button"
          onClick={openDrawer}
          className="flex-1 min-w-0 flex items-center justify-center gap-1.5 rounded-full bg-deep py-2.5 px-3 text-xs sm:text-sm font-semibold text-cream"
        >
          <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">
            Cart {totalCount > 0 ? `(${totalCount}) · ${formatINR(subtotal)}` : '(0)'}
          </span>
        </button>
      </div>
    </div>
  );
}
