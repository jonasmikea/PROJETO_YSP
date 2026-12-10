/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#0C0C0F',
        surface1: '#15151A',
        surface2: '#1F1F27',
        surface3: '#2A2A35',
        borderYsp: '#2A2A36',
        crimson: '#FF3B5C',
        crimsonContainer: '#42121D',
        amberYsp: '#FFB020',
        amberContainer: '#3A290D',
        emeraldYsp: '#22C55E',
        emeraldContainer: '#0E2F1B',
        textPrimary: '#F5F5F7',
        textSecondary: '#A1A1AA',
        textMuted: '#71717A'
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Inter"', 'system-ui', '-apple-system', 'sans-serif']
      }
    }
  },
  plugins: []
};
