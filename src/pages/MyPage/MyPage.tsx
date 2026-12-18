// src/pages/MyPage/MyPage.tsx

import { useState, useMemo } from "react";
import { useParams, Navigate, useNavigate } from "react-router-dom";
import { Settings, ChevronRight } from "lucide-react";
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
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
    [member?.id, records, boardGames, members]
  );

  const dynamicMembers = useMemo(() => getDynamicMembers(members, records), [members, records]);

  if (!member || !stats) return <Navigate to="/" replace />;

  const chartColor = THEME_COLORS[member.color as keyof typeof THEME_COLORS];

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
              <ResponsiveContainer width="100%" height={252}>
                <RadarChart cx="50%" cy="50%" outerRadius="62%" data={stats.radar}>
                  <PolarGrid stroke="rgba(15, 23, 42, 0.07)" />
                  <PolarAngleAxis
                    dataKey="genre"
                    tick={{ fill: "#475569", fontSize: 11.5, fontWeight: 600 }}
                  />
                  <Radar
                    name={member.name}
                    dataKey="win"
                    stroke={chartColor}
                    strokeWidth={2}
                    fill={chartColor}
                    fillOpacity={0.22}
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
