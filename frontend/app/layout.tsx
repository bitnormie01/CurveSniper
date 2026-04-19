import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'CurveSniper',
  description: 'Autonomous Four.meme graduation sniper on BNB Chain',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-mono text-sm">{children}</body>
    </html>
  );
}
