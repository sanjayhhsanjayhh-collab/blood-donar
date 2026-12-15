import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        crimson: {
          50: '#FFF1F2',
          100: '#FFE4E6',
          200: '#FECDD3',
          300: '#FDA4AF',
          500: '#E11D48',
          600: '#BE123C',
          700: '#9F1239',
          800: '#881337',
          900: '#6B0F2B',
        },
        background: '#FFFFFF',
        surface: '#F9FAFB',
        border: '#E5E7EB',
        foreground: '#111827',
        muted: '#6B7280',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(17, 24, 39, 0.05), 0 1px 2px rgba(17, 24, 39, 0.03)',
        elevated: '0 10px 25px -5px rgba(159, 18, 57, 0.08), 0 4px 10px -6px rgba(17, 24, 39, 0.06)',
      },
    },
  },
  plugins: [],
};

export default config;
