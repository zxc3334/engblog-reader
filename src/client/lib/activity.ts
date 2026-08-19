import { useEffect, useRef } from 'react';
import { api } from '../api';

const CELEBRATE_KEY = 'celebrated.date';

interface StreakInfo {
  current: number;
  goalMet: boolean;
}

export function hasCelebratedToday(): boolean {
  return localStorage.getItem(CELEBRATE_KEY) === new Date().toISOString().slice(0, 10);
}

export function markCelebrated(): void {
  localStorage.setItem(CELEBRATE_KEY, new Date().toISOString().slice(0, 10));
}

/**
 * 阅读时长打卡：页面可见时每 10s 累计，攒够 30s 或页面卸载时 flush 到后端。
 * 每次 flush 后查询今日目标状态，首次跨越达成时调用 onCelebrate（每日一次）。
 */
export function useReadingTimer(active: boolean, onCelebrate?: (streakDays: number) => void): void {
  const pendingRef = useRef(0);
  const goalMetRef = useRef<boolean | null>(null);
  const celebrateRef = useRef(onCelebrate);
  celebrateRef.current = onCelebrate;

  useEffect(() => {
    if (!active) return;

    const flush = async () => {
      if (pendingRef.current <= 0) return;
      const seconds = pendingRef.current;
      pendingRef.current = 0;
      try {
        await api('/activity', { method: 'POST', body: { seconds } });
        const s = await api<{ streak: StreakInfo }>('/stats/summary');
        const met = s.streak?.goalMet === true;
        if (goalMetRef.current === false && met && !hasCelebratedToday()) {
          markCelebrated();
          celebrateRef.current?.(s.streak.current);
        }
        goalMetRef.current = met;
      } catch {
        pendingRef.current += seconds; // 失败回滚，下次重试
      }
    };

    // 先取初始状态，避免把"进来前已达成"误判为跨越达成
    api<{ streak: StreakInfo }>('/stats/summary')
      .then((s) => { goalMetRef.current = s.streak?.goalMet === true; })
      .catch(() => {});

    const tick = window.setInterval(() => {
      if (document.visibilityState === 'visible') pendingRef.current += 10;
      if (pendingRef.current >= 30) void flush();
    }, 10_000);
    const onUnload = () => void flush();
    window.addEventListener('pagehide', onUnload);
    document.addEventListener('visibilitychange', onUnload);

    return () => {
      window.clearInterval(tick);
      window.removeEventListener('pagehide', onUnload);
      document.removeEventListener('visibilitychange', onUnload);
      void flush();
    };
  }, [active]);
}
