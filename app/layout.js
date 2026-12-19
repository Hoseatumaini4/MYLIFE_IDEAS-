import './globals.css';
export const metadata = { title: 'MyLifeSeen', description: 'Your life, remembered in time.', manifest: '/manifest.json', icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' }, appleWebApp: { capable: true, title: 'MyLifeSeen', statusBarStyle: 'black-translucent' } };
export const viewport = { themeColor: '#1a2342', width: 'device-width', initialScale: 1 };
export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "try{var p=JSON.parse(localStorage.getItem('prefs')||'{}'),d=document.documentElement;d.dataset.font=p.font||'classic';d.dataset.size=p.size||'m';if(p.ui)d.lang=p.ui}catch(e){}" }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Inter:wght@400;500;600&family=Lora:ital,wght@0,400;0,500;1,400&family=Atkinson+Hyperlegible:wght@400;700&family=Playfair+Display:wght@500;600;700&family=Merriweather:wght@400;700&family=Nunito:wght@400;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
