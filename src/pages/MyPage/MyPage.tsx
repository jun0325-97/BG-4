// src/pages/MyPage/MyPage.tsx

import { useState, useMemo } from "react";
import { useParams, Navigate, useNavigate } from "react-router-dom";
import { Settings, ChevronRight } from "lucide-react";
import {
  Radar,
  RadarChart,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
} from "recharts";
import { useStore } from "../../store/useStore";
import { useAuthStore } from "../../store/useAuthStore";
import { getKoreanName } from "../../utils/getKoreanName";
import { getDynamicMembers } from "../../utils/calculateWinRates";
import PageTransition from "../../components/common/PageTransition";
import ScrollReveal from "../../components/common/ScrollReveal";
import { motion } from "framer-motion";
import MyPageCardDeck from "./components/MyPageCardDeck";
import "./MyPage.scss";



import { calculateMemberStats } from "../../utils/calculateMemberStats";

// 차트 색상을 멤버 고유색에 맞추기 위한 매핑 (정제된 에디토리얼 채도)
const THEME_COLORS = {
  red: "#f05643",
  blue: "#257bf4",
  green: "#12a167",
  yellow: "#e59a18",
};

export default function MyPage() {
  const [isEditingFavorite, setIsEditingFavorite] = useState(false);
  const { memberId } = useParams<{ memberId: string }>();
  const navigate = useNavigate();
  const { members, records, boardGames, updateMemberFavoriteGame } = useStore();
  const { user } = useAuthStore();
  const member = members.find((m) => m.color === memberId);

  const stats = useMemo(
    () => member ? calculateMemberStats(member.id, records, boardGames, members) : null,
    [member, records, boardGames, members]
  );

  // 5단계 배경 오각형 링(20~100) + 중앙점(0) 레이어용 데이터
  const radarChartData = useMemo(
    () =>
      stats
        ? stats.radar.map((item) => ({
            ...item,
            r100: 100,
            r80: 80,
            r60: 60,
            r40: 40,
            r20: 20,
            r0: 0,
          }))
        : [],
    [stats]
  );

  const dynamicMembers = useMemo(() => getDynamicMembers(members, records), [members, records]);

  if (!member || !stats) return <Navigate to="/" replace />;

  const chartColor = THEME_COLORS[member.color as keyof typeof THEME_COLORS];

  // 꼭짓점과 겹치지 않으면서 시원하게 읽히도록 오각형 방향별 오프셋 적용
  const renderRadarAngleTick = (props: {
    x?: string | number;
    y?: string | number;
    index?: number;
    payload?: { value?: string };
  }) => {
    const x = Number(props.x ?? 0);
    const y = Number(props.y ?? 0);
    const idx = props.index ?? 0;
    const label = props.payload?.value ?? "";

    // 0: 심리(상), 1: 전략(우상), 2: 순발력(우하), 3: 운(좌하), 4: 추리(좌상)
    let dx = 0;
    let dy = 0;
    let anchor: "middle" | "start" | "end" = "middle";

    if (idx === 0) {
      dy = -8;
      anchor = "middle";
    } else if (idx === 1) {
      dx = 9;
      dy = 4;
      anchor = "start";
    } else if (idx === 2) {
      dx = 6;
      dy = 15;
      anchor = "middle";
    } else if (idx === 3) {
      dx = -6;
      dy = 15;
      anchor = "middle";
    } else if (idx === 4) {
      dx = -9;
      dy = 4;
      anchor = "end";
    }

    return (
      <text
        x={x + dx}
        y={y + dy}
        textAnchor={anchor}
        fill="#16171B"
        fontSize={13.5}
        fontWeight={700}
        letterSpacing="-0.02em"
      >
        {label}
      </text>
    );
  };

  const currentUsername = user?.email?.split("@")[0] || "";
  const currentKoreanName = getKoreanName(currentUsername);
  const isMe = member.name === currentKoreanName;

  const favoriteGameObj = member.favoriteGameId
    ? boardGames.find((g) => g.id === member.favoriteGameId)
    : null;
  const favoriteGameName = favoriteGameObj ? favoriteGameObj.name : "아직 설정되지 않음";

  const handleFavoriteChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newId = e.target.value === "" ? null : e.target.value;
    try {
      await updateMemberFavoriteGame(member.id, newId);
      setIsEditingFavorite(false);
    } catch (err) {
      console.error(err);
      alert("최애 게임 저장에 실패했습니다. DB에 favorite_game_id 컬럼이 있는지 확인해주세요.");
    }
  };

  return (
    <PageTransition>
      <div className="mypage-container">
      {/* 🃏 올인원 홀로그램 글래스 카드덱 (스와이프 시 멤버/페이지 전체 전환) */}
      <MyPageCardDeck
        currentMemberColor={member.color}
        dynamicMembers={dynamicMembers}
        records={records}
        boardGames={boardGames}
      />

      {/* 멤버 전환 시 부드러운 스위칭 래퍼 */}
      <motion.div
        key={member.id}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: "easeOut" }}
        className="mypage-details-wrapper"
      >

      {/* 🌟 장르별 승률 레이더 차트 (위젯) */}
      <ScrollReveal>
      <section className="chart-section-ios">
        <h2 className="section-title">장르별 승률 분석</h2>
        {stats.totalPlays === 0 ? (
          <div className="chart-empty">
            <span className="chart-empty__icon">🎲</span>
            <p className="chart-empty__text">아직 플레이 기록이 없어요</p>
            <p className="chart-empty__sub">게임을 플레이하면 장르별 승률을 분석해드릴게요!</p>
          </div>
        ) : (
          <>
            <div className="radar-wrapper">
              <ResponsiveContainer width="100%" height={268}>
                <RadarChart
                  cx="50%"
                  cy="51%"
                  outerRadius="64%"
                  startAngle={90}
                  endAngle={-270}
                  data={radarChartData}
                >
                  <PolarRadiusAxis
                    angle={90}
                    domain={[0, 100]}
                    tick={false}
                    axisLine={false}
                  />

                  {/* 안 채워진 영역도 또렷하게 구분되는 5단계 교차 톤 오각형 배경 */}
                  <Radar
                    dataKey="r100"
                    stroke="rgba(15, 23, 42, 0.15)"
                    strokeWidth={1.15}
                    fill="#DFE3ED"
                    fillOpacity={1}
                    isAnimationActive={false}
                  />
                  <Radar
                    dataKey="r80"
                    stroke="rgba(15, 23, 42, 0.075)"
                    strokeWidth={0.9}
                    fill="#ECEFF6"
                    fillOpacity={1}
                    isAnimationActive={false}
                  />
                  <Radar
                    dataKey="r60"
                    stroke="rgba(15, 23, 42, 0.075)"
                    strokeWidth={0.9}
                    fill="#DFE3ED"
                    fillOpacity={1}
                    isAnimationActive={false}
                  />
                  <Radar
                    dataKey="r40"
                    stroke="rgba(15, 23, 42, 0.075)"
                    strokeWidth={0.9}
                    fill="#ECEFF6"
                    fillOpacity={1}
                    isAnimationActive={false}
                  />
                  <Radar
                    dataKey="r20"
                    stroke="rgba(15, 23, 42, 0.075)"
                    strokeWidth={0.9}
                    fill="#DFE3ED"
                    fillOpacity={1}
                    isAnimationActive={false}
                  />

                  {/* 중앙 기준 포인트 */}
                  <Radar
                    dataKey="r0"
                    stroke="none"
                    fill="none"
                    isAnimationActive={false}
                    dot={(dotProps: { cx?: number; cy?: number; index?: number }) => {
                      const { cx, cy, index = 0 } = dotProps;
                      if (index !== 0 || cx == null || cy == null) {
                        return <g key={`center-skip-${index}`} />;
                      }
                      return (
                        <circle
                          key="radar-center-dot"
                          cx={cx}
                          cy={cy}
                          r={3.2}
                          fill={chartColor}
                        />
                      );
                    }}
                  />

                  <PolarAngleAxis
                    dataKey="genre"
                    tick={renderRadarAngleTick}
                  />

                  {/* 실제 멤버 승률 게이지 레이더 */}
                  <Radar
                    name={member.name}
                    dataKey="win"
                    stroke={chartColor}
                    strokeWidth={2.35}
                    fill={chartColor}
                    fillOpacity={0.24}
                    dot={(dotProps: {
                      cx?: number;
                      cy?: number;
                      index?: number;
                      value?: number;
                    }) => {
                      const { cx, cy, index = 0, value = 0 } = dotProps;
                      if (cx == null || cy == null || value <= 0) {
                        return <g key={`radar-dot-empty-${index}`} />;
                      }
                      return (
                        <circle
                          key={`radar-dot-${index}`}
                          cx={cx}
                          cy={cy}
                          r={4.2}
                          fill={chartColor}
                          stroke="#ffffff"
                          strokeWidth={2}
                        />
                      );
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>

            {/* 🌟 승률 순위별 장르 콤팩트 요약 리스트 */}
            <div className="genre-rank-list">
              {stats.genreDetails.map((item, index) => (
                <div key={item.category} className="genre-rank-row">
                  <div className="genre-label-wrap">
                    <span className="rank-num">{index + 1}.</span>
                    <span className="cat-name">{item.category}</span>
                    <span className="score-val">
                      {item.plays > 0 ? `${item.score}%` : "-"}
                    </span>
                  </div>

                  <div className="game-tags-row">
                    {item.games.map((gName, gIdx) => (
                      <span key={gIdx} className={`game-chip ${item.hasUserPlayed ? "played" : "preset"}`}>
                        {gName}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
      </ScrollReveal>

      {/* 기본 스탯 영역은 헤더로 통합되었으므로 삭제됨 (stats-grid) */}

      <ScrollReveal delay={0.1}>
      <div className="ios-widget-card favorite-game-widget">
        <div className="favorite-game-header">
          <span className="label">최애 게임</span>
          {isMe && (
            <button
              className="edit-favorite-btn"
              onClick={() => setIsEditingFavorite(!isEditingFavorite)}
              aria-label="최애 게임 설정"
            >
              <Settings size={14} />
            </button>
          )}
        </div>

        {isEditingFavorite ? (
          <select
            value={member.favoriteGameId || ""}
            onChange={handleFavoriteChange}
            className="favorite-game-select"
            autoFocus
            onBlur={() => setIsEditingFavorite(false)}
          >
            <option value="">선택하지 않음</option>
            {[...boardGames].sort((a, b) => a.name.localeCompare(b.name, 'ko')).map((g) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </select>
        ) : (
          <div className="favorite-game-display">
            {favoriteGameObj?.imageUrl && (
              <img
                src={favoriteGameObj.imageUrl}
                alt={favoriteGameName}
                className="favorite-game-thumb"
              />
            )}
            <span className="value highlight-game">
              {member.favoriteGameId ? ` ${favoriteGameName}` : "선택하지 않음"}
            </span>
          </div>
        )}
      </div>
      </ScrollReveal>



      {/* 💡 새로 추가된: 내 책장 보기 버튼 */}
      <ScrollReveal delay={0.2}>
      <section className="action-section-ios">
        <button
          className="library-link-btn"
          onClick={() => navigate(`/library?owner=${member.color}`)}
        >
          <span>{member.name}님이 보유한 보드게임 보기</span>
          <div className="btn-icon">
            <ChevronRight size={18} />
          </div>
        </button>
      </section>
      </ScrollReveal>
      </motion.div>
      </div>
    </PageTransition>
  );
}
