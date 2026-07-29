import "./globals.css";

export const metadata = {
  title: "🧠 OS Otak: RAM Manager",
  description: "Sistem Pencegah Shiny Object Syndrome & Spaced Retention Engine",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
