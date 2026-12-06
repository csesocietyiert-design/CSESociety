import type { Metadata } from 'next';
import CertificateVerification from './CertificateVerification';

export const metadata: Metadata = {
  title: 'Certificate Verification | CSE Society IERT',
  description: 'Verify certificates issued by the CSE Society at IERT Prayagraj.',
};

export default function CertificatesVerificationPage() {
  return <CertificateVerification />;
}
