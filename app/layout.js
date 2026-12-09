import './globals.css';
export const metadata = { title: 'MyLifeSeen', description: 'Write or speak ideas, stories and lessons. Works offline.', manifest: '/manifest.json' };
export const viewport = { themeColor: '#234b7c', width: 'device-width', initialScale: 1 };
export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
