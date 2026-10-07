import { getPattern } from '../patterns';
import type { EventRec, SegmentRec } from '../storage/db';
import { eventsBetween } from '../storage/eventStore';
import { expiresAt } from '../storage/retention';
import { loadSettings } from '../storage/settings';
import { deleteSegment, extensionFor, getSegmentBlob, listSegments, setProtected } from '../storage/videoStore';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { fileUrl, isNativeApp } from '../native/platform';
import { SEVERITY_LABEL, download, el, esc, fmtBytes, fmtDate, toast } from '../util';

const hm = (t: number) => new Date(t).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });

export function mountLibraryScreen(root: HTMLElement, isActive: (segmentId: string) => boolean) {
  root.innerHTML = `
    <section class="card player-card" id="playerCard" hidden>
      <video id="player" controls playsinline></video>
      <p class="muted" id="playerInfo"></p>
    </section>
    <label class="filter"><input type="checkbox" id="onlyEvents"> 주의·경고 상황이 있는 영상만 보기</label>
    <div id="list"></div>
  `;
  const player = el<HTMLVideoElement>(root, '#player');
  let currentUrl: string | undefined;
  let segments: SegmentRec[] = [];
  let events: EventRec[] = [];

  async function play(seg: SegmentRec, at = seg.start): Promise<void> {
    if (currentUrl) URL.revokeObjectURL(currentUrl);
    currentUrl = undefined;
    if (seg.source === 'native' && seg.path) {
      // 앱 전용 폴더의 파일은 메모리에 올리지 않고 바로 재생한다.
      player.src = fileUrl(seg.path);
    } else {
      const blob = await getSegmentBlob(seg.id);
      if (!blob) return toast('영상을 찾을 수 없습니다.');
      currentUrl = URL.createObjectURL(blob);
      player.src = currentUrl;
    }
    el(root, '#playerCard').hidden = false;
    el(root, '#playerInfo').textContent = `${fmtDate(seg.start)} ${hm(seg.start)}~${hm(seg.end)}`;
    player.onloadedmetadata = () => {
      player.currentTime = Math.max(0, (at - seg.start) / 1000 - 3);
      void player.play().catch(() => {});
    };
    el(root, '#playerCard').scrollIntoView({ behavior: 'smooth' });
  }

  async function exportSeg(seg: SegmentRec, share: boolean): Promise<void> {
    const d = new Date(seg.start);
    const name = `carecam_${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}_${hm(seg.start).replace(':', '')}.${extensionFor(seg.mime)}`;
    if (isNativeApp()) {
      // 앱에서는 파일 다운로드 대신 공유 화면(내 파일에 저장, 메신저 전송 등)을 연다.
      await shareNativeFile(seg, name).catch(() => toast('영상을 공유하지 못했습니다.'));
      return;
    }
    const blob = await getSegmentBlob(seg.id);
    if (!blob) return;
    const file = new File([blob], name, { type: seg.mime });
    if (share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: '케어캠 영상' }).catch(() => {});
    } else {
      download(blob, name);
    }
  }

  async function refresh(): Promise<void> {
    const settings = await loadSettings();
    segments = await listSegments();
    events = segments.length ? await eventsBetween(segments[segments.length - 1].start, Date.now()) : [];
    const onlyEvents = el<HTMLInputElement>(root, '#onlyEvents').checked;
    const evFor = (s: SegmentRec) => events.filter((e) => e.t >= s.start && e.t <= s.end && e.severity !== 'info');
    const shown = onlyEvents ? segments.filter((s) => evFor(s).some((e) => e.severity === 'medium' || e.severity === 'high')) : segments;

    if (shown.length === 0) {
      el(root, '#list').innerHTML = `<p class="empty">${onlyEvents ? '해당하는 영상이 없습니다.' : '저장된 영상이 없습니다.<br>녹화 탭에서 근무를 시작해 보세요.'}</p>`;
      return;
    }
    const groups = new Map<string, SegmentRec[]>();
    for (const s of shown) {
      const k = fmtDate(s.start);
      groups.set(k, [...(groups.get(k) ?? []), s]);
    }
    let html = '';
    for (const [day, list] of groups) {
      html += `<h2 class="day">${esc(day)} <span class="muted">${list.length}개 · ${fmtBytes(list.reduce((a, s) => a + s.size, 0))}</span></h2><ul class="seg-list">`;
      for (const s of list) {
        const evs = evFor(s);
        const left = expiresAt(s, settings.retentionDays) - Date.now();
        const expiry = s.protected
          ? '<span class="tag protect">🔒 보호됨</span>'
          : `<span class="tag">${left < 86_400_000 ? '⚠️ ' : ''}${Math.max(0, Math.ceil(left / 3_600_000))}시간 후 삭제</span>`;
        html += `<li class="seg" data-id="${s.id}">
          <div class="seg-head">
            <button class="link play" type="button">▶ ${hm(s.start)}~${hm(s.end)}</button>
            <span class="muted">${fmtBytes(s.size)}</span> ${expiry}
          </div>
          ${evs.length ? `<div class="seg-events">${evs.map((e) => `<button type="button" class="ev sev-${e.severity}" data-t="${e.t}" title="${esc(e.note ?? '')}">${SEVERITY_LABEL[e.severity]} · ${esc(getPattern(e.patternId)?.name ?? '')} ${hm(e.t)}</button>`).join('')}</div>` : ''}
          <div class="seg-actions">
            <button type="button" class="protect-btn">${s.protected ? '보호 해제' : '🔒 보호(삭제 안 함)'}</button>
            <button type="button" class="save">저장</button>
            <button type="button" class="share">공유</button>
            <button type="button" class="del danger">삭제</button>
          </div>
        </li>`;
      }
      html += '</ul>';
    }
    el(root, '#list').innerHTML = html;
  }

  root.addEventListener('click', async (e) => {
    const target = e.target as HTMLElement;
    const li = target.closest<HTMLElement>('.seg');
    if (!li) return;
    const seg = segments.find((s) => s.id === li.dataset.id);
    if (!seg) return;
    if (target.closest('.play')) await play(seg);
    else if (target.closest('.ev')) await play(seg, Number((target.closest('.ev') as HTMLElement).dataset.t));
    else if (target.closest('.protect-btn')) {
      await setProtected(seg.id, !seg.protected);
      toast(seg.protected ? '보호를 해제했습니다.' : '자동삭제에서 제외했습니다.');
      await refresh();
    } else if (target.closest('.save')) await exportSeg(seg, false);
    else if (target.closest('.share')) await exportSeg(seg, true);
    else if (target.closest('.del')) {
      if (isActive(seg.id)) return;
      if (!confirm('이 영상을 삭제할까요? 되돌릴 수 없습니다.')) return;
      await deleteSegment(seg.id);
      await refresh();
    }
  });
  el(root, '#onlyEvents').addEventListener('change', () => void refresh());

  return { refresh };
}

/** 앱(안드로이드·아이폰)에서 영상 파일을 공유 화면으로 내보낸다. */
async function shareNativeFile(seg: SegmentRec, name: string): Promise<void> {
  let uri: string;
  if (seg.source === 'native' && seg.path) {
    uri = `file://${seg.path}`;
  } else {
    const blob = await getSegmentBlob(seg.id);
    if (!blob) throw new Error('missing blob');
    const data = await blobToBase64(blob);
    uri = (await Filesystem.writeFile({ path: name, data, directory: Directory.Cache })).uri;
  }
  await Share.share({ title: '케어캠 영상', files: [uri], dialogTitle: '영상 저장·공유' });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
