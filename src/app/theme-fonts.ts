import { Bricolage_Grotesque, Fraunces, Nunito, Outfit, Playfair_Display, Space_Grotesk } from "next/font/google";

/**
 * Fonts a merchant can pick in the theme (names in FONT_STACKS, lib/pages/theme-shared.ts). Self-hosted by next/font.
 * Not preloaded: the browser downloads one only when the chosen theme uses it, so unused fonts cost shoppers nothing.
 */
const fraunces = Fraunces({ variable: "--font-fraunces", preload: false });
const playfair = Playfair_Display({ variable: "--font-playfair", preload: false });
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", preload: false });
const space = Space_Grotesk({ variable: "--font-space", preload: false });
const outfit = Outfit({ variable: "--font-outfit", preload: false });
const nunito = Nunito({ variable: "--font-nunito", preload: false });

export const themeFontVariables = [fraunces, playfair, bricolage, space, outfit, nunito].map((f) => f.variable).join(" ");
