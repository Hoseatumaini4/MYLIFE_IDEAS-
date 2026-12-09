import './globals.css';
export const metadata = { title: 'Idea Journal', description: 'Write or speak ideas, stories and lessons. Works offline.', manifest: '/manifest.json' };
export const viewport = { themeColor: '#1d3b36', width: 'device-width', initialScale: 1 };
export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
