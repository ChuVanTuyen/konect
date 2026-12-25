import type { ReactNode } from "react";
import "./style.css";
export const metadata = {
  title: "Konect Blog",
  description: "Stories from the Konect community",
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
