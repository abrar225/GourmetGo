import forms from '@tailwindcss/forms';
import containerQueries from '@tailwindcss/container-queries';

/** @type {import('tailwindcss').Config} */
const config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        "on-primary-fixed": "#390c00",
        "secondary-fixed-dim": "#c6c4dc",
        "outline-variant": "#e1bfb5",
        "on-surface": "#261814",
        "primary-container": "#ff6b35",
        "on-surface-variant": "#594139",
        "on-error": "#ffffff",
        "tertiary": "#006a62",
        "on-tertiary-container": "#003834",
        "on-primary-fixed-variant": "#832600",
        "tertiary-fixed": "#70f8e8",
        "surface-container-lowest": "#ffffff",
        "outline": "#8d7168",
        "on-tertiary-fixed-variant": "#005049",
        "inverse-surface": "#3c2d28",
        "tertiary-container": "#00ac9f",
        "on-secondary-fixed": "#1a1a2c",
        "primary-fixed": "#ffdbd0",
        "surface-container-high": "#fde3db",
        "error-container": "#ffdad6",
        "secondary-fixed": "#e2e0f9",
        "on-primary-container": "#5f1900",
        "secondary": "#5d5c71",
        "on-primary": "#ffffff",
        "on-error-container": "#93000a",
        "surface-bright": "#fff8f6",
        "error": "#ba1a1a",
        "tertiary-fixed-dim": "#4fdbcc",
        "on-secondary-fixed-variant": "#454559",
        "on-tertiary-fixed": "#00201d",
        "primary": "#ab3500",
        "surface-variant": "#f7ddd5",
        "on-background": "#261814",
        "surface-container": "#ffe9e3",
        "on-secondary": "#ffffff",
        "surface": "#fff8f6",
        "primary-fixed-dim": "#ffb59d",
        "surface-dim": "#eed5cd",
        "inverse-on-surface": "#ffede8",
        "surface-container-highest": "#f7ddd5",
        "surface-tint": "#ab3500",
        "surface-container-low": "#fff1ed",
        "secondary-container": "#e0ddf6",
        "on-tertiary": "#ffffff",
        "on-secondary-container": "#616176",
        "background": "#fff8f6",
        "inverse-primary": "#ffb59d"
      },
      borderRadius: {
        "DEFAULT": "0.25rem",
        "lg": "0.5rem",
        "xl": "0.75rem",
        "full": "9999px",
        "card": "24px",
        "button": "16px"
      },
      spacing: {
        "container-max": "1200px",
        "md": "16px",
        "sm": "8px",
        "xs": "4px",
        "xxxl": "64px",
        "gutter": "24px",
        "lg": "24px",
        "xxl": "48px",
        "xl": "32px",
        "base": "4px"
      },
      fontFamily: {
        "display-lg": ["Playfair Display"],
        "label-caps": ["DM Mono"],
        "headline-sm": ["Playfair Display"],
        "data-mono": ["DM Mono"],
        "display-lg-mobile": ["Playfair Display"],
        "body-sm": ["DM Sans"],
        "body-lg": ["DM Sans"],
        "headline-md": ["Playfair Display"],
        "body-md": ["DM Sans"]
      },
      fontSize: {
        "display-lg": ["48px", { "lineHeight": "56px", "letterSpacing": "-0.02em", "fontWeight": "700" }],
        "label-caps": ["12px", { "lineHeight": "16px", "letterSpacing": "0.05em", "fontWeight": "500" }],
        "headline-sm": ["24px", { "lineHeight": "32px", "fontWeight": "600" }],
        "data-mono": ["14px", { "lineHeight": "20px", "fontWeight": "400" }],
        "display-lg-mobile": ["36px", { "lineHeight": "44px", "letterSpacing": "-0.02em", "fontWeight": "700" }],
        "body-sm": ["14px", { "lineHeight": "20px", "fontWeight": "400" }],
        "body-lg": ["18px", { "lineHeight": "28px", "fontWeight": "400" }],
        "headline-md": ["32px", { "lineHeight": "40px", "fontWeight": "600" }],
        "body-md": ["16px", { "lineHeight": "24px", "fontWeight": "400" }]
      },
      boxShadow: {
        "tier1": "0 4px 20px rgba(0,0,0,0.08)",
        "tier2": "0 12px 32px rgba(0,0,0,0.12)"
      }
    }
  },
  plugins: [
    forms,
    containerQueries
  ],
};

export default config;
