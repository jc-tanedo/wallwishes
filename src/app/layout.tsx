import type { Metadata } from 'next';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import 'roboto-fontface/css/roboto/roboto-fontface.css';
import './globals.css';
import { AppThemeProvider } from '@/components/AppThemeProvider';

export const metadata: Metadata = {
  title: 'WallWishes — Interactive Pledge Wall',
  description:
    'Interactive touchscreen pledge kiosk, real-time big-screen showcase wall, and event admin console.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <AppThemeProvider>{children}</AppThemeProvider>
      </body>
    </html>
  );
}
