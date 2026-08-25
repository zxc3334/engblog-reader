import { useEffect, useState } from 'react';
import { api } from '../api';
import { hasCelebratedToday, markCelebrated } from '../lib/activity';
import CelebrationModal from '../components/CelebrationModal';

interface DayActivity { date: string; count: number; }
interface WeekDay { date: string; articles: number; annotations: number; }

interface Streak {
  current: number;
  longest: number;
  todayDone: boolean;
  todaySeconds: number;
  todayAnnotations: number;
  goalSeconds: number;
  goalMet: boolean;
  last7: { date: string; active: boolean }[];
}

interface Summary {
  totalArticles: number;
  totalVideos: number;
  totalPodcasts: number;
  totalAnnotations: number;
  totalReviewed: number;
  reviewDue: number;
  last30Activity: DayActivity[];
  weeklyActivity: WeekDay[];
  streak: Streak;
}

/** 热力图颜色（从浅到深） */
function heatColor(count: number): string {
  if (count === 0) return '#ebedf0';
  if (count <= 2)  return '#9be9a8';
  if (count <= 5)  return '#40c463';
  if (count <= 9)  return '#30a14e';
  return '#216e39';
}

/** 简单 SVG 条形图 */
function BarChart({ data, labelKey, valueKey, label2Key }: {
  data: any[];
  labelKey: string;
  valueKey: string;
  label2Key?: string;
}) {
  const maxVal = Math.max(1, ...data.map(d => (d[valueKey] || 0) + (label2Key ? (d[label2Key] || 0) : 0)));
  const w = 40;
  const gap = 8;
  const h = 100;
  const total = data.length;

  return (
    <svg width="100%" viewBox={`0 0 ${total * (w + gap)} ${h + 30}`} style={{ overflow: 'visible' }}>
      {data.map((d, i) => {
        const v1 = d[valueKey] || 0;
        const v2 = label2Key ? (d[label2Key] || 0) : 0;
        const barH1 = Math.round((v1 / maxVal) * h);
        const barH2 = Math.round((v2 / maxVal) * h);
        const x = i * (w + gap);
        const shortDate = d[labelKey].slice(5); // MM-DD
        return (
          <g key={d[labelKey]}>
            {barH2 > 0 && <rect x={x + w / 2} y={h - barH2} width={w / 2} height={barH2} fill="#9be9a8" rx="2" />}
            {barH1 > 0 && <rect x={x} y={h - barH1} width={w / 2} height={barH1} fill="var(--primary)" rx="2" />}
            {barH1 === 0 && barH2 === 0 && <rect x={x} y={h - 2} width={w} height={2} fill="#ebedf0" rx="1" />}
            <text x={x + w / 2} y={h + 18} textAnchor="middle" fontSize="10" fill="var(--muted)">{shortDate}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** 热力图（类 GitHub contributions） */
function HeatMap({ data, days }: { data: DayActivity[]; days: number }) {
  const today = new Date();
  const map = new Map(data.map(d => [d.date, d.count]));
  const cells: { date: string; count: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().slice(0, 10);
    cells.push({ date: dateStr, count: map.get(dateStr) || 0 });
  }

  const cols = Math.ceil(days / 7);
  const cellSize = 14;
  const gap = 3;
  const svgW = cols * (cellSize + gap);
  const svgH = 7 * (cellSize + gap);

  return (
    <svg width={svgW} height={svgH} style={{ maxWidth: '100%' }}>
      {cells.map((cell, i) => {
        const col = Math.floor(i / 7);
        const row = i % 7;
        return (
          <rect
            key={cell.date}
            x={col * (cellSize + gap)}
            y={row * (cellSize + gap)}
            width={cellSize}
            height={cellSize}
            rx={3}
            fill={heatColor(cell.count)}
          >
            <title>{cell.date}: {cell.count} 条批注</title>
          </rect>
        );
      })}
    </svg>
  );
}

export default function DashboardPage() {
  const [s, setS] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  const [celebrate, setCelebrate] = useState<string | null>(null);
  // 响应式：手机端显示 14 天热力图，PC 显示 30 天
  const heatDays = window.innerWidth <= 600 ? 14 : 30;

  useEffect(() => {
    api<Summary>('/stats/summary')
      .then(setS)
      .catch(e => setError((e as Error).message));
  }, []);

  // 今日目标达成且今天还没庆祝过 → 庆祝一次（与阅读页共用 localStorage 标记）
  useEffect(() => {
    if (s?.streak.goalMet && !hasCelebratedToday()) {
      markCelebrated();
      setCelebrate(
        s.streak.current > 0
          ? `已连续学习 ${s.streak.current} 天，明天继续～`
          : '明天继续保持哦～',
      );
    }
  }, [s]);

  if (error) return <div className="error">{error}</div>;
  if (!s)    return <div className="loading">加载中…</div>;

  const streakBadge =
    s.streak.current >= 30 ? '🏆 30 天达成' :
    s.streak.current >= 7  ? '🎖 7 天达成'  :
    s.streak.current >= 3  ? '⭐ 3 天达成'  : null;
  const goalPct = Math.min(100, Math.round((s.streak.todaySeconds / s.streak.goalSeconds) * 100));
  const readMin = Math.floor(s.streak.todaySeconds / 60);
  const readSec = s.streak.todaySeconds % 60;

  const stats = [
    { label: '篇文章', value: s.totalArticles, icon: '📄', link: '#/articles' },
    { label: '个视频', value: s.totalVideos,   icon: '🎬', link: '#/videos' },
    { label: '个播客', value: s.totalPodcasts,  icon: '🎙', link: '#/podcasts' },
    { label: '条批注', value: s.totalAnnotations, icon: '🖍', link: '#/notes' },
    { label: '次复习', value: s.totalReviewed,    icon: '🔄', link: '#/review' },
  ];

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
        <h1 className="page-title" style={{ margin: 0 }}>学习主页</h1>
        {s.reviewDue > 0 && (
          <a href="#/review" className="btn btn-primary btn-sm">
            复习 {s.reviewDue} 条 →
          </a>
        )}
      </div>

      {/* 统计格 */}
      <div className="dashboard-stats">
        {stats.map(st => (
          <a key={st.label} href={st.link} className="dashboard-stat-card">
            <div className="dashboard-stat-icon">{st.icon}</div>
            <div className="dashboard-stat-value">{st.value}</div>
            <div className="dashboard-stat-label">{st.label}</div>
          </a>
        ))}
      </div>

      {/* Streak 连击卡片 */}
      <div className="card streak-card" style={{ marginTop: 16 }}>
        <div className="streak-top">
          <div className="streak-flame" aria-hidden>🔥</div>
          <div style={{ flex: 1 }}>
            <div className="streak-days">连续 {s.streak.current} 天</div>
            <div className="muted">最长纪录 {s.streak.longest} 天</div>
          </div>
          {streakBadge && <div className="streak-badge">{streakBadge}</div>}
        </div>
        <div className="streak-dots" aria-label="最近 7 天">
          {s.streak.last7.map(d => (
            <span key={d.date} className={`streak-dot ${d.active ? 'active' : ''}`} title={`${d.date}${d.active ? '：已学习' : '：未学习'}`} />
          ))}
        </div>
        <div style={{ marginTop: 12 }}>
          <div className="muted" style={{ marginBottom: 6 }}>
            今日目标：阅读 {Math.round(s.streak.goalSeconds / 60)} 分钟（记一条批注也算达成）
          </div>
          <div className="review-progress">
            <div className="review-progress-bar" style={{ width: `${s.streak.goalMet ? 100 : goalPct}%` }} />
          </div>
          <div className="muted" style={{ marginTop: 6 }}>
            {s.streak.goalMet
              ? '✓ 今日目标已达成'
              : `已读 ${readMin} 分 ${readSec} 秒 / ${Math.round(s.streak.goalSeconds / 60)} 分钟`}
          </div>
        </div>
        {!s.streak.todayDone && s.streak.current > 0 && (
          <div className="streak-warn">今天读满 1 分钟或记一条批注，保住连击！</div>
        )}
      </div>

      {/* 热力图 */}
      <div className="card" style={{ marginTop: 16 }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>
          最近 {heatDays} 天学习热力图
          <span className="muted" style={{ marginLeft: 8, fontSize: 12 }}>（每格 = 当天新批注数）</span>
        </h3>
        <HeatMap data={s.last30Activity} days={heatDays} />
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 8, fontSize: 12, color: 'var(--muted)' }}>
          <span>少</span>
          {['#ebedf0','#9be9a8','#40c463','#30a14e','#216e39'].map(c => (
            <span key={c} style={{ width: 12, height: 12, background: c, display: 'inline-block', borderRadius: 2 }} />
          ))}
          <span>多</span>
        </div>
      </div>

      {/* 本周条形图 */}
      <div className="card" style={{ marginTop: 16 }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>
          本周每日活动
          <span className="muted" style={{ marginLeft: 8, fontSize: 12 }}>
            <span style={{ color: 'var(--primary)' }}>■</span> 批注&nbsp;
            <span style={{ color: '#9be9a8' }}>■</span> 文章
          </span>
        </h3>
        {s.weeklyActivity.every(d => d.articles === 0 && d.annotations === 0) ? (
          <div className="muted" style={{ padding: '12px 0' }}>本周暂无学习记录，开始阅读文章吧～</div>
        ) : (
          <BarChart data={s.weeklyActivity} labelKey="date" valueKey="annotations" label2Key="articles" />
        )}
      </div>

      {celebrate && (
        <CelebrationModal
          title="今日目标达成！"
          subtitle={celebrate}
          onClose={() => setCelebrate(null)}
        />
      )}
    </div>
  );
}
