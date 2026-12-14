import { useState } from 'react';
import {
  BedDouble,
  PartyPopper,
  UtensilsCrossed,
  Wine,
  BadgePercent,
  MapPin,
  Globe,
  ExternalLink,
  ChevronDown,
  X,
  ZoomIn,
  Sparkles,
} from 'lucide-react';

const MENU_PAGES = [
  { id: 1, label: 'Menu', src: '/motelmenu/page-1.webp', alt: 'Motel Divine International Menu Page 1' },
  { id: 2, label: 'Breakfast', src: '/motelmenu/page-2.webp', alt: 'Motel Divine Breakfast Menu Page 2' },
  { id: 3, label: 'Combos', src: '/motelmenu/page-3.webp', alt: 'Motel Divine Special Combos Page 3' },
  { id: 4, label: 'Coupons', src: '/motelmenu/page-4.webp', alt: 'Motel Divine Coupons Page 4' },
];

const MOTEL_DIVINE_LINKS = [
  {
    label: 'For room',
    sublabel: 'View Room Tariff & Stay',
    href: 'https://www.moteldivine.co.in/rooms',
    icon: BedDouble,
    accent: 'from-amber-500/20 to-amber-600/5 border-amber-500/30 text-amber-300',
  },
  {
    label: 'For party',
    sublabel: 'Banquet & Party Plans',
    href: 'https://www.moteldivine.co.in/party',
    icon: PartyPopper,
    accent: 'from-rose-500/20 to-rose-600/5 border-rose-500/30 text-rose-300',
  },
  {
    label: 'Family meals',
    sublabel: 'Full Food Menu',
    href: 'https://www.moteldivine.co.in/food',
    icon: UtensilsCrossed,
    accent: 'from-emerald-500/20 to-emerald-600/5 border-emerald-500/30 text-emerald-300',
  },
  {
    label: 'Bar Menu',
    sublabel: 'Drinks & Beverages',
    href: 'https://www.moteldivine.co.in/bar',
    icon: Wine,
    accent: 'from-violet-500/20 to-violet-600/5 border-violet-500/30 text-violet-300',
  },
  {
    label: 'EMI Offers',
    sublabel: 'Special Payment Plans',
    href: 'https://www.moteldivine.co.in/others',
    icon: BadgePercent,
    accent: 'from-sky-500/20 to-sky-600/5 border-sky-500/30 text-sky-300',
  },
  {
    label: 'Google location Motel divine',
    sublabel: 'Open Directions on Maps',
    href: 'https://goo.gl/maps/1k2khCSy8zoQMF368',
    icon: MapPin,
    accent: 'from-orange-500/20 to-orange-600/5 border-orange-500/30 text-orange-300',
  },
];

const HEAVENS_GARDEN_LINKS = [
  {
    label: 'Google location Hotel heavens garden',
    sublabel: 'Open Directions on Maps',
    href: 'https://goo.gl/maps/yssn8UQbSMgp5fTT9',
    icon: MapPin,
  },
  {
    label: 'Hotel Heavens Garden',
    sublabel: 'moteldivine.co.in/hotel-heavens-garden',
    href: 'https://moteldivine.co.in/hotel-heavens-garden',
    icon: Globe,
  },
];

