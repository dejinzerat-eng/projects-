import { BackButton } from './back-button';
import { Wordmark } from './logo';
/** back = kam vede tlačítko Zpět, když uživatel nepřišel z našeho webu (bez něj se Zpět neukáže). */
export function AuthShell({ title, subtitle, back, children }: { title: string; subtitle?: string; back?: string; children: React.ReactNode }) {
  return (
    <div className={`container-x flex justify-center ${back ? 'pb-10 pt-4 sm:pb-16 sm:pt-8' : 'py-10 sm:py-16'}`}>
      <div className="w-full max-w-[420px]">
        {back && <BackButton fallback={back} className="mb-3" />}
        <Wordmark className="mx-auto h-8 w-auto" title="DEJINZERAT.cz" />
        <h1 className="h-display mt-5 text-center text-3xl font-bold">{title}</h1>
        {subtitle && <p className="mt-2 text-center text-muted">{subtitle}</p>}
        <div className="card mt-8 p-6 sm:p-8">{children}</div>
      </div>
    </div>
  );
}
