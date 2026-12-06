import type { Metadata } from 'next';
import CertificateVerification from '../CertificateVerification';

export const metadata: Metadata = {
  title: 'Certificate Verification | CSE Society IERT',
  description: 'Verify a certificate issued by the CSE Society at IERT Prayagraj.',
};

export default async function CertificateVerificationByIdPage({
  params,
}: {
  params: Promise<{ certificateId: string }>;
}) {
  const { certificateId } = await params;
  return <CertificateVerification key={certificateId} initialId={certificateId} />;
}
