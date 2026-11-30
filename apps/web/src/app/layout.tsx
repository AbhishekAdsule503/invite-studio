import type { Metadata, Viewport } from 'next';
import { Inter, Plus_Jakarta_Sans, Cormorant_Garamond } from 'next/font/google';
import './globals.css';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { AuthProvider } from '@/features/auth/AuthContext';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
});

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  variable: '--font-serif',
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#380C19',
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://asocialtoolkit.com'),
  title: 'A Social Toolkit | Your All-in-One Social Management Platform',
  description:
    'A Social Toolkit is your all-in-one social management platform. Manage reusable guest lists, organize family relationships, dispatch personalized WhatsApp invitations, and track real-time RSVPs with guaranteed headcount privacy.',
  applicationName: 'A Social Toolkit',
  manifest: '/site.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon.png', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: 'A Social Toolkit | Your All-in-One Social Management Platform',
    description:
      'Manage reusable guest lists, organize relationships, dispatch personalized WhatsApp invitations, and track real-time RSVPs from one unified platform.',
    siteName: 'A Social Toolkit',
    type: 'website',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'A Social Toolkit',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'A Social Toolkit | Your All-in-One Social Management Platform',
    description:
      'Manage reusable guest lists, organize relationships, dispatch personalized WhatsApp invitations, and track real-time RSVPs from one unified platform.',
    images: ['/og-image.png'],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${plusJakarta.variable} ${cormorant.variable} scroll-smooth overflow-x-hidden`}>
      <body className="min-h-screen bg-surface-ivory text-charcoal-900 antialiased flex flex-col justify-between selection:bg-brand-100 selection:text-brand-900 overflow-x-hidden">
        <AuthProvider>
          <Navbar />
          <main className="flex-1 flex flex-col">{children}</main>
          <Footer />
        </AuthProvider>
      </body>
    </html>
  );
}
