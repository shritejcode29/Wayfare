import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Work Sans', 'system-ui', '-apple-system', 'sans-serif'],
        cabin: ['Cabin', 'Work Sans', 'system-ui', 'sans-serif'],
        display: ['Fredoka', 'Cabin', 'system-ui', 'sans-serif'],
      },
      colors: {
        wayfare: {
          bg: '#FAF7F0',
          surface: '#FFFEFA',
          mintSoft: '#F3E8D2',
          mintLight: '#F1EBDD',
          mintBorder: '#E7E5E4',
          text: '#1A2E05',
          textSecondary: '#53604A',
          teal: '#C2410C',
          greenAccent: '#4D7C0F',
          border: '#E7E5E4',
          borderSubtle: '#EEEAE2',
          amberBg: '#FDE9C8',
          amberText: '#7A3E06',
        },
        mode: {
          trainBg: '#DCEFEA',
          trainText: '#0B544F',
          metroBg: '#E3E8FB',
          metroText: '#2B3A8C',
          cabBg: '#FDE9C8',
          cabText: '#7A3E06',
          busBg: '#F7DDE6',
          busText: '#8A1F4A',
          walkBg: '#EDEDED',
          walkText: '#333333',
        },
      },
      borderRadius: {
        card: '16px',
        input: '10px',
      },
      minHeight: {
        touch: '44px',
      },
      minWidth: {
        touch: '44px',
      },
    },
  },
  plugins: [],
};

export default config;
