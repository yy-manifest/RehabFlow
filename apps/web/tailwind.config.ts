import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: [
    './src/**/*.{ts,tsx}',
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // RehabFlow brand palette
        brand: {
          50: '#eef7ff',
          100: '#d9edff',
          200: '#bcdfff',
          300: '#8eccff',
          400: '#58b0ff',
          500: '#3290ff',
          600: '#1c71f5',
          700: '#145be1',
          800: '#174ab6',
          900: '#19418f',
        },
        // Clinical priority colors
        clinical: {
          ok: '#22c55e',        // Green
          reminder: '#3b82f6',  // Blue
          due: '#eab308',       // Yellow
          overdue: '#f97316',   // Orange
          critical: '#ef4444',  // Red
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
