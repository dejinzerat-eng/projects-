'use client';
import { MessageCircleQuestion } from 'lucide-react';
import { openSupport } from './support-button';

/** Tlačítko / odkaz, který otevře okno Podpora (patička, Kontakt, Nápověda, Moje dotazy). */
export function OpenSupportButton({ className = 'btn btn-primary', label = 'Napsat na podporu', icon = true }: { className?: string; label?: string; icon?: boolean }) {
  return <button type="button" onClick={openSupport} className={className}>{icon && <MessageCircleQuestion className="size-5" aria-hidden />}{label}</button>;
}
