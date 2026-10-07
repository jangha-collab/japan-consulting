import { App } from '@capacitor/app';
import { toast } from '../util';

/** 두 번째 뒤로가기를 이 시간 안에 눌러야 앱이 종료된다. */
export const EXIT_WINDOW_MS = 2000;

/**
 * 뒤로가기 동작을 정한다(순수 함수, 테스트용으로 분리).
 * - 첫 탭(녹화)이 아니면 녹화 탭으로 돌아간다.
 * - 녹화 탭에서 처음 누르면 안내만 하고, 2초 안에 한 번 더 누르면 종료한다.
 */
export function decideBack(route: string, lastPressAt: number, now: number): 'home' | 'warn' | 'exit' {
  if (route !== '') return 'home';
  return now - lastPressAt <= EXIT_WINDOW_MS ? 'exit' : 'warn';
}

/** 안드로이드 뒤로가기(취소) 버튼: 두 번 누르면 앱 종료. 녹화 중이면 녹화는 알림창에서 계속된다. */
export function installBackButton(isRecording: () => boolean): void {
  let lastPressAt = 0;
  void App.addListener('backButton', () => {
    const route = location.hash.replace(/^#\/?/, '');
    const action = decideBack(route, lastPressAt, Date.now());
    if (action === 'home') {
      location.hash = '#/';
      return;
    }
    if (action === 'warn') {
      lastPressAt = Date.now();
      toast(
        isRecording()
          ? '한 번 더 누르면 앱이 닫힙니다. 녹화는 계속됩니다.'
          : '한 번 더 누르면 앱이 종료됩니다.',
      );
      return;
    }
    void App.exitApp();
  });
}
