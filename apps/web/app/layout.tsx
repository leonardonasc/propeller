import type { Metadata, Viewport } from "next";
import { QueryProvider } from "../components/query-provider";
import { fontVariables } from "./typography";
import "./globals.css";
import "./theme-palettes.css";

export const metadata: Metadata = {
  title: { default: "Propeller | Organize projetos e tarefas", template: "%s | Propeller" },
  description: "Organize projetos, tarefas e rotina em um só lugar. Transforme ideias em progresso com o Propeller.",
};

export const viewport: Viewport = { viewportFit: "cover" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try { if (window.localStorage.getItem("propeller.sidebar.collapsed") === "true") { var sidebarStyle = document.createElement("style"); sidebarStyle.id = "propeller-sidebar-bootstrap"; sidebarStyle.textContent = "@media (min-width:768px){#main-app>aside{width:3.5rem!important;padding-left:0!important;padding-right:0!important}#main-app>aside>nav p,#main-app>aside span{display:none!important}}"; document.head.appendChild(sidebarStyle); } } catch {}` }} />
      </head>
      <body className={fontVariables}>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
