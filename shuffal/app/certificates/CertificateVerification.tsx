'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import MemberAvatar from '@/components/MemberAvatar';
import CircularPageHeader from '@/components/CircularPageHeader';

type SocietyProfile = {
  name: string;
  branch: string;
  year: number | null;
  societyId: string;
  aktuRollNumber: string | null;
  role: string;
  profileImage: string | null;
  idCardUrl: string | null;
};

type IssuedCertificate = {
  certificateId: string;
  recipientName: string;
  participantType: string;
  branchYear: string | null;
  issueDate: string;
  certificateUrl: string;
  societyProfile: SocietyProfile | null;
};

type LookupResponse = {
  certificate?: IssuedCertificate;
  error?: string;
};

type LookupState = {
  status: 'idle' | 'loading' | 'verified' | 'not-found' | 'error';
  certificate?: IssuedCertificate;
  error?: string;
};

async function lookupIssuedCertificate(certificateId: string, signal?: AbortSignal): Promise<LookupState> {
  const response = await fetch(`/api/public/certificates/${encodeURIComponent(certificateId)}`, {
    cache: 'no-store',
    signal,
  });
  const body = await response.json() as LookupResponse;

  if (response.status === 404) {
    return { status: 'not-found', error: 'No issued certificate matches this ID.' };
  }
  if (!response.ok || !body.certificate) {
    throw new Error(body.error || 'Could not verify this certificate.');
  }

  return { status: 'verified', certificate: body.certificate };
}

function getDrivePreviewUrl(certificateUrl: string) {
  try {
    const url = new URL(certificateUrl);
    const match = url.pathname.match(/^\/file\/d\/([^/]+)\/view$/);
    if (url.origin !== 'https://drive.google.com' || !match) return null;
    return `https://drive.google.com/file/d/${encodeURIComponent(match[1])}/preview`;
  } catch {
    return null;
  }
}

