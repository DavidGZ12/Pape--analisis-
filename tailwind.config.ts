import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: { extend: { colors: { forest: "#142B24", jade: "#247A57", gold: "#D4BD82", ivory: "#F7F8F4", graphite: "#202824" }, fontFamily: { sans: ["Inter", "sans-serif"], display: ["Manrope", "sans-serif"] } } },
  plugins: []
};
export default config;
