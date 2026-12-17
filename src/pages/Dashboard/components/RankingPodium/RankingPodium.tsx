import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { Member } from "../../../../types";
import {
  RECENT_GATHERING_COUNT,
  SeasonFilter,
  sortRankedMembers,
} from "../../../../utils/calculateWinRates";
import "./RankingPodium.scss";

import imgRed from "../../../../assets/images/img-red-2.png";
import imgBlue from "../../../../assets/images/img-blue-2.png";
import imgGreen from "../../../../assets/images/img-green-2.png";
import imgYellow from "../../../../assets/images/img-yellow-2.png";

const CHARACTER_IMAGES: Record<string, string> = {
  red: imgRed,
  blue: imgBlue,
  green: imgGreen,
  yellow: imgYellow,
};

// 포디움 높이 (px) [1등, 2등, 3등, 4등]
const PODIUM_HEIGHTS = [140, 110, 85, 65];
// 시상대 렌더링 순서: 3등, 1등, 2등, 4등 (왼쪽부터)
const DISPLAY_ORDER = [2, 0, 1, 3];
// 4등 -> 3등 -> 2등 -> 1등 순으로 은은하게 솟아오르는 딜레이
const STAGGER_BY_RANK_IDX = [0.14, 0.1, 0.06, 0.02];

interface AnimatedRateProps {
  value: number;
  reducedMotion: boolean;
}

function AnimatedRate({ value, reducedMotion }: AnimatedRateProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    if (reducedMotion || prevRef.current === value) {
      setDisplayValue(value);
      prevRef.current = value;
      return;
    }

    const from = prevRef.current;
    const to = value;
    const duration = 360;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(from + (to - from) * eased));

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = to;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, reducedMotion]);

  return <span className="rate-value">{displayValue}%</span>;
}

interface RankingPodiumProps {
  members: Member[];
  season?: SeasonFilter;
  onSeasonChange?: (next: SeasonFilter) => void;
  seasonYearLabel?: string;
  filteredCount?: number;
}

export default function RankingPodium({
  members,
  season = "all",
  onSeasonChange,
  seasonYearLabel = "올해",
  filteredCount,
}: RankingPodiumProps) {
  const navigate = useNavigate();
  const shouldReduceMotion = !!useReducedMotion();

  const sorted = sortRankedMembers(members);

  const seasonOptions: { key: SeasonFilter; label: string }[] = [
    { key: "all", label: "전체" },
    { key: "year", label: seasonYearLabel },
    { key: "recent", label: "최근 폼" },
  ];

  const captionText =
    season === "recent"
      ? `최근 ${filteredCount ?? RECENT_GATHERING_COUNT}모임 승률`
      : season === "year"
      ? `${seasonYearLabel} 시즌 승률`
      : "누적 승률 기준";

  return (
    <div className="podium-card">
      <div className="podium-card__topbar">
        <div className="podium-card__header">
          <span className="podium-card__title">🏆 크루 랭킹</span>
          <span className="podium-card__sub">{captionText}</span>
        </div>

        {onSeasonChange && (
          <div className="podium-season-tabs" role="tablist" aria-label="랭킹 시즌 필터">
            {seasonOptions.map((opt) => {
              const isActive = season === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`season-tab ${isActive ? "is-active" : ""}`}
                  onClick={() => onSeasonChange(opt.key)}
                >
                  {isActive && (
                    <motion.span
                      layoutId="podium-season-active-pill"
                      className="season-tab__pill"
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 380, damping: 32 }
                      }
                    />
                  )}
                  <span className="season-tab__label">{opt.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <LayoutGroup id="ranking-podium-stage">
        <div className="podium-stage">
          {DISPLAY_ORDER.map((rankIdx) => {
            const player = sorted[rankIdx];
            if (!player) return null;

            const rank = rankIdx + 1;
            const height = PODIUM_HEIGHTS[rankIdx];
            const isFirst = rank === 1;
            const delay = STAGGER_BY_RANK_IDX[rankIdx] ?? 0;

            return (
              <div
                key={`slot-${rank}`}
                className={`podium-slot${isFirst ? " podium-slot--first" : ""}`}
              >
                <motion.div
                  key={player.id}
                  layout={shouldReduceMotion ? false : "position"}
                  layoutId={shouldReduceMotion ? undefined : `podium-char-${player.id}`}
                  className={`podium-char${isFirst ? " podium-char--first" : ""}`}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={
                    shouldReduceMotion
                      ? { duration: 0 }
                      : {
                          layout: {
                            type: "spring",
                            stiffness: 230,
                            damping: 27,
                            mass: 0.9,
                          },
                          opacity: { duration: 0.35, delay, ease: "easeOut" },
                          y: {
                            type: "spring",
                            stiffness: 240,
                            damping: 24,
                            delay,
                          },
                        }
                  }
                  onClick={() => navigate(`/mypage/${player.color}`)}
                  style={{ cursor: "pointer" }}
                  whileHover={shouldReduceMotion ? undefined : { y: -4 }}
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
                >
                  <div className="podium-char__rate" data-color={player.color}>
                    <span className="rate-label">WIN</span>
                    <AnimatedRate
                      value={player.winRate}
                      reducedMotion={shouldReduceMotion}
                    />
                  </div>

                  <div
                    className="podium-char__img-wrap"
                    style={{ ["--float-delay" as string]: `${rankIdx * 0.35}s` }}
                  >
                    <img
                      src={CHARACTER_IMAGES[player.color]}
                      alt={player.name}
                      className="podium-char__img"
                      draggable={false}
                    />
                  </div>

                  <div className="podium-char__info">
                    <span className="podium-char__name">{player.name}</span>
                  </div>
                </motion.div>

                <motion.div
                  className="podium-block"
                  data-color={player.color}
                  style={{ height, transformOrigin: "bottom" }}
                  initial={shouldReduceMotion ? false : { scaleY: 0.72, opacity: 0 }}
                  animate={{ scaleY: 1, opacity: 1 }}
                  transition={
                    shouldReduceMotion
                      ? { duration: 0 }
                      : {
                          scaleY: {
                            type: "spring",
                            stiffness: 210,
                            damping: 26,
                            delay,
                          },
                          opacity: { duration: 0.28, delay, ease: "easeOut" },
                        }
                  }
                >
                  <div className="podium-block__front">
                    <span className="podium-block__rank">{rank}</span>
                  </div>
                  <div className="podium-block__side" />
                  <div className="podium-block__top" />
                </motion.div>
              </div>
            );
          })}
        </div>
      </LayoutGroup>
    </div>
  );
}
