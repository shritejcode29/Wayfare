import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        wayfare: {
          bg: '#F4FAF7',
          surface: '#FFFFFF',
          mintSoft: '#EAF6F0',
          mintLight: '#DCEFEA',
          mintBorder: '#BFE3D5',
          text: '#1B1F23',
          textSecondary: '#4B5563',
          teal: '#0F766E',
          greenAccent: '#148A72',
          border: '#C9CED6',
          borderSubtle: '#E5E7EB',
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
