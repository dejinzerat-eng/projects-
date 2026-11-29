import { Baby, Bike, BookOpen, Palette, Wheat, Briefcase, Car, Drill, Flower2, Gem, House, Laptop, Music, PawPrint, Shapes, Shirt, Smartphone, Sofa, Tv, Wrench, type LucideIcon } from 'lucide-react';
import type { CSSProperties } from 'react';

const MAP: Record<string, LucideIcon> = { car: Car, house: House, tv: Tv, smartphone: Smartphone, laptop: Laptop, sofa: Sofa, flower: Flower2, shirt: Shirt, baby: Baby, bike: Bike, 'paw-print': PawPrint, briefcase: Briefcase, wrench: Wrench, drill: Drill, music: Music, gem: Gem, shapes: Shapes, 'book-open': BookOpen, palette: Palette, wheat: Wheat };

export function CategoryIcon({ name, className, strokeWidth = 1.75 }: { name: string; className?: string; strokeWidth?: number }) {
  const I = MAP[name] ?? Shapes;
  return <I className={className} strokeWidth={strokeWidth} aria-hidden />;
}

/** Barva každé kategorie (odstín pro dlaždici ikony). */
const HUES: Record<string, [string, string]> = {
  'auto-moto': ['#2563eb', '#60a5fa'], reality: ['#0e9f6e', '#34d399'], elektronika: ['#7c3aed', '#a78bfa'], 'mobily-a-prislusenstvi': ['#0891b2', '#22d3ee'],
  'pocitace-a-it': ['#4f46e5', '#818cf8'], 'nabytek-a-bydleni': ['#b45309', '#f59e0b'], 'dum-a-zahrada': ['#15803d', '#4ade80'], 'obleceni-a-obuv': ['#db2777', '#f472b6'],
  'deti-a-kojenecke-potreby': ['#ea580c', '#fb923c'], 'sport-a-volny-cas': ['#dc2626', '#f87171'], 'zvirata-a-chovatelske-potreby': ['#a16207', '#facc15'], 'prace-a-brigady': ['#334155', '#64748b'],
  'sluzby-a-remesla': ['#0f766e', '#2dd4bf'], 'stroje-a-naradi': ['#c2410c', '#fb923c'], 'hudba-a-hudebni-nastroje': ['#9333ea', '#c084fc'], 'sberatelstvi-a-starozitnosti': ['#a16207', '#fbbf24'],
  'knihy-a-ucebnice': ['#1d4ed8', '#93c5fd'], 'hobby-a-volny-cas': ['#be185d', '#f9a8d4'], 'potraviny-a-zemedelstvi': ['#65a30d', '#a3e635'], ostatni: ['#475569', '#94a3b8'],
};

/** 3D ilustrace kategorií (Microsoft Fluent Emoji, licence MIT) v public/img/kategorie, podle názvu ikony kategorie. */
const ART = new Set(Object.keys(MAP));

/** Barevná dlaždice s 3D ilustrací kategorie (úvodní stránka, karty kategorií). Barva pozadí podle HUES, vzhled v .cat-art v globals.css. */
export function CategoryArt({ slug, icon, className = 'size-[52px]' }: { slug: string; icon: string; className?: string }) {
  const [c1, c2] = HUES[slug] ?? ['#475569', '#94a3b8'];
  const file = ART.has(icon) ? icon : 'shapes';
  return (
    <span className={`cat-art ${className}`} style={{ '--c1': c1, '--c2': c2 } as CSSProperties}>
      {/* eslint-disable-next-line @next/next/no-img-element -- malý statický obrázek 128 px, bez optimalizace */}
      <img src={`/img/kategorie/${file}.webp`} alt="" width={128} height={128} decoding="async" />
    </span>
  );
}
