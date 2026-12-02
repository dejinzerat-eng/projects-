import Link from 'next/link';
import { Heart, MessageCircle, Plus, Shield, User } from 'lucide-react';
import type { ActiveSeason } from '@dej/shared';
import type { Me } from '@/lib/api';
import { Logo } from './logo';
import { HeaderSearch } from './header-search';
import { UnreadBadge } from './unread-badge';
import { UserMenu } from './user-menu';

/** `season` = sváteční vzhled (barevná linka pod hlavičkou, volitelně ozdoba loga), docs/SVATECNI-VZHLED.md */
export function Header({ me, season }: { me: Me | null; season?: ActiveSeason | null }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur-md">
      <div className="container-x flex h-16 items-center gap-3 md:gap-6">
        <Logo season={season?.logo ? season.id : null} />
        <HeaderSearch />
        <nav className="ml-auto flex items-center gap-1" aria-label="Hlavní">
          {me && me.role !== 'USER' && <Link href="/admin" className="btn btn-ghost btn-sm hidden lg:inline-flex"><Shield className="size-4" />Administrace</Link>}
          <Link href="/muj-ucet/oblibene" className="btn btn-ghost btn-sm hidden md:inline-flex" aria-label="Oblíbené"><Heart className="size-[18px]" /></Link>
          <Link href="/zpravy" className="btn btn-ghost btn-sm relative hidden md:inline-flex" aria-label="Zprávy">
            <MessageCircle className="size-[18px]" />
            {me && <UnreadBadge initial={{ messages: me.unreadMessages, notifications: me.unreadNotifications }} kind="messages" className="absolute right-1 top-1 grid min-w-4 h-4 place-items-center rounded-full bg-brand px-1 text-[10px] font-bold text-white" />}
          </Link>
          {me ? <UserMenu me={me} /> : <Link href="/prihlaseni" className="btn btn-ghost btn-sm"><User className="size-[18px]" /><span className="hidden sm:inline">Přihlásit</span></Link>}
          <Link href="/pridat" className="btn btn-primary btn-sm ml-1 hidden sm:inline-flex"><Plus className="size-4" strokeWidth={2.5} />Přidat inzerát</Link>
        </nav>
      </div>
      <HeaderSearch mobile />
      {/* Tenká sváteční linka místo spodního okraje hlavičky (nezabírá místo) */}
      {season && <div className="season-line" aria-hidden />}
    </header>
  );
}
