import localFont from "next/font/local";

export const displayFont = localFont({
  src: "./fonts/GeistVF.woff",
  display: "swap",
  variable: "--font-geist",
  weight: "100 900",
});

export const monoFont = localFont({
  src: "./fonts/GeistMonoVF.woff",
  display: "swap",
  variable: "--font-geist-mono",
  weight: "100 900",
});

export const fontVariables = `${displayFont.variable} ${monoFont.variable}`;
