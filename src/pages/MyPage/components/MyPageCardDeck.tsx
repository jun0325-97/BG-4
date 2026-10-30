// src/pages/MyPage/components/MyPageCardDeck.tsx
// 🃏 마이페이지 상단 올인원 홀로그램 글래스 카드덱

import { useMemo, useState, useRef, CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { Member } from "../../../types";
import { getTitleByRank } from "../../../utils/getTitleByRank";
import {
  calculateMemberStats,
  calculateSpecialBadges,
} from "../../../utils/calculateMemberStats";
import GrainAura from "./GrainAura";
import "./MyPageCardDeck.scss";

import imgRed from "../../../assets/images/img-red-2.png";
import imgBlue from "../../../assets/images/img-blue-2.png";
import imgGreen from "../../../assets/images/img-green-2.png";
import imgYellow from "../../../assets/images/img-yellow-2.png";

const CHARACTER_IMAGES: Record<string, string> = {
  red: imgRed,
  blue: imgBlue,
  green: imgGreen,
  yellow: imgYellow,
};

const PALETTE: Record<
  string,
  { main: string; glow: string; tint: string; border: string; dark: string }
> = {
  red: {
    main: "#fd5a46",
    glow: "rgba(253, 90, 70, 0.4)",
    tint: "rgba(253, 90, 70, 0.12)",
    border: "rgba(253, 90, 70, 0.35)",
    dark: "#b8301f",
  },
  blue: {
    main: "#058cd7",
    glow: "rgba(5, 140, 215, 0.4)",
    tint: "rgba(5, 140, 215, 0.12)",
    border: "rgba(5, 140, 215, 0.35)",
    dark: "#035a8c",
  },
  green: {
    main: "#00995e",
    glow: "rgba(0, 153, 94, 0.4)",
    tint: "rgba(0, 153, 94, 0.12)",
    border: "rgba(0, 153, 94, 0.35)",
    dark: "#00633d",
  },
  yellow: {
    main: "#ffb433",
    glow: "rgba(255, 180, 51, 0.45)",
    tint: "rgba(255, 180, 51, 0.14)",
    border: "rgba(255, 180, 51, 0.4)",
    dark: "#a86b00",
  },
};

interface MyPageCardDeckProps {
  currentMemberColor: string;
  dynamicMembers: Member[];
  records: any[];
  boardGames: any[];
}

export default function MyPageCardDeck({
  currentMemberColor,
  dynamicMembers,
  records,
  boardGames,
}: MyPageCardDeckProps) {
  const navigate = useNavigate();

  // 1. 승률 기준 1위~4위 순서로 정렬 및 통계/장르 칭호 산출
  const rankedMembers = useMemo(() => {
    return [...dynamicMembers]
      .sort((a, b) => b.winRate - a.winRate)
      .map((m, index) => {
        const rank = index + 1;
        const rankInfo = getTitleByRank(rank);
        const stats = calculateMemberStats(m.id, records, boardGames, dynamicMembers);
        const specialBadges = calculateSpecialBadges(m.id, dynamicMembers, boardGames, records);
        return {
          ...m,
          rank,
          rankInfo,
          stats,
          specialBadges,
          palette: PALETTE[m.color] || PALETTE.blue,
        };
      });
  }, [dynamicMembers, records, boardGames]);

  // 현재 URL 멤버가 랭킹 배열에서 몇 번째 인덱스인지
  const activeIndex = useMemo(() => {
    const idx = rankedMembers.findIndex((m) => m.color === currentMemberColor);
    return idx >= 0 ? idx : 0;
  }, [rankedMembers, currentMemberColor]);

  const [dragDx, setDragDx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);

  // 현재 활성화된 뱃지 정보 (카드 경계 내 안전 팝오버용)
  const activeBadgeInfo = useMemo(() => {
    if (!activeTooltip) return null;
    for (const m of rankedMembers) {
      for (const b of m.specialBadges) {
        if (`${m.id}-${b.key}` === activeTooltip) {
          return { memberId: m.id, badge: b };
        }
      }
    }
    return null;
  }, [activeTooltip, rankedMembers]);

  const containerRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<{ x: number; y: number; time: number; moved: boolean } | null>(null);

  // 멤버 변경 함수 (URL 교체 -> 마이페이지 전체 데이터 동기화)
  const switchMember = (nextIdx: number) => {
    setActiveTooltip(null);
    if (nextIdx < 0 || nextIdx >= rankedMembers.length) return;
    const targetMember = rankedMembers[nextIdx];
    if (targetMember && targetMember.color !== currentMemberColor) {
      if ("vibrate" in navigator) navigator.vibrate?.(12);
      navigate(`/mypage/${targetMember.color}`, { replace: true });
    }
  };

  // 스와이프 제스처
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStart.current = {
      x: e.clientX,
      y: e.clientY,
      time: performance.now(),
      moved: false,
    };
    setIsDragging(true);
    containerRef.current?.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStart.current) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;

    // 수직 스크롤 의도 시 드래그 취소
    if (!dragStart.current.moved && Math.abs(dy) > Math.abs(dx) * 1.5 && Math.abs(dy) > 8) {
      dragStart.current = null;
      setIsDragging(false);
      setDragDx(0);
      return;
    }

    dragStart.current.moved = true;
    setDragDx(dx);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStart.current) return;
    const dx = e.clientX - dragStart.current.x;
    const dt = performance.now() - dragStart.current.time;
    const wasMoved = dragStart.current.moved && Math.abs(dx) > 10;

    if (wasMoved) {
      const isFlick = Math.abs(dx) > 30 && dt < 280;
      if (Math.abs(dx) > 45 || isFlick) {
        if (dx < 0 && activeIndex < rankedMembers.length - 1) {
          switchMember(activeIndex + 1);
        } else if (dx > 0 && activeIndex > 0) {
          switchMember(activeIndex - 1);
        }
      }
    } else {
      // 탭한 카드로 전환
      const cardEl = (e.target as HTMLElement).closest<HTMLElement>("[data-deck-index]");
      if (cardEl) {
        const clickedIdx = Number(cardEl.dataset.deckIndex);
        if (clickedIdx !== activeIndex) {
          switchMember(clickedIdx);
        }
      }
    }

    dragStart.current = null;
    setIsDragging(false);
    setDragDx(0);
    try {
      containerRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // noop
    }
  };

  if (rankedMembers.length === 0) return null;

  const currentMember = rankedMembers[activeIndex] || rankedMembers[0];

  return (
    <div className="mypage-card-deck">
      {/* 1. 상단 크루 멤버 전환 바 */}
      <div className="deck-nav-bar">
        <div className="deck-tag">
          <Sparkles size={13} className="deck-sparkle" />
          <span>CREW CARD DECK</span>
        </div>

        {/* 1위~4위 순서로 탭 제공 */}
        <div className="deck-tabs" role="tablist">
          {rankedMembers.map((m, idx) => {
            const isTabActive = idx === activeIndex;
            return (
              <button
                key={m.id}
                role="tab"
                aria-selected={isTabActive}
                className={`deck-tab ${isTabActive ? "active" : ""}`}
                onClick={() => switchMember(idx)}
                style={
                  isTabActive
                    ? ({ "--active-color": m.palette.main } as CSSProperties)
                    : undefined
                }
              >
                <span className="tab-rank-num">#{m.rank}</span>
                <span className="tab-name">{m.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. 카드 스테이지 (글래스모피즘 + 그레인 + 영롱한 홀로그램 포일) */}
      <div
        ref={containerRef}
        className={`deck-stage ${isDragging ? "is-dragging" : ""}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
      >
        {/* 뒤쪽 앰비언트 백라이트 */}
        <div
          className="deck-ambient-glow"
          style={{ backgroundColor: currentMember.palette.main }}
        />

        {rankedMembers.map((member, idx) => {
          const offset = idx - activeIndex;
          const isActive = offset === 0;
          const isNear = Math.abs(offset) <= 1;

          if (!isNear) return null;

          const isFirstRank = member.rank === 1;

          const cardStyle = {
            "--card-c": member.palette.main,
            "--card-glow": member.palette.glow,
            "--card-tint": member.palette.tint,
            "--card-border": member.palette.border,
            "--card-dark": member.palette.dark,
            transform: `translate3d(calc(-50% + ${offset * 86}% + ${dragDx}px), 0, 0) scale(${
              isActive ? 1 : 0.86
            }) rotate(${offset * 3.5}deg)`,
            opacity: isActive ? 1 : 0.45,
            zIndex: isActive ? 10 : 5,
          } as CSSProperties;

          return (
            <div
              key={member.id}
              data-deck-index={idx}
              className={`deck-card ${isActive ? "is-active" : ""} ${
                isFirstRank ? "is-rank1" : ""
              }`}
              style={cardStyle}
            >
              {/* 내부 콘텐츠 래퍼: 드래그 transform과 애니메이션 분리로 렉 100% 제거 */}
              <div className="deck-card__content">
                {/* ✨ A. 무지개 홀로그램 포일 레이어 (가벼운 오팔 프리즘) */}
                <div className="deck-card__holo-foil" />

                {/* ✨ B. 대각선 액체 광택 스윕 (가벼운 스윕 광택) */}
                <div className="deck-card__holo-sweep" />

                {/* 1위 카드 전용 스파클 펄 */}
                {isFirstRank && isActive && (
                  <div className="deck-card__sparkles" aria-hidden>
                    <span className="sparkle s1">✦</span>
                    <span className="sparkle s2">✦</span>
                    <span className="sparkle s3">✦</span>
                  </div>
                )}

                {/* 카드 상단: 순위 + 칭호 & 장르 칭호 */}
                <div className="deck-card__header">
                  <div className="rank-capsule">
                    <span className="rank-num">#{member.rank}</span>
                    <span className="rank-title">
                      {member.rankInfo.emoji} {member.rankInfo.title}
                    </span>
                  </div>
                  <div className="genre-capsule">{member.stats.genreTitle}</div>
                </div>

                {/* 카드 중앙: 3D 과일 캐릭터 & 은은한 그레인 그라데이션 오라 SVG */}
                <div className="deck-card__character-area">
                  <GrainAura color={member.palette.main} memberId={member.id} />
                  <img
                    src={CHARACTER_IMAGES[member.color]}
                    alt={member.name}
                    className="char-img"
                    draggable={false}
                  />
                </div>

                {/* 카드 정보: 이름 & 승률 */}
                <div className="deck-card__info">
                  <h2 className="member-name">{member.name}</h2>
                  <div className="win-badge">
                    <span className="win-label">WIN</span>
                    <strong className="win-rate">{member.winRate}%</strong>
                  </div>
                </div>

                {/* 🏅 특별 뱃지 목록 (가볍고 쨍한 클린 화이트 캡슐, backdrop-filter 0-cost) */}
                {member.specialBadges.length > 0 && (
                  <div className="deck-card__badges-area">
                    <div className="deck-badges-list">
                      {member.specialBadges.map((badge) => {
                        const isSelected = activeTooltip === `${member.id}-${badge.key}`;
                        return (
                          <button
                            key={badge.key}
                            type="button"
                            className={`deck-badge ${isSelected ? "is-selected" : ""}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveTooltip((prev) =>
                                prev === `${member.id}-${badge.key}`
                                  ? null
                                  : `${member.id}-${badge.key}`
                              );
                            }}
                          >
                            <span className="badge-emoji">{badge.emoji}</span>
                            <span className="badge-label">{badge.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 카드 하단 글래스 스탯 스트립 */}
                <div className="deck-card__stats">
                  <div className="stat-box">
                    <span className="label">종합 승률</span>
                    <b className="val highlight">{member.stats.overallWinRate}%</b>
                  </div>
                  <div className="stat-divider" />
                  <div className="stat-box">
                    <span className="label">총 플레이</span>
                    <b className="val">{member.stats.totalPlays}판</b>
                  </div>
                  <div className="stat-divider" />
                  <div className="stat-box">
                    <span className="label">최대 연승</span>
                    <b className="val streak">
                      {member.stats.maxStreak > 0 ? `${member.stats.maxStreak}연승` : "0연승"}
                    </b>
                  </div>
                </div>
              </div>

              {/* 🛡️ 카드 경계를 절대 벗어나지 않는 안전 팝오버 (Direct child of .deck-card) */}
              {activeBadgeInfo && activeBadgeInfo.memberId === member.id && (
                <>
                  <div
                    className="deck-badge-backdrop"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveTooltip(null);
                    }}
                  />
                  <div
                    className="deck-badge-safe-popover"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="popover-header">
                      <div className="popover-title-row">
                        <span className="popover-emoji">{activeBadgeInfo.badge.emoji}</span>
                        <strong className="popover-title">{activeBadgeInfo.badge.label}</strong>
                        <span
                          className="popover-tag"
                          style={{
                            color: member.palette.dark,
                            backgroundColor: member.palette.tint,
                            borderColor: member.palette.border,
                          }}
                        >
                          특별 뱃지
                        </span>
                      </div>
                      <button
                        type="button"
                        className="popover-close-btn"
                        aria-label="닫기"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveTooltip(null);
                        }}
                      >
                        ✕
                      </button>
                    </div>
                    <p className="popover-desc">{activeBadgeInfo.badge.tooltip}</p>
                    <div
                      className="popover-arrow"
                      style={{
                        borderColor: member.palette.border,
                      }}
                    />
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* 3. 하단 스와이프 안내 힌트 */}
      <div className="deck-swipe-hint">
        <span className="hint-arrow">←</span>
        <span>좌우로 밀어서 다른 멤버 보기</span>
        <span className="hint-arrow">→</span>
      </div>
    </div>
  );
}
