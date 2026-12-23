import "./globals.css";
export const metadata = { title: "Next Stop SG editor", robots: { index: false } };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en-SG"><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;600;700&family=Nunito:wght@900&display=swap" /></head><body>{children}</body></html>;
}
