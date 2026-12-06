import Image from 'next/image';
import Link from 'next/link';

interface CircularPageHeaderProps {
  title: string;
  description: string;
}

export default function CircularPageHeader({ title, description }: CircularPageHeaderProps) {
  return (
    <header className="relative isolate overflow-hidden border-b border-[#25445b] bg-[#071b2b]">
      <div className="mx-auto flex min-h-56 w-full max-w-6xl flex-col items-start justify-center gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-12">
        <div className="flex items-center gap-6 sm:gap-8">
          <Image
            src="/logo-compact.png"
            alt="CSE Society IERT logo"
            width={302}
            height={317}
            className="size-24 shrink-0 object-contain drop-shadow-lg sm:size-32"
            priority
          />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200 sm:text-sm">CSE Society · IERT Prayagraj</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">{title}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300 sm:text-base">{description}</p>
          </div>
        </div>
        <Link
          href="/certificates"
          className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-sky-300/40 bg-sky-300/10 px-4 py-2.5 text-sm font-semibold text-sky-100 transition hover:border-sky-200/70 hover:bg-sky-300/20"
        >
          Verify a certificate <span aria-hidden="true">→</span>
        </Link>
      </div>
      <div aria-hidden="true" className="h-px bg-[#25445b]" />
    </header>
  );
}
