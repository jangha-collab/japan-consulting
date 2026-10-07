/** 오른쪽 하단 글씨 크기 조절 버튼. 설정은 이 기기에만 저장된다. */
const STEPS = [90, 100, 115, 130, 150];
const KEY = 'carecam.fontScale';

function load(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    return STEPS.includes(v) ? v : 100;
  } catch {
    return 100;
  }
}

function apply(pct: number): void {
  document.documentElement.style.fontSize = `${pct}%`;
  try {
    localStorage.setItem(KEY, String(pct));
  } catch {
    /* 저장 불가 무시 */
  }
}

export function mountFontSizeControl(): void {
  let pct = load();
  apply(pct);

  const root = document.createElement('div');
  root.className = 'font-ctl';
  root.innerHTML = `
    <div class="font-panel" id="fontPanel" role="group" aria-label="글씨 크기" hidden>
      <button type="button" id="fontDown" aria-label="글씨 작게">가−</button>
      <output id="fontValue" aria-live="polite"></output>
      <button type="button" id="fontUp" aria-label="글씨 크게">가+</button>
    </div>
    <button type="button" class="font-fab" id="fontFab" aria-expanded="false" aria-controls="fontPanel" aria-label="글씨 크기 변경">가<small>가</small></button>
  `;
  document.body.append(root);
  const panel = root.querySelector<HTMLElement>('#fontPanel')!;
  const fab = root.querySelector<HTMLButtonElement>('#fontFab')!;
  const value = root.querySelector<HTMLOutputElement>('#fontValue')!;
  const down = root.querySelector<HTMLButtonElement>('#fontDown')!;
  const up = root.querySelector<HTMLButtonElement>('#fontUp')!;

  const render = () => {
    value.textContent = `${pct}%`;
    down.disabled = pct === STEPS[0];
    up.disabled = pct === STEPS[STEPS.length - 1];
  };
  const step = (dir: 1 | -1) => {
    const i = STEPS.indexOf(pct) + dir;
    if (i < 0 || i >= STEPS.length) return;
    pct = STEPS[i];
    apply(pct);
    render();
  };

  fab.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    fab.setAttribute('aria-expanded', String(!panel.hidden));
  });
  down.addEventListener('click', () => step(-1));
  up.addEventListener('click', () => step(1));
  document.addEventListener('click', (e) => {
    if (!panel.hidden && !root.contains(e.target as Node)) {
      panel.hidden = true;
      fab.setAttribute('aria-expanded', 'false');
    }
  });
  render();
}
