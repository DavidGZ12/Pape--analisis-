import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Papelería Leon Bauer | Administración",
  description: "Punto de venta y administración para Papelería Leon Bauer"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es"><body>{children}</body></html>;
}
