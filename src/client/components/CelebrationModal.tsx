/** 达成每日目标 / 读完文章时的庆祝弹层（纯 CSS 彩带，每日一次由调用方控制） */

interface Props {
  title: string;
  subtitle: string;
  onClose: () => void;
}

const CONFETTI_COLORS = ['#f59e0b', '#2563eb', '#16a34a', '#dc2626', '#9333ea', '#0ea5e9'];

export default function CelebrationModal({ title, subtitle, onClose }: Props) {
  return (
    <div className="celebration-overlay" onClick={onClose}>
      <div className="celebration-card" onClick={(e) => e.stopPropagation()}>
        {CONFETTI_COLORS.map((color, i) => (
          <span
            key={i}
            className="confetti"
            style={{
              left: `${8 + i * 15}%`,
              background: color,
              animationDelay: `${i * 0.12}s`,
            }}
          />
        ))}
        <div className="celebration-icon">🎉</div>
        <div className="celebration-title">{title}</div>
        <div className="celebration-sub">{subtitle}</div>
        <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={onClose}>
          继续加油
        </button>
      </div>
    </div>
  );
}
