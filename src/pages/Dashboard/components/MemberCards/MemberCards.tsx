// src/pages/Dashboard/components/MemberCards/MemberCards.tsx

import { useNavigate } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { useStore } from "../../../../store/useStore";
import { Member } from "../../../../types";
import { getTitleByRank } from "../../../../utils/getTitleByRank";
import { sortRankedMembers } from "../../../../utils/calculateWinRates";
import "./MemberCards.scss";

interface MemberCardsProps {
  members: Member[];
}

export default function MemberCards({ members }: MemberCardsProps) {
  const navigate = useNavigate();
  const { boardGames } = useStore();

  // 1. 게임 최다 소유자 찾기
  const gameCounts = boardGames.reduce((acc, game) => {
    if (game.ownerId) {
      acc[game.ownerId] = (acc[game.ownerId] || 0) + 1;
    }
    return acc;
  }, {} as Record<string, number>);
  const maxGames = Math.max(...Object.values(gameCounts), 0);
  const topOwners = maxGames > 0
    ? Object.entries(gameCounts).filter(([_, count]) => count === maxGames).map(([id]) => id)
    : [];

  // 승률 및 동점 타이브레이커 기준 내림차순 정렬 → 시상대와 100% 동일한 순위 보장
  const ranked = sortRankedMembers(members).map((member, index) => {
    const rankInfo = getTitleByRank(index + 1);

    const labels: { text: string; type: "rank" | "special" }[] = [];

    labels.push({
      text: `${rankInfo.emoji} ${rankInfo.title}`,
      type: "rank",
    });

    if (topOwners.includes(member.id)) {
      labels.push({ text: "💰 게임 대주주", type: "rank" });
    }

    return {
      ...member,
      rank: index + 1,
      labels,
    };
  });

  return (
    <div className="member-cards">
      {ranked.map((member) => (
        <button
          key={member.id}
          className="member-card"
          data-color={member.color}
          onClick={() => navigate(`/mypage/${member.color}`)}
        >
          <div className="member-card__top">
            <span className="member-card__meta">
              <span className="member-card__dot" />
              <span>#{member.rank} · {member.winRate}%</span>
            </span>
            <span className="member-card__arrow-circle" aria-hidden="true">
              <ArrowUpRight className="member-card__arrow" strokeWidth={1.8} />
            </span>
          </div>

          <span className="member-card__name">{member.name}</span>

          <div className="member-card__labels">
            {member.labels.map((label, idx) => (
              <span
                key={idx}
                className={`member-card__label member-card__label--${label.type}`}
              >
                {label.text}
              </span>
            ))}
          </div>
        </button>
      ))}
    </div>
  );
}
