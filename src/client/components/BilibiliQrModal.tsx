/** B 站扫码登录模态框：获取二维码 → 每 2 秒轮询状态 → 成功 1.5s 后自动关闭 */
import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { bilibiliApi } from '../api';

type Phase = 'loading' | 'waiting' | 'scanned' | 'expired' | 'success' | 'error';

interface Props {
  onClose: () => void;
  onSuccess: () => void;
}

const PHASE_TEXT: Record<Phase, string> = {
  loading: '正在生成二维码…',
  waiting: '等待扫码…',
  scanned: '已扫码，请在手机上确认',
  expired: '二维码已失效',
  success: '登录成功！',
  error: '获取二维码失败',
};

export default function BilibiliQrModal({ onClose, onSuccess }: Props) {
  const [qrSrc, setQrSrc] = useState('');
  const [phase, setPhase] = useState<Phase>('loading');
  const [errMsg, setErrMsg] = useState('');
  // 简单移动端检测（只算一次），用于展示手机截图扫码引导文案
  const [isMobile] = useState(
    () => window.matchMedia('(max-width: 768px)').matches || 'ontouchstart' in window,
  );

  const qrcodeKeyRef = useRef('');
  const pollRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  // 每一轮 start() 的唯一令牌：被新一轮或卸载取代后，旧流程所有异步恢复点短路退出
  const runIdRef = useRef(0);
  // 用 ref 持有最新的 onSuccess，避免父组件内联回调导致依赖链不稳定
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;

  const stopPolling = useCallback(() => {
    if (pollRef.current != null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const pollOnce = useCallback(async (runId: number) => {
    if (runId !== runIdRef.current) return;
    const key = qrcodeKeyRef.current;
    if (!key) return;
    try {
      const r = await bilibiliApi.qrStatus(key);
      if (runId !== runIdRef.current) return;
      if (r.status === 'success') {
        stopPolling();
        setPhase('success');
        if (closeTimerRef.current != null) window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = window.setTimeout(() => {
          closeTimerRef.current = null;
          if (runId !== runIdRef.current) return;
          onSuccessRef.current();
        }, 1500);
      } else if (r.status === 'expired') {
        stopPolling();
        setPhase('expired');
      } else if (r.status === 'scanned') {
        setPhase('scanned');
      }
    } catch {
      // 单次轮询网络抖动时忽略，继续等待下一轮
    }
  }, [stopPolling]);

  const start = useCallback(async () => {
    stopPolling();
    if (closeTimerRef.current != null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    const runId = ++runIdRef.current;
    qrcodeKeyRef.current = '';
    setPhase('loading');
    setErrMsg('');
    setQrSrc('');
    try {
      const ticket = await bilibiliApi.qrLogin();
      if (runId !== runIdRef.current) return;
      qrcodeKeyRef.current = ticket.qrcodeKey;
      const dataUrl = await QRCode.toDataURL(ticket.qrcodeUrl, {
        width: 440,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: '#1a1d24', light: '#ffffff' },
      });
      if (runId !== runIdRef.current) return;
      setQrSrc(dataUrl);
      setPhase('waiting');
      pollRef.current = window.setInterval(() => void pollOnce(runId), 2000);
    } catch (e) {
      if (runId !== runIdRef.current) return;
      setPhase('error');
      setErrMsg((e as Error).message);
    }
  }, [stopPolling, pollOnce]);

  useEffect(() => {
    void start();
    return () => {
      runIdRef.current++; // 令本轮所有异步恢复点失效（含 StrictMode 重挂载）
      stopPolling();
      if (closeTimerRef.current != null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [start, stopPolling]);

  // 手机浏览器切到后台（去 B 站 App 扫码）时定时器会被节流，
  // 回到页面后立即手动查询一次，避免登录成功状态延迟。
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && qrcodeKeyRef.current) {
        void pollOnce(runIdRef.current);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [pollOnce]);

  return (
    <div className="bili-qr-overlay" onClick={onClose}>
      <div className="bili-qr-card" onClick={(e) => e.stopPropagation()}>
        <div className="bili-qr-head">
          <strong>B 站扫码登录</strong>
          <button className="btn btn-sm" onClick={onClose}>关闭</button>
        </div>
        <div className="bili-qr-body">
          {qrSrc ? (
            <img className={`bili-qr-img ${phase === 'expired' || phase === 'success' ? 'dimmed' : ''}`} src={qrSrc} alt="B 站登录二维码" />
          ) : (
            <div className="bili-qr-placeholder">
              {phase === 'loading' ? '生成中…' : '—'}
            </div>
          )}
          {phase === 'expired' && (
            <div className="bili-qr-expired-mask">
              <span>二维码已失效</span>
              <button className="btn btn-primary btn-sm" onClick={() => void start()}>刷新</button>
            </div>
          )}
        </div>
        <div className={`bili-qr-status ${phase}`}>
          {phase === 'error' ? `获取二维码失败：${errMsg}` : PHASE_TEXT[phase]}
        </div>
        {phase === 'error' && (
          <button className="btn btn-sm" style={{ marginTop: 10 }} onClick={() => void start()}>重试</button>
        )}
        <div className="bili-qr-hint">
          {isMobile
            ? '手机扫码：长按或截图保存二维码 → 打开哔哩哔哩 App → 扫一扫 → 从相册选择该图片 → 确认登录'
            : '打开手机哔哩哔哩 App → 左上角扫一扫 → 确认登录'}
        </div>
      </div>
    </div>
  );
}
