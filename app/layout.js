import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "sonner";



export const metadata = {
  title: "Snapprice",
  description: "",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Toaster className="fixed top-4 right-4" richColors/>
      </body>
    </html>
  );
}
