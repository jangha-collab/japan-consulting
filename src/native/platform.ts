import { Capacitor } from '@capacitor/core';

/** 설치형 앱(안드로이드·아이폰) 안에서 실행 중인지 */
export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

/** 화면이 꺼져도 녹화할 수 있는 플랫폼(안드로이드 앱)인지 */
export function supportsBackgroundRecording(): boolean {
  return Capacitor.getPlatform() === 'android';
}

export function isIosApp(): boolean {
  return Capacitor.getPlatform() === 'ios';
}

/** 앱 전용 폴더의 파일을 WebView 에서 재생할 수 있는 URL 로 바꾼다. */
export function fileUrl(path: string): string {
  return Capacitor.convertFileSrc(path.startsWith('file://') ? path : `file://${path}`);
}