function formatIssueDate(issueDate: string) {
  const date = new Date(`${issueDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return issueDate;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export default function CertificateVerification({ initialId = '' }: { initialId?: string }) {
  const router = useRouter();
  const [certificateId, setCertificateId] = useState(initialId);
  const [lookup, setLookup] = useState<LookupState>(() => {
    const normalizedId = initialId.trim().toUpperCase();
    if (!normalizedId) return { status: 'idle' };
    if (!/^IERT-CSE-\d{5}$/.test(normalizedId)) {
      return { status: 'error', error: 'Enter a certificate ID in the format IERT-CSE-12345.' };
    }
    return { status: 'loading' };
  });
  const isDirectLink = Boolean(initialId.trim());

  useEffect(() => {
    const normalizedId = initialId.trim().toUpperCase();
    if (!/^IERT-CSE-\d{5}$/.test(normalizedId)) return;

    const controller = new AbortController();
    lookupIssuedCertificate(normalizedId, controller.signal)
      .then(setLookup)
      .catch((lookupError: unknown) => {
        if (lookupError instanceof Error && lookupError.name === 'AbortError') return;
        setLookup({
          status: 'error',
          error: lookupError instanceof Error ? lookupError.message : 'Could not verify this certificate.',
        });
      });

    return () => controller.abort();
  }, [initialId]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedId = certificateId.trim().toUpperCase();
    if (!/^IERT-CSE-\d{5}$/.test(normalizedId)) {
      setLookup({ status: 'error', error: 'Enter a certificate ID in the format IERT-CSE-12345.' });
      return;
    }

    setCertificateId(normalizedId);
    if (isDirectLink && normalizedId !== initialId.trim().toUpperCase()) {
      router.push(`/certificates/${encodeURIComponent(normalizedId)}`);
      return;
    }

    setLookup({ status: 'loading' });
    try {
      setLookup(await lookupIssuedCertificate(normalizedId));
    } catch (lookupError: unknown) {
      setLookup({
        status: 'error',
        error: lookupError instanceof Error ? lookupError.message : 'Could not verify this certificate.',
      });
    }
  };

  const certificate = lookup.certificate ?? null;
  const error = lookup.error ?? '';
  const isLoading = lookup.status === 'loading';
  const previewUrl = certificate ? getDrivePreviewUrl(certificate.certificateUrl) : null;
  const member = certificate?.societyProfile;
  const displayRole = member?.role
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

  return (
    <main className="min-h-screen w-full flex-1 bg-[#0b2740]">
      <CircularPageHeader
        title="Certificate Verification"
        description="Verify an issued CSE Society certificate by entering its ID or scanning its QR code."
      />

      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
        <form
          onSubmit={handleSubmit}
          className="mx-auto flex max-w-3xl flex-col gap-3 rounded-2xl border border-[#25445b] bg-[#071b2b] p-5 shadow-xl sm:flex-row sm:p-6"
        >
          <label className="sr-only" htmlFor="certificate-id">Certificate ID</label>
          <input
            id="certificate-id"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={certificateId}
            onChange={(event) => setCertificateId(event.target.value.toUpperCase())}
            placeholder="IERT-CSE-XXXXX"
            className="min-w-0 flex-1 rounded-xl border border-[#36556b] bg-[#0b2740] px-4 py-3 text-white outline-none transition placeholder:text-slate-400 focus:border-sky-300 focus:ring-2 focus:ring-sky-300/20"
          />
          <button
            type="submit"
            disabled={isLoading}
            className="rounded-xl bg-sky-500 px-6 py-3 font-semibold text-[#071b2b] transition hover:bg-sky-300 disabled:cursor-wait disabled:opacity-60"
          >
            {isLoading ? 'Checking...' : 'Verify certificate'}
          </button>
        </form>

        {error && (
          <div
            role="alert"
            className="mx-auto mt-6 max-w-3xl rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200"
          >
            {error}
          </div>
        )}

        {certificate && isDirectLink && (
          <section aria-label="Issued certificate preview" className="mx-auto mt-8 max-w-5xl overflow-hidden rounded-2xl border border-[#36556b] bg-[#071b2b] shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#25445b] px-5 py-4 sm:px-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-200">Issued document</p>
                <h2 className="mt-1 text-lg font-semibold text-white">{certificate.recipientName}</h2>
              </div>
              <a
                href={certificate.certificateUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex rounded-lg border border-sky-300/40 bg-sky-300/10 px-4 py-2 text-sm font-semibold text-sky-100 transition hover:bg-sky-300/20"
              >
                Open full certificate
              </a>
            </div>
            {previewUrl ? (
              <div className="bg-[#0b2740] p-3 sm:p-5">
                <iframe
                  title={`Issued certificate for ${certificate.recipientName}`}
                  src={previewUrl}
                  loading="eager"
                  referrerPolicy="no-referrer"
                  className="h-[80vh] min-h-[640px] max-h-[1200px] w-full rounded-lg border border-[#36556b] bg-white"
                />
              </div>
            ) : (
              <p className="p-6 text-sm leading-6 text-slate-300">
                The certificate preview is unavailable here. Use “Open full certificate” to view the issued document.
              </p>
            )}
          </section>
        )}

        {certificate && (
          <section
            aria-live="polite"
            className="mx-auto mt-8 max-w-3xl overflow-hidden rounded-2xl border border-emerald-500/40 bg-[#071b2b] shadow-xl"
          >
            <div className="border-b border-[#25445b] p-6">
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-300">Certificate verified</p>
              <h2 className="mt-3 text-2xl font-bold text-white">{certificate.recipientName}</h2>
              <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-slate-400">Certificate ID</dt>
                  <dd className="mt-1 font-mono font-semibold text-white">{certificate.certificateId}</dd>
                </div>
                <div>
                  <dt className="text-slate-400">Participant type</dt>
                  <dd className="mt-1 font-medium text-white">{certificate.participantType}</dd>
                </div>
                <div>
                  <dt className="text-slate-400">Issued date</dt>
                  <dd className="mt-1 font-medium text-white">{formatIssueDate(certificate.issueDate)}</dd>
                </div>
                {certificate.branchYear && (
                  <div>
                    <dt className="text-slate-400">Branch / year</dt>
                    <dd className="mt-1 font-medium text-white">{certificate.branchYear}</dd>
                  </div>
                )}
              </dl>
            </div>
          </section>
        )}

        {member && (
          <section
            aria-label="Verified society member details"
            className="mx-auto mt-6 max-w-3xl rounded-2xl border border-[#25445b] bg-[#071b2b] p-5 shadow-xl sm:p-6"
          >
            <div className="flex items-center gap-4">
              <MemberAvatar
                name={member.name}
                profileImage={member.profileImage}
                alt={`${member.name} profile photograph`}
                className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-sky-300/40 bg-sky-500/15 text-xl font-semibold text-sky-100"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-200">Verified Society Member</p>
                <h2 className="mt-1 truncate text-xl font-bold text-white">{member.name}</h2>
                <p className="mt-1 text-sm text-slate-400">{displayRole}</p>
              </div>
            </div>

            <dl className="mt-6 grid gap-4 border-t border-[#25445b] pt-5 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-slate-400">Branch / year</dt>
                <dd className="mt-1 font-medium text-white">
                  {member.branch}{member.year ? ` / Year ${member.year}` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Society ID</dt>
                <dd className="mt-1 font-mono font-semibold text-white">{member.societyId}</dd>
              </div>
              {member.aktuRollNumber && (
                <div>
                  <dt className="text-slate-400">AKTU roll number</dt>
                  <dd className="mt-1 font-mono font-medium text-white">{member.aktuRollNumber}</dd>
                </div>
              )}
              {displayRole && (
                <div>
                  <dt className="text-slate-400">Role</dt>
                  <dd className="mt-1 font-medium text-white">{displayRole}</dd>
                </div>
              )}
            </dl>

            {member.idCardUrl && (
              <a
                href={member.idCardUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex rounded-lg border border-[#36556b] px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-sky-300/60 hover:bg-sky-500/10"
              >
                Open Society ID card
              </a>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
