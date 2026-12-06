'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import MemberAvatar from '@/components/MemberAvatar';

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

export default function CertificateVerification({ initialId = '' }: { initialId?: string }) {
  const router = useRouter();
  const [certificateId, setCertificateId] = useState(initialId);
  const [lookup, setLookup] = useState<LookupState>(
    initialId.trim() ? { status: 'loading' } : { status: 'idle' }
  );

  useEffect(() => {
    const normalizedId = initialId.trim().toUpperCase();
    if (!normalizedId) return;

    const controller = new AbortController();

    fetch(`/api/public/certificates/${encodeURIComponent(normalizedId)}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = await response.json() as LookupResponse;
        if (response.status === 404) {
          setLookup({ status: 'not-found', error: 'No issued certificate matches this ID.' });
          return;
        }
        if (!response.ok || !body.certificate) {
          throw new Error(body.error || 'Could not verify this certificate.');
        }
        setLookup({ status: 'verified', certificate: body.certificate });
      })
      .catch((lookupError: unknown) => {
        if (lookupError instanceof Error && lookupError.name === 'AbortError') return;
        setLookup({
          status: 'error',
          error: lookupError instanceof Error ? lookupError.message : 'Could not verify this certificate.',
        });
      });

    return () => controller.abort();
  }, [initialId]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedId = certificateId.trim().toUpperCase();
    if (!/^IERT-CSE-\d{5}$/.test(normalizedId)) {
      setLookup({ status: 'error', error: 'Enter a certificate ID in the format IERT-CSE-12345.' });
      return;
    }
    router.push(`/certificates/${encodeURIComponent(normalizedId)}`);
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
    <main className="min-h-screen px-4 py-16 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <div className="mb-10 text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-blue-300">CSE Society - IERT</p>
          <h1 className="mt-3 text-3xl font-bold text-white sm:text-4xl">Certificate Verification</h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-300">
            Enter the certificate ID or scan its QR code to verify an issued certificate.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3 rounded-2xl border border-slate-700 bg-slate-900/80 p-5 shadow-xl sm:flex-row">
          <label className="sr-only" htmlFor="certificate-id">Certificate ID</label>
          <input
            id="certificate-id"
            autoComplete="off"
            spellCheck={false}
            value={certificateId}
            onChange={(event) => setCertificateId(event.target.value)}
            placeholder="IERT-CSE-73915"
            className="min-w-0 flex-1 rounded-xl border border-slate-600 bg-slate-950 px-4 py-3 text-white outline-none transition placeholder:text-slate-500 focus:border-blue-400 focus:ring-2 focus:ring-blue-400/20"
          />
          <button
            type="submit"
            disabled={isLoading}
            className="rounded-xl bg-blue-500 px-6 py-3 font-semibold text-white transition hover:bg-blue-400 disabled:cursor-wait disabled:opacity-60"
          >
            {isLoading ? 'Checking...' : 'Verify certificate'}
          </button>
        </form>

        {error && (
          <div role="alert" className="mt-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">
            {error}
          </div>
        )}

        {certificate && (
          <section aria-live="polite" className="mt-8 overflow-hidden rounded-2xl border border-emerald-500/40 bg-slate-900/80">
            <div className="border-b border-slate-700 p-6">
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
                {certificate.branchYear && (
                  <div>
                    <dt className="text-slate-400">Branch / year</dt>
                    <dd className="mt-1 font-medium text-white">{certificate.branchYear}</dd>
                  </div>
                )}
              </dl>
            </div>

            {previewUrl && (
              <div className="border-b border-slate-700 bg-slate-950 p-3 sm:p-5">
                <iframe
                  title={`Issued certificate for ${certificate.recipientName}`}
                  src={previewUrl}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-[32rem] w-full rounded-lg border border-slate-700 bg-white"
                />
              </div>
            )}

            <div className="p-5">
              <a
                href={certificate.certificateUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex rounded-lg border border-blue-400/40 bg-blue-500/10 px-4 py-2.5 text-sm font-semibold text-blue-100 transition hover:bg-blue-500/20"
              >
                Open issued certificate
              </a>
            </div>
          </section>
        )}

        {member && (
          <section aria-label="Verified society member details" className="mt-6 rounded-2xl border border-slate-700 bg-slate-900/80 p-5 shadow-xl sm:p-6">
            <div className="flex items-center gap-4">
              <MemberAvatar
                name={member.name}
                profileImage={member.profileImage}
                alt={`${member.name} profile photograph`}
                className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-blue-300/40 bg-blue-500/15 text-xl font-semibold text-blue-100"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-300">Verified Society Member</p>
                <h2 className="mt-1 truncate text-xl font-bold text-white">{member.name}</h2>
                <p className="mt-1 text-sm text-slate-400">{displayRole}</p>
              </div>
            </div>

            <dl className="mt-6 grid gap-4 border-t border-slate-700 pt-5 text-sm sm:grid-cols-2">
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
                className="mt-5 inline-flex rounded-lg border border-slate-600 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-blue-400/60 hover:bg-blue-500/10"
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
