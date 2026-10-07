import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mclavis.carecam',
  appName: '케어캠',
  webDir: 'dist',
  android: {
    // 녹화 영상은 앱 전용 폴더에만 저장하고, 외부로 보내지 않는다.
    allowMixedContent: false,
  },
  ios: {
    contentInset: 'always',
  },
};

export default config;
