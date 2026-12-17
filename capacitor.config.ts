import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.deaddinner.game',
  appName: 'Dead Dinner',
  webDir: 'dist',
  backgroundColor: '#1B1533',
  android: {
    backgroundColor: '#1B1533',
    allowMixedContent: false,
    captureInput: true,
  },
  plugins: {
    SystemBars: {
      // The game is a full-screen landscape canvas; the 16:9 canvas letterboxes
      // inside 20:9 screens, so the camera cutout falls in the letterbox bars.
      insetsHandling: 'disable',
      hidden: true,
      style: 'DARK',
    },
  },
};

export default config;
