import { redirect } from 'next/navigation';
// The Time view now lives on the main page (app/TimeView.js).
export default function Time() { redirect('/'); }
