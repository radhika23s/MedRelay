import "./globals.css";
export const metadata = {
  title: "MedRelay · Equipment sharing in Pune",
  description:
    "Find, lend, rent and donate mobility equipment in Pune.",
  icons: { icon: "/favicon.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
