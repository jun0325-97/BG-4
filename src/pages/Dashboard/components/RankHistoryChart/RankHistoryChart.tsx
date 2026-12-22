import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight } from "lucide-react";
import { GatheringRecord, Member, MemberColor } from "../../../../types";
import {
  buildRankHistory,
  RECENT_GATHERING_COUNT,
  SeasonFilter,
} from "../../../../utils/calculateWinRates";
import { parseLocalDateParts } from "../../../../utils/dateUtils";
import "./RankHistoryChart.scss";

const LINE_COLORS: Record<MemberColor, string> = {
  red: "#fd5a46",
  blue: "#058cd7",
  green: "#00995e",
  yellow: "#e09f1f",
};

const MAX_VISIBLE_POINTS = 8;

type ChartMetric = "rank" | "rate";

interface RankHistoryChartProps {
  members: Member[];
  records: GatheringRecord[];
  season: SeasonFilter;
  seasonYearLabel: string;
}

function formatKoreanFullDate(dateStr: string): string {
  if (!dateStr) return "";
  const { month, day } = parseLocalDateParts(dateStr);
  if (!month || !day) return dateStr;
  return `${month}월 ${day}일`;
}

export default function RankHistoryChart({
  members,
  records,
  season,
  seasonYearLabel,
}: RankHistoryChartProps) {
  const navigate = useNavigate();
  const [metric, setMetric] = useState<ChartMetric>("rank");
  const [focusedColor, setFocusedColor] = useState<MemberColor | null>(null);

  // 회차별 누적 변천사 계산 후, 화면 가독성을 위해 최근 N회차 슬라이싱 (누적 계산 자체는 해당 시즌 전체 반영)
  const fullHistory = useMemo(
    () => buildRankHistory(members, records),
    [members, records]
  );

  const visibleHistory = useMemo(() => {
    if (fullHistory.length <= MAX_VISIBLE_POINTS) return fullHistory;
    return fullHistory.slice(fullHistory.length - MAX_VISIBLE_POINTS);
  }, [fullHistory]);

  const [selectedIdx, setSelectedIdx] = useState<number>(0);

  // 데이터나 시즌 필터가 바뀌면 항상 가장 최신 모임 포인트를 기본 선택
  useEffect(() => {
    if (visibleHistory.length > 0) {
      setSelectedIdx(visibleHistory.length - 1);
    } else {
      setSelectedIdx(0);
    }
  }, [visibleHistory.length, season]);

  if (members.length === 0 || records.length === 0) {
    return null;
  }

  const safeIdx = Math.min(
    Math.max(0, selectedIdx),
    Math.max(0, visibleHistory.length - 1)
  );
  const activePoint = visibleHistory[safeIdx];

  const seasonBadgeText =
    season === "recent"
      ? `최근 ${Math.min(records.length, RECENT_GATHERING_COUNT)}회`
      : season === "year"
      ? `${seasonYearLabel}`
      : fullHistory.length > MAX_VISIBLE_POINTS
      ? `최근 ${MAX_VISIBLE_POINTS}회`
      : `총 ${fullHistory.length}회`;

  const toggleMemberFocus = (color: MemberColor) => {
    setFocusedColor((prev) => (prev === color ? null : color));
  };

  // 커스텀 X축 날짜 라벨 (모바일에서 날짜 글자만 탭해도 해당 회차 선택)
  const renderCustomXTick = (props: {
    x?: string | number;
    y?: string | number;
    index?: number;
  }) => {
    const { x = 0, y = 0, index = 0 } = props;
    const item = visibleHistory[index];
    if (!item) return <g />;
    const isSelected = index === safeIdx;

    return (
      <g
        transform={`translate(${x},${y})`}
        onClick={(e) => {
          e.stopPropagation();
          setSelectedIdx(index);
        }}
        style={{ cursor: "pointer" }}
      >
        {isSelected && (
          <rect
            x={-20}
            y={4}
            width={40}
            height={20}
            rx={10}
            fill="#0f172a"
          />
        )}
        <text
          x={0}
          y={18}
          textAnchor="middle"
          fill={isSelected ? "#ffffff" : "#64748b"}
          fontSize={11}
          fontWeight={isSelected ? 800 : 600}
        >
          {item.shortDate}
        </text>
      </g>
    );
  };

  return (
    <div className="rank-history-card">
      {/* 1. 상단 헤더 & 순위/승률 전환 토글 */}
      <div className="rank-history-card__header">
        <div className="rh-title-group">
          <h2 className="rh-title">랭킹 추이</h2>
          <span className="rh-season-badge">{seasonBadgeText}</span>
        </div>

        {visibleHistory.length >= 2 && (
          <div className="rh-metric-toggle" role="tablist" aria-label="차트 기준 전환">
            <button
              type="button"
              role="tab"
              aria-selected={metric === "rank"}
              className={`rh-metric-btn ${metric === "rank" ? "is-active" : ""}`}
              onClick={() => setMetric("rank")}
            >
              순위
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={metric === "rate"}
              className={`rh-metric-btn ${metric === "rate" ? "is-active" : ""}`}
              onClick={() => setMetric("rate")}
            >
              승률%
            </button>
          </div>
        )}
      </div>

      {/* 2. 멤버 스포트라이트 필터 칩 (특정 멤버 클릭 시 단독 강조) */}
      {visibleHistory.length >= 2 && (
        <div className="rh-member-legend">
          {members.map((m) => {
            const isDimmed = focusedColor !== null && focusedColor !== m.color;
            const isFocused = focusedColor === m.color;
            return (
              <button
                key={m.id}
                type="button"
                className={`rh-legend-chip ${isFocused ? "is-focused" : ""} ${
                  isDimmed ? "is-dimmed" : ""
                }`}
                data-color={m.color}
                onClick={() => toggleMemberFocus(m.color)}
              >
                <span
                  className="rh-legend-dot"
                  style={{ backgroundColor: LINE_COLORS[m.color] }}
                />
                <span className="rh-legend-name">{m.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* 3. 범프 차트 / 승률 차트 영역 (2회 이상일 때 라인 렌더링, 1회일 때 안내 배너) */}
      {visibleHistory.length >= 2 ? (
        <div className="rh-chart-wrap">
          <ResponsiveContainer width="100%" height={196}>
            <LineChart
              data={visibleHistory}
              margin={{ top: 14, right: 2, left: 10, bottom: 8 }}
              onClick={(state) => {
                const rawIdx = state?.activeTooltipIndex;
                const parsedIdx =
                  typeof rawIdx === "number"
                    ? rawIdx
                    : typeof rawIdx === "string"
                    ? Number(rawIdx)
                    : -1;
                if (!Number.isNaN(parsedIdx) && parsedIdx >= 0) {
                  setSelectedIdx(parsedIdx);
                }
              }}
            >
              <CartesianGrid
                vertical={false}
                stroke="rgba(15, 23, 42, 0.055)"
              />

              {activePoint && (
                <ReferenceLine
                  x={activePoint.recordId}
                  stroke="rgba(15, 23, 42, 0.14)"
                  strokeDasharray="2 3"
                  strokeWidth={1}
                />
              )}

              <XAxis
                dataKey="recordId"
                axisLine={false}
                tickLine={false}
                interval={0}
                tick={renderCustomXTick}
                padding={{ left: 18, right: 18 }}
              />

              {metric === "rank" ? (
                <YAxis
                  orientation="right"
                  reversed
                  domain={[1, Math.max(4, members.length)]}
                  ticks={[1, 2, 3, 4]}
                  axisLine={false}
                  tickLine={false}
                  tickMargin={6}
                  width={34}
                  tickFormatter={(val) => `${val}위`}
                  tick={{ fill: "#64748b", fontSize: 11, fontWeight: 700 }}
                />
              ) : (
                <YAxis
                  orientation="right"
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  axisLine={false}
                  tickLine={false}
                  tickMargin={6}
                  width={38}
                  tickFormatter={(val) => `${val}%`}
                  tick={{ fill: "#64748b", fontSize: 10, fontWeight: 700 }}
                />
              )}

              {members.map((m) => {
                const colorHex = LINE_COLORS[m.color];
                const isFocused = focusedColor === m.color;
                const isDimmed = focusedColor !== null && !isFocused;
                const dataKey =
                  metric === "rank" ? `${m.color}_rank` : `${m.color}_rate`;

                return (
                  <Line
                    key={m.id}
                    type="monotone"
                    dataKey={dataKey}
                    name={m.name}
                    stroke={colorHex}
                    strokeWidth={isFocused ? 3 : isDimmed ? 1.4 : 2.15}
                    strokeOpacity={isDimmed ? 0.18 : 0.92}
                    isAnimationActive={true}
                    animationDuration={450}
                    animationEasing="ease-out"
                    activeDot={false}
                    dot={(dotProps: {
                      cx?: number;
                      cy?: number;
                      index?: number;
                    }) => {
                      const { cx, cy, index = 0 } = dotProps;
                      if (cx == null || cy == null) return <g key={`empty-${m.id}-${index}`} />;
                      const isPointSelected = index === safeIdx;
                      const radius = isPointSelected
                        ? isFocused
                          ? 5.5
                          : 4.8
                        : isFocused
                        ? 3.6
                        : 2.8;

                      return (
                        <g
                          key={`dot-${m.id}-${index}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedIdx(index);
                          }}
                          style={{ cursor: "pointer" }}
                        >
                          {/* 모바일 터치 영역 확보용 투명 히트박스 */}
                          <circle cx={cx} cy={cy} r={14} fill="transparent" />
                          {isPointSelected && !isDimmed && (
                            <circle
                              cx={cx}
                              cy={cy}
                              r={radius + 3.5}
                              fill={colorHex}
                              fillOpacity={0.18}
                            />
                          )}
                          <circle
                            cx={cx}
                            cy={cy}
                            r={radius}
                            fill={isPointSelected ? "#ffffff" : colorHex}
                            stroke={colorHex}
                            strokeWidth={isPointSelected ? 2.8 : 1.5}
                            opacity={isDimmed ? 0.25 : 1}
                          />
                        </g>
                      );
                    }}
                  />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="rh-single-notice">
          <p>모임 기록이 2회 이상 쌓이면 추이 그래프가 표시됩니다.</p>
        </div>
      )}

      {/* 4. 선택된 모임 시점 상세 스냅샷 & 다이어리 딥링크 */}
      {activePoint && (
        <div className="rh-snapshot-panel">
          <div className="rh-snapshot-top">
            <div className="rh-snapshot-date">
              <span className="rh-emoji">{activePoint.emoji}</span>
              <span className="rh-date-text">
                {formatKoreanFullDate(activePoint.date)}
              </span>
              <span className="rh-games-pill">{activePoint.gamesCount}게임</span>
            </div>

            <button
              type="button"
              className="rh-archive-link"
              onClick={() => navigate(`/archive?id=${activePoint.recordId}`)}
            >
              <span>기록 보기</span>
              <ArrowUpRight size={13} strokeWidth={1.9} />
            </button>
          </div>

          <div className="rh-snapshot-ranks">
            {activePoint.snapshots.map((snap) => {
              const isUp = snap.rankDelta > 0;
              const isDown = snap.rankDelta < 0;
              return (
                <div
                  key={snap.memberId}
                  className={`rh-snap-item ${
                    focusedColor === snap.color ? "is-highlighted" : ""
                  }`}
                  data-color={snap.color}
                  onClick={() => toggleMemberFocus(snap.color)}
                >
                  <div className="rh-snap-left">
                    <span
                      className={`rh-snap-rank ${
                        snap.rank === 1 ? "is-first" : ""
                      }`}
                    >
                      {snap.rank}위
                    </span>
                    <span
                      className="rh-snap-dot"
                      style={{ backgroundColor: LINE_COLORS[snap.color] }}
                    />
                    <span className="rh-snap-name">{snap.name}</span>
                  </div>

                  <div className="rh-snap-right">
                    {snap.prevRank !== null && snap.rankDelta !== 0 && (
                      <span
                        className={`rh-snap-delta ${
                          isUp ? "is-up" : isDown ? "is-down" : ""
                        }`}
                      >
                        {isUp ? `+${snap.rankDelta}` : `-${Math.abs(snap.rankDelta)}`}
                      </span>
                    )}
                    <span className="rh-snap-rate">{snap.winRate}%</span>
                  </div>
                </div>
              );
            })}
          </div>

          {activePoint.memo && (
            <p className="rh-snapshot-memo">“{activePoint.memo}”</p>
          )}
        </div>
      )}
    </div>
  );
}