export default function MotelMenuPage() {
  const [zoomedPage, setZoomedPage] = useState<(typeof MENU_PAGES)[number] | null>(null);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen bg-[#0c0e13] text-stone-100 antialiased selection:bg-amber-500/30 selection:text-amber-100">
      {/* Sticky Mobile-First Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0c0e13]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
              <h1 className="truncate text-sm font-semibold tracking-wide text-amber-100 sm:text-base">
                Motel Divine International
              </h1>
            </div>
            <p className="text-[11px] text-stone-400">Digital Menu &amp; Guest Catalogue</p>
          </div>

          <button
            type="button"
            onClick={() => scrollToSection('quick-links')}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400/30 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-500/25 active:scale-95"
          >
            <span>Quick Links</span>
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Quick Page Jump Pills */}
        <div className="mx-auto flex max-w-2xl items-center gap-1.5 overflow-x-auto px-3 pb-2.5 sm:px-4 no-scrollbar">
          {MENU_PAGES.map((page) => (
            <button
              key={page.id}
              type="button"
              onClick={() => scrollToSection(`menu-page-${page.id}`)}
              className="shrink-0 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-stone-300 transition hover:border-amber-400/40 hover:bg-amber-500/10 hover:text-amber-200 active:scale-95"
            >
              {page.id}. {page.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-2xl px-2 py-3 sm:px-4 sm:py-5">
        {/* All 4 PDF Menu Pages Rendered Responsively */}
        <section aria-label="Menu Pages" className="space-y-3 sm:space-y-4">
          {MENU_PAGES.map((page, index) => (
            <div
              key={page.id}
              id={`menu-page-${page.id}`}
              className="group relative overflow-hidden rounded-xl border border-white/10 bg-stone-900/70 shadow-lg scroll-mt-24"
            >
              <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-3 py-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wider text-stone-400">
                  Page {page.id} of {MENU_PAGES.length} · {page.label}
                </span>
                <button
                  type="button"
                  onClick={() => setZoomedPage(page)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-amber-300 transition hover:bg-amber-500/10"
                >
                  <ZoomIn className="h-3 w-3" />
                  <span>Zoom</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setZoomedPage(page)}
                className="block w-full cursor-zoom-in text-left focus:outline-none"
                aria-label={`Zoom ${page.alt}`}
              >
                <img
                  src={page.src}
                  alt={page.alt}
                  loading={index === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  className="block h-auto w-full select-none object-contain"
                />
              </button>
            </div>
          ))}
        </section>

        {/* Catalogue & Location Links Section */}
        <section
          id="quick-links"
          className="mt-5 scroll-mt-24 overflow-hidden rounded-2xl border border-amber-500/25 bg-gradient-to-b from-[#171a24] to-[#11131b] p-4 shadow-2xl sm:p-6"
        >
          <div className="mb-4 rounded-xl border border-white/10 bg-white/[0.03] p-3.5 sm:p-4">
            <p className="text-sm leading-relaxed text-stone-200 sm:text-[15px]">
              Motel Divine welcomes u. To view our Room tariff, Food menu, Banquet party plans click{' '}
              <span aria-hidden="true">👇</span> link to view our catalogue
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {MOTEL_DIVINE_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3.5 transition-all hover:border-amber-400/40 hover:bg-white/[0.08] active:scale-[0.98]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-gradient-to-br ${item.accent}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-white group-hover:text-amber-200">
                        {item.label}
                      </div>
                      <div className="truncate text-xs text-stone-400">{item.sublabel}</div>
                    </div>
                  </div>
                  <ExternalLink className="h-4 w-4 shrink-0 text-stone-500 transition group-hover:translate-x-0.5 group-hover:text-amber-300" />
                </a>
              );
            })}
          </div>

          {/* Divider */}
          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-gradient-to-r from-transparent via-white/15 to-transparent" />
            <span className="text-[11px] font-medium uppercase tracking-widest text-stone-500">
              Sister Property
            </span>
            <div className="h-px flex-1 bg-gradient-to-r from-transparent via-white/15 to-transparent" />
          </div>

          {/* Hotel Heavens Garden Section */}
          <div className="space-y-2.5">
            <h2 className="px-1 text-sm font-semibold text-amber-200 sm:text-base">
              Hotel Heavens Garden : Information <span aria-hidden="true">👇👇</span>
            </h2>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {HEAVENS_GARDEN_LINKS.map((item) => {
                const Icon = item.icon;
                return (
                  <a
                    key={item.href}
                    href={item.href}
                    className="group flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3.5 transition-all hover:border-amber-400/40 hover:bg-white/[0.08] active:scale-[0.98]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-teal-500/30 bg-gradient-to-br from-teal-500/20 to-teal-600/5 text-teal-300">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-white group-hover:text-amber-200">
                          {item.label}
                        </div>
                        <div className="truncate text-xs text-stone-400">{item.sublabel}</div>
                      </div>
                    </div>
                    <ExternalLink className="h-4 w-4 shrink-0 text-stone-500 transition group-hover:translate-x-0.5 group-hover:text-amber-300" />
                  </a>
                );
              })}
            </div>
          </div>

          {/* Footer Prompt */}
          <div className="mt-5 rounded-xl border border-amber-400/20 bg-amber-500/10 px-4 py-3 text-center">
            <p className="text-sm font-medium text-amber-100">How can we help you today?</p>
          </div>
        </section>
      </main>

      {/* Lightbox Zoom Modal for Mobile Readability */}
      {zoomedPage && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-black/95 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={zoomedPage.alt}
        >
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <span className="text-sm font-medium text-stone-200">
              Page {zoomedPage.id} · {zoomedPage.label}
            </span>
            <button
              type="button"
              onClick={() => setZoomedPage(null)}
              className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
            >
              <X className="h-4 w-4" />
              <span>Close</span>
            </button>
          </div>
          <div
            className="flex-1 overflow-auto p-2 sm:p-4"
            onClick={() => setZoomedPage(null)}
          >
            <img
              src={zoomedPage.src}
              alt={zoomedPage.alt}
              className="mx-auto h-auto max-w-none w-full sm:max-w-3xl rounded-lg"
            />
          </div>
        </div>
      )}
    </div>
  );
}
