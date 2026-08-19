/** 从 localStorage 读取用户设置的 TTS 速度（0.5-2.0，默认 1.0） */
export function getTtsRate(): number {
  const v = parseFloat(localStorage.getItem('tts.rate') || '1');
  return isNaN(v) ? 1 : Math.max(0.5, Math.min(2, v));
}

export function setTtsRate(rate: number): void {
  localStorage.setItem('tts.rate', String(rate));
}

/** 朗读一段文字（支持速度参数） */
export function speak(text: string, lang = 'en-US', rate?: number): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = rate !== undefined ? rate : getTtsRate();
    window.speechSynthesis.speak(u);
    return true;
  } catch {
    return false;
  }
}

export function stopSpeak(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

/** 逐段朗读容器内所有段落标签，朗读中的段落加 .tts-active 高亮 */
export async function speakParagraphs(
  container: HTMLElement,
  onDone?: () => void,
): Promise<() => void> {
  const paras = Array.from(
    container.querySelectorAll('p, h1, h2, h3, h4, li'),
  ) as HTMLElement[];

  if (!paras.length) {
    speak(container.innerText || '');
    onDone?.();
    return () => stopSpeak();
  }

  let cancelled = false;

  const cancel = () => {
    cancelled = true;
    stopSpeak();
    paras.forEach((p) => p.classList.remove('tts-active'));
    onDone?.();
  };

  const speakNext = (index: number) => {
    if (cancelled || index >= paras.length) {
      paras.forEach((p) => p.classList.remove('tts-active'));
      if (!cancelled) onDone?.();
      return;
    }
    paras.forEach((p) => p.classList.remove('tts-active'));
    const para = paras[index];
    const text = (para as HTMLElement).innerText?.trim();
    if (!text) {
      speakNext(index + 1);
      return;
    }
    para.classList.add('tts-active');
    para.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = getTtsRate();
    u.onend = () => { if (!cancelled) speakNext(index + 1); };
    u.onerror = () => { if (!cancelled) speakNext(index + 1); };
    window.speechSynthesis.speak(u);
  };

  speakNext(0);
  return cancel;
}
