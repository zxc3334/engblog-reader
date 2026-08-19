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

const PHONEME_SPEECH_MAP: Record<string, string> = {
  'iː': 'ee',
  'ɪ': 'ih',
  'e': 'eh',
  'æ': 'a',
  'ʌ': 'uh',
  'ɜː': 'er',
  'ə': 'uh',
  'ɑː': 'ah',
  'ɒ': 'aw',
  'ɔː': 'aw',
  'ʊ': 'oo',
  'uː': 'oo',
  'eɪ': 'ay',
  'aɪ': 'eye',
  'ɔɪ': 'oy',
  'aʊ': 'ow',
  'əʊ': 'oh',
  'ɪə': 'ear',
  'eə': 'air',
  'ʊə': 'oor',
  'p': 'p',
  'b': 'b',
  't': 't',
  'd': 'd',
  'k': 'k',
  'g': 'g',
  'f': 'f',
  'v': 'v',
  'θ': 'th',
  'ð': 'the',
  's': 's',
  'z': 'z',
  'ʃ': 'sh',
  'ʒ': 'zh',
  'h': 'h',
  'tʃ': 'ch',
  'dʒ': 'j',
  'm': 'm',
  'n': 'n',
  'ŋ': 'ng',
  'l': 'l',
  'r': 'r',
  'j': 'y',
  'w': 'w',
};

/** 朗读纯音标发音 */
export function speakPhoneme(symbol: string, phoneticName?: string): boolean {
  const text = phoneticName || PHONEME_SPEECH_MAP[symbol] || symbol;
  return speak(text, 'en-US', 0.85);
}

let activePairTimer: ReturnType<typeof setTimeout> | null = null;

/** 连续播放 A 与 B 对比词（中间间隔 450ms） */
export function speakPairSequence(wordA: string, wordB: string, onFinish?: () => void): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  if (activePairTimer) {
    clearTimeout(activePairTimer);
    activePairTimer = null;
  }
  window.speechSynthesis.cancel();
  const uA = new SpeechSynthesisUtterance(wordA);
  uA.lang = 'en-US';
  uA.rate = getTtsRate();
  const uB = new SpeechSynthesisUtterance(wordB);
  uB.lang = 'en-US';
  uB.rate = getTtsRate();
  uB.onend = () => {
    activePairTimer = null;
    onFinish?.();
  };
  uB.onerror = () => {
    activePairTimer = null;
    onFinish?.();
  };

  uA.onend = () => {
    activePairTimer = setTimeout(() => {
      window.speechSynthesis.speak(uB);
    }, 450);
  };
  uA.onerror = () => {
    activePairTimer = null;
    onFinish?.();
  };
  window.speechSynthesis.speak(uA);
}

export function stopSpeak(): void {
  if (activePairTimer) {
    clearTimeout(activePairTimer);
    activePairTimer = null;
  }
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
