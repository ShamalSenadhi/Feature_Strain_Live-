import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Live strain monitor", description: "Real-time blink, head pose and heart-rate features with CSV export" };
export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="en"><body>{children}</body></html>; }
