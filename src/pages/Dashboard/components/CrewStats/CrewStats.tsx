// src/pages/Dashboard/components/CrewStats/CrewStats.tsx

import { useMemo } from "react";
import { Calendar, Dices, Clock } from "lucide-react";
import { useStore } from "../../../../store/useStore";
import "./CrewStats.scss";

function formatPlayTime(minutes: number): string {
  if (minutes === 0) return "0분";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}분`;
  if (m === 0) return `${h}시간`;
  return `${h}시간 ${m}분`;
}

export default function CrewStats() {
  const { records } = useStore();

  const stats = useMemo(() => {
    const totalGatherings = records.length;
    let totalPlays = 0;
    let totalMinutes = 0;

    records.forEach((rec) => {
      rec.playLogs.forEach((log) => {
        totalPlays++;
        totalMinutes += log.durationMinutes || 0;
      });
    });

    return {
      totalGatherings,
      totalPlays,
      totalTime: formatPlayTime(totalMinutes),
    };
  }, [records]);

  const items = [
    {
      id: "meets",
      icon: Calendar,
      label: "누적 모임",
      value: `${stats.totalGatherings}회`,
      theme: "red" as const,
    },
    {
      id: "games",
      icon: Dices,
      label: "총 플레이",
      value: `${stats.totalPlays}판`,
      theme: "blue" as const,
    },
    {
      id: "time",
      icon: Clock,
      label: "플레이 시간",
      value: stats.totalTime,
      theme: "purple" as const,
    },
  ];

  return (
    <div className="crew-stats-grid">
      {items.map(({ id, icon: Icon, label, value, theme }) => (
        <div key={id} className={`hl-card hl-card--${theme}`}>
          <span className="hl-card__icon-circle" aria-hidden="true">
            <Icon size={15} strokeWidth={1.9} />
          </span>
          <div className="hl-card__body">
            <p className="hl-card__value">{value}</p>
            <span className="hl-card__label">{label}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
