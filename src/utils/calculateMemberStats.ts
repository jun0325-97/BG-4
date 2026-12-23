// src/utils/calculateMemberStats.ts
// 마이페이지 및 대시보드 크루 카드에서 공유하는 멤버별 세부 통계 계산 유틸

import { isRatedPlayLog } from "./calculateWinRates";

// 레퍼런스 오각형 시계방향 순서: 심리(상) -> 전략(우상) -> 순발력(우하) -> 운(좌하) -> 추리(좌상)
export const RADAR_CATEGORIES = ["심리", "전략", "순발력", "운", "추리"] as const;
export type RadarCategory = (typeof RADAR_CATEGORIES)[number];

const GENRE_TO_RADAR: Record<string, RadarCategory> = {
  "마피아/블러핑": "심리",
  "전략/수싸움": "전략",
  "엔진/덱빌딩": "전략",
  "퍼즐/타일놓기": "전략",
  "파티/순발력": "순발력",
  "주사위/운": "운",
  "카드게임": "운",
  "기타": "운",
  "방탈출/추리": "추리",
  "테마/머더미스터리": "추리",
};

// 기존 DB 장르와 실제 게임 메커니즘(경매·블러핑 / 주사위·배팅 / 피지컬·순발력)이 다를 때 정밀 보정
const GAME_RADAR_OVERRIDES: Record<string, RadarCategory> = {
  // 심리: 경매·블러핑·정체은닉·눈치싸움
  "모던 아트": "심리",
  "태양신 라": "심리",
  "아발론": "심리",
  "레지스탕스 아발론": "심리",
  "시타델": "심리",
  "페루도": "심리",
  "챠오챠오": "심리",
  "뱅!": "심리",
  "사보타지": "심리",
  "인사이드 잡": "심리",
  "고스트": "심리",
  "젝스님트": "심리",
  // 운: 주사위·배팅·운빨·레이싱
  "라스베가스": "운",
  "야단법석 달리기": "운",
  "태양신 라 다이스": "운",
  "핫스트릭": "운",
  "요트 다이스": "운",
  "요트 더 다이스": "운",
  "크베들린부르크의 돌팔이 약장수": "운",
  "카멜업": "운",
  "카멜업 카드 게임": "운",
  "달무티": "운",
  // 순발력: 피지컬·순발력·기억 파티
  "클라스크": "순발력",
  "할리갈리": "순발력",
  "정글스피드": "순발력",
  "도블": "순발력",
  "5초 준다": "순발력",
  "치킨차차": "순발력",
  "모자가 아니잖아": "순발력",
  "마법의 미로": "순발력",
};

export function resolveRadarCategory(game?: {
  name?: string;
  genre?: string;
}): RadarCategory | undefined {
  if (!game) return undefined;
  const cleanName = (game.name || "").trim();
  if (cleanName && GAME_RADAR_OVERRIDES[cleanName]) {
    return GAME_RADAR_OVERRIDES[cleanName];
  }
  return game.genre ? GENRE_TO_RADAR[game.genre] : undefined;
}

export interface MemberDetailedStats {
  radar: { genre: string; win: number }[];
  genreDetails: {
    category: string;
    plays: number;
    score: number;
    games: string[];
    hasUserPlayed: boolean;
  }[];
  overallWinRate: number;
  playTime: number;
  totalPlays: number;
  totalRatedPlays: number;
  totalWins: number;
  favoriteGame: string;
  maxStreak: number;
  genreTitle: string;
}

export function calculateMemberStats(
  memberId: string,
  records: any[],
  boardGames: any[],
  members: any[]
): MemberDetailedStats {
  const stats: Record<RadarCategory, { plays: number; wins: number }> = {
    심리: { plays: 0, wins: 0 },
    전략: { plays: 0, wins: 0 },
    순발력: { plays: 0, wins: 0 },
    운: { plays: 0, wins: 0 },
    추리: { plays: 0, wins: 0 },
  };

  const userCatGameCounts: Record<RadarCategory, Record<string, number>> = {
    심리: {},
    전략: {},
    순발력: {},
    운: {},
    추리: {},
  };

  let totalPlays = 0;
  let totalRatedPlays = 0;
  let totalPlayTime = 0;
  let totalOverallWins = 0;
  const gamePlayCounts: Record<string, number> = {};

  let currentStreak = 0;
  let maxStreak = 0;

  // 기록을 날짜순으로 오름차순 정렬하여 연승 계산
  const sortedRecords = [...records].sort((a, b) => a.date.localeCompare(b.date));

  sortedRecords.forEach((rec) => {
    rec.playLogs.forEach((log: any) => {
      const participants =
        log.participatingMembers && log.participatingMembers.length > 0
          ? log.participatingMembers
          : members.map((m: any) => m.id);
      if (!participants.includes(memberId)) return;

      const game = boardGames.find((g: any) => g.id === log.gameId);
      if (!game) return;

      totalPlays++;
      totalPlayTime += log.durationMinutes || 0;
      gamePlayCounts[game.name] = (gamePlayCounts[game.name] || 0) + 1;

      if (!isRatedPlayLog(log)) return;

      totalRatedPlays++;

      const myResult = log.results?.find((r: any) => r.memberId === memberId);
      let winValue = 0;
      let isWon = false;

      if (log.resultType === "ranked") {
        const myRank = myResult?.rank;
        if (myRank && myRank > 0) {
          const n = participants.length;
          if (n <= 1) {
            winValue = 1.0;
          } else {
            const safeRank = Math.min(myRank, n);
            winValue = Math.max(0, (n - safeRank) / (n - 1));
          }

          if (myRank === 1) {
            isWon = true;
          }
        }
      } else if (log.resultType === "winner_only") {
        if (myResult?.isWinner === true) {
          winValue = 1.0;
          isWon = true;
        }
      }

      if (isWon) {
        currentStreak++;
        if (currentStreak > maxStreak) maxStreak = currentStreak;
      } else {
        currentStreak = 0;
      }

      totalOverallWins += winValue;

      const category = resolveRadarCategory(game);
      if (category) {
        stats[category].plays++;
        stats[category].wins += winValue;
        userCatGameCounts[category][game.name] =
          (userCatGameCounts[category][game.name] || 0) + 1;
      }
    });
  });

  let bestGenre = "";
  let highestScore = -1;

  const radar = RADAR_CATEGORIES.map((category) => {
    const s = stats[category];
    const score = s.plays === 0 ? 0 : Math.round((s.wins / s.plays) * 100);

    if (s.plays > 0 && score > 0 && score > highestScore) {
      highestScore = score;
      bestGenre = category;
    }

    return { genre: category, win: score };
  });

  const genreDetails = RADAR_CATEGORIES
    .map((cat) => {
      const s = stats[cat];
      const score = s.plays === 0 ? 0 : Math.round((s.wins / s.plays) * 100);

      const userPlayed = Object.entries(userCatGameCounts[cat] || {})
        .sort((a, b) => b[1] - a[1])
        .map(([name]) => name);

      const libraryGames = boardGames
        .filter((g: any) => resolveRadarCategory(g) === cat)
        .map((g: any) => g.name);

      const gameSet = new Set<string>();
      userPlayed.forEach((n) => gameSet.add(n));
      libraryGames.forEach((n) => gameSet.add(n));

      return {
        category: cat,
        plays: s.plays,
        score,
        games: Array.from(gameSet).slice(0, 2),
        hasUserPlayed: userPlayed.length > 0,
      };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.plays - a.plays;
    });

  const overallWinRate =
    totalRatedPlays === 0 ? 0 : Math.round((totalOverallWins / totalRatedPlays) * 100);

  const GENRE_TITLES: Record<string, string> = {
    심리: "🎭 멘탈 브레이커",
    전략: "♟️ 전략적 천재",
    순발력: "⚡ 순발력 괴물",
    운: "🍀 행운의 화신",
    추리: "🔍 추리 명탐정",
  };
  const genreTitle = bestGenre ? GENRE_TITLES[bestGenre] : "🧭 보드게임 탐험가";

  let favoriteGame = "아직 없음";
  let maxCount = 0;
  Object.entries(gamePlayCounts).forEach(([name, count]) => {
    if (count > maxCount) {
      maxCount = count;
      favoriteGame = name;
    }
  });

  return {
    radar,
    genreDetails,
    overallWinRate,
    playTime: totalPlayTime,
    totalPlays,
    totalRatedPlays,
    totalWins: Math.round(totalOverallWins),
    favoriteGame,
    maxStreak,
    genreTitle,
  };
}

// ── 특별 뱃지 계산 (전체 멤버 비교 기반, 단독 1위만 부여) ─────────────────────────
export interface SpecialBadge {
  key: string;
  emoji: string;
  label: string;
  tooltip: string;
}

export function calculateSpecialBadges(
  memberId: string,
  members: any[],
  boardGames: any[],
  records: any[]
): SpecialBadge[] {
  const badges: SpecialBadge[] = [];

  if (members.length === 0 || records.length === 0) return badges;

  const memberStats: Record<
    string,
    {
      rank1: number;
      rank2: number;
      rank3: number;
      rank4: number;
      totalPlays: number;
      shortPlays: number;
      shortWins: number;
      longPlays: number;
      longWins: number;
      partyPlays: number;
      partyWins: number;
      strategyPlays: number;
      strategyWins: number;
      firstGameWins: number;
      gameWins: Record<string, number>;
    }
  > = {};

  const playerStates: Record<
    string,
    {
      currentStreak: number;
      lastRank: number;
      streakBreaks: number;
      closerWins: number;
      underdogWins: number;
      giantKiller: number;
    }
  > = {};

  members.forEach((m) => {
    memberStats[m.id] = {
      rank1: 0,
      rank2: 0,
      rank3: 0,
      rank4: 0,
      totalPlays: 0,
      shortPlays: 0,
      shortWins: 0,
      longPlays: 0,
      longWins: 0,
      partyPlays: 0,
      partyWins: 0,
      strategyPlays: 0,
      strategyWins: 0,
      firstGameWins: 0,
      gameWins: {},
    };
    playerStates[m.id] = {
      currentStreak: 0,
      lastRank: 0,
      streakBreaks: 0,
      closerWins: 0,
      underdogWins: 0,
      giantKiller: 0,
    };
  });

  const sortedRecords = [...records].sort((a, b) => a.date.localeCompare(b.date));

  const maxOverallRate = Math.max(...members.map((m) => m.winRate || 0));
  const theKing = members.find((m) => (m.winRate || 0) === maxOverallRate)?.id;

  sortedRecords.forEach((rec) => {
    const dailyLogs = rec.playLogs.filter((log: any) => isRatedPlayLog(log));

    dailyLogs.forEach((log: any, index: number) => {
      const game = boardGames.find((g) => g.id === log.gameId);
      if (!game) return;

      const duration = log.durationMinutes || 0;
      const cat = resolveRadarCategory(game);
      const isParty = cat === "순발력" || cat === "운";
      const isStrategy = cat === "전략" || cat === "추리";
      const isLastGameOfDay = index === dailyLogs.length - 1;
      const isFirstGameOfDay = index === 0;

      let anyOtherPlayerHadStreak = false;
      let theKingPlayed = false;
      let theKingWon = false;

      members.forEach((m) => {
        if (playerStates[m.id].currentStreak >= 2) anyOtherPlayerHadStreak = true;
      });

      const participants =
        log.participatingMembers && log.participatingMembers.length > 0
          ? log.participatingMembers
          : members.map((m: any) => m.id);
      if (theKing && participants.includes(theKing)) theKingPlayed = true;

      participants.forEach((pid: string) => {
        if (!memberStats[pid]) return;
        const stat = memberStats[pid];
        stat.totalPlays++;

        const myResult = log.results?.find((r: any) => r.memberId === pid);
        let isWin = false;
        let rank = 4;

        if (log.resultType === "ranked" && myResult?.rank) {
          rank = myResult.rank;
          if (rank === 1) {
            stat.rank1++;
            isWin = true;
          } else if (rank === 2) stat.rank2++;
          else if (rank === 3) stat.rank3++;
          else if (rank >= 4) stat.rank4++;
        } else if (log.resultType === "winner_only") {
          if (myResult?.isWinner) {
            stat.rank1++;
            isWin = true;
            rank = 1;
          } else {
            stat.rank4++;
            rank = 4;
          }
        }

        if (pid === theKing && isWin) theKingWon = true;

        if (isWin) {
          if (!stat.gameWins[game.id]) stat.gameWins[game.id] = 0;
          stat.gameWins[game.id]++;
        }

        if (duration <= 30) {
          stat.shortPlays++;
          if (isWin) stat.shortWins++;
        }
        if (duration >= 60) {
          stat.longPlays++;
          if (isWin) stat.longWins++;
        }
        if (isParty) {
          stat.partyPlays++;
          if (isWin) stat.partyWins++;
        }
        if (isStrategy) {
          stat.strategyPlays++;
          if (isWin) stat.strategyWins++;
        }

        const pState = playerStates[pid];
        if (isWin) {
          if (anyOtherPlayerHadStreak && pState.currentStreak < 2) pState.streakBreaks++;
          if (pState.lastRank === 4) pState.underdogWins++;
          if (isLastGameOfDay) pState.closerWins++;
          if (isFirstGameOfDay) stat.firstGameWins++;
          pState.currentStreak++;
        } else {
          pState.currentStreak = 0;
        }
        pState.lastRank = rank;
      });

      if (theKingPlayed && !theKingWon) {
        participants.forEach((pid: string) => {
          const res = log.results?.find((r: any) => r.memberId === pid);
          if (res && (res.rank === 1 || res.isWinner) && pid !== theKing) {
            playerStates[pid].giantKiller++;
          }
        });
      }
    });
  });

  const getWinRate = (wins: number, plays: number) => (plays >= 3 ? wins / plays : -1);
  const myStat = memberStats[memberId];
  if (!myStat || myStat.totalPlays === 0) return badges;

  const getOverallRate = (id: string) => members.find((m) => m.id === id)?.winRate || 0;

  const getTopId = (
    scoreMap: { id: string; score: number }[],
    minVal = 0,
    excludeIds: string[] = []
  ) => {
    const valid = scoreMap.filter((x) => x.score > minVal && !excludeIds.includes(x.id));
    if (valid.length === 0) return null;
    const maxScore = Math.max(...valid.map((x) => x.score));
    const topPlayers = valid.filter((x) => x.score === maxScore);
    topPlayers.sort((a, b) => getOverallRate(a.id) - getOverallRate(b.id));
    return topPlayers[0].id;
  };

  const isTop = (scoreMap: { id: string; score: number }[], minVal = 0) => {
    return getTopId(scoreMap, minVal) === memberId;
  };

  const isBottom = (scoreMap: { id: string; score: number }[]) => {
    if (scoreMap.length === 0) return false;
    const minScore = Math.min(...scoreMap.map((x) => x.score));
    const bottomPlayers = scoreMap.filter((x) => x.score === minScore);
    bottomPlayers.sort((a, b) => getOverallRate(a.id) - getOverallRate(b.id));
    return bottomPlayers[0].id === memberId;
  };

  // 1. 콩진호
  const kongMap = members.map((m) => ({ id: m.id, score: memberStats[m.id]?.rank2 || 0 }));
  const kongId = getTopId(kongMap, 1);
  if (kongId === memberId) {
    badges.push({
      key: "kong",
      emoji: "🥈",
      label: "콩진호",
      tooltip: "우승 문턱에서 미끄러진 횟수 크루 1위. 2인자도 아무나 하는 건 아닙니다.",
    });
  }

  // 2. 스위스
  const rank1List = members.map((m) => ({ id: m.id, score: memberStats[m.id]?.rank1 || 0 }));
  const rank4List = members.map((m) => ({ id: m.id, score: memberStats[m.id]?.rank4 || 0 }));
  const midRankList = members.map((m) => ({
    id: m.id,
    score: (memberStats[m.id]?.rank2 || 0) + (memberStats[m.id]?.rank3 || 0),
  }));

  let hasSwiss = false;
  const swissExcludeIds = kongId ? [kongId] : [];
  const swissId = getTopId(midRankList, 0, swissExcludeIds);

  if (myStat.totalPlays >= 5 && swissId === memberId) {
    hasSwiss = true;
    badges.push({
      key: "swiss",
      emoji: "🕊️",
      label: "스위스",
      tooltip: "2등과 3등을 가장 많이 기록했습니다. 완벽한 평화주의자이자 중립국.",
    });
  }

  // 3. 주사위가 버린 자
  const partyRates = members
    .map((m) => ({
      id: m.id,
      score: getWinRate(memberStats[m.id]?.partyWins || 0, memberStats[m.id]?.partyPlays || 0),
    }))
    .filter((x) => x.score >= 0);
  if (partyRates.length > 0) {
    const minParty = Math.min(...partyRates.map((x) => x.score));
    const bottoms = partyRates.filter((x) => x.score === minParty);
    if (minParty < 0.25 && bottoms.length === 1 && bottoms[0].id === memberId) {
      badges.push({
        key: "dice-cursed",
        emoji: "🎲",
        label: "주사위가 버린 자",
        tooltip: "파티/주사위 게임 승률 단독 최하위. 주사위 신에게 버림받았습니다.",
      });
    }
  }

  // 4. 후반 캐리형
  if (
    isTop(
      members.map((m) => ({
        id: m.id,
        score: getWinRate(memberStats[m.id]?.longWins || 0, memberStats[m.id]?.longPlays || 0),
      })),
      0.29
    )
  ) {
    badges.push({
      key: "late-carry",
      emoji: "⏱️",
      label: "후반 캐리형",
      tooltip: "플레이 타임 60분 이상 장기전 승률 1위. 시간이 지날수록 강해집니다.",
    });
  }

  // 5. 모 아니면 도
  if (isTop(rank1List, 1) && isTop(rank4List, 1)) {
    badges.push({
      key: "rollercoaster",
      emoji: "🎢",
      label: "모 아니면 도",
      tooltip: "1등 횟수 1위, 꼴등 횟수도 1위! 중간이 없는 상남자/상여자.",
    });
  }

  // 6. 인간 알파고
  if (
    isTop(
      members.map((m) => ({
        id: m.id,
        score: getWinRate(
          memberStats[m.id]?.strategyWins || 0,
          memberStats[m.id]?.strategyPlays || 0
        ),
      })),
      0.29
    )
  ) {
    badges.push({
      key: "alphago",
      emoji: "🤖",
      label: "인간 알파고",
      tooltip: "전략/논리 장르 승률 1위. 기계 같은 두뇌의 소유자.",
    });
  }

  // 7. 초반 러쉬형
  if (
    isTop(
      members.map((m) => ({
        id: m.id,
        score: getWinRate(
          memberStats[m.id]?.shortWins || 0,
          memberStats[m.id]?.shortPlays || 0
        ),
      })),
      0.29
    )
  ) {
    badges.push({
      key: "early-rush",
      emoji: "⚡",
      label: "초반 러쉬형",
      tooltip: "30분 이하 단기전 승률 1위. 빠른 눈치로 초반 멘탈을 털어버립니다.",
    });
  }

  // 8. 파티피플
  if (isTop(partyRates, 0.29)) {
    badges.push({
      key: "entertainer",
      emoji: "🪩",
      label: "파티피플",
      tooltip: "파티 게임 승률 1위. 복잡한 룰보다 텐션으로 승부합니다.",
    });
  }

  // 9. 막타 장인
  if (isTop(members.map((m) => ({ id: m.id, score: playerStates[m.id].closerWins })), 0)) {
    badges.push({
      key: "closer",
      emoji: "🌙",
      label: "막타 장인",
      tooltip: "그날 모임의 '마지막 게임' 1등 횟수 1위. 집에 가기 전 집중력 최고조.",
    });
  }

  // 10. 고춧가루 부대
  if (isTop(members.map((m) => ({ id: m.id, score: playerStates[m.id].streakBreaks })), 0)) {
    badges.push({
      key: "streak-breaker",
      emoji: "🌶️",
      label: "고춧가루 부대",
      tooltip: "남의 연승을 뺏어온 횟수 1위. 누군가 잘 나가는 꼴을 못 봅니다.",
    });
  }

  // 11. 언더독
  if (isTop(members.map((m) => ({ id: m.id, score: playerStates[m.id].underdogWins })), 0)) {
    badges.push({
      key: "underdog",
      emoji: "🔥",
      label: "언더독",
      tooltip: "꼴찌 직후 바로 1등으로 역전한 횟수 1위. 무서운 반전 매력.",
    });
  }

  // 12. 낭만 합격
  if (!hasSwiss && myStat.totalPlays >= 5 && isBottom(rank1List)) {
    badges.push({
      key: "romanticist",
      emoji: "💖",
      label: "낭만 합격",
      tooltip: "1등 횟수 최하위. 승리 따위는 세속적인 욕심일 뿐인 진정한 낭만파.",
    });
  }

  // 13. 조커 (한 우물 장인)
  let bestGameScore = 0;
  Object.values(myStat.gameWins).forEach((wins) => {
    if (wins > bestGameScore) bestGameScore = wins;
  });

  if (bestGameScore >= 3) {
    const maxWinsInThatGame = Math.max(
      ...members.map((m) => {
        let hw = 0;
        Object.keys(myStat.gameWins).forEach((gId) => {
          if (myStat.gameWins[gId] === bestGameScore) {
            const theirWin = memberStats[m.id]?.gameWins[gId] || 0;
            if (theirWin > hw) hw = theirWin;
          }
        });
        return hw;
      })
    );
    const topGameMasters = members.filter((m) => {
      let hw = 0;
      Object.keys(myStat.gameWins).forEach((gId) => {
        if (myStat.gameWins[gId] === bestGameScore) {
          const theirWin = memberStats[m.id]?.gameWins[gId] || 0;
          if (theirWin > hw) hw = theirWin;
        }
      });
      return hw === maxWinsInThatGame;
    });
    if (topGameMasters.length > 1) {
      topGameMasters.sort((a, b) => getOverallRate(a.id) - getOverallRate(b.id));
    }
    if (topGameMasters.length > 0 && topGameMasters[0].id === memberId) {
      badges.push({
        key: "joker",
        emoji: "🃏",
        label: "히든 조커",
        tooltip: "특정 게임 하나에서만큼은 1등 횟수 1위입니다. 한 우물 장인.",
      });
    }
  }

  // 14. 자이언트 킬러
  if (
    theKing !== memberId &&
    isTop(members.map((m) => ({ id: m.id, score: playerStates[m.id].giantKiller })), 0)
  ) {
    badges.push({
      key: "giant-killer",
      emoji: "🗡️",
      label: "자이언트 킬러",
      tooltip: "크루 종합 승률 1위를 상대로 가장 많이 1등을 뺏어온 1등 담당 일진.",
    });
  }

  // 15. 첫 판의 지배자
  if (isTop(members.map((m) => ({ id: m.id, score: memberStats[m.id].firstGameWins })), 0)) {
    badges.push({
      key: "first-blood",
      emoji: "⏱️",
      label: "첫 판의 지배자",
      tooltip: "모임의 그날 '첫 게임' 1등 횟수 1위. 시작부터 기선을 제압합니다.",
    });
  }

  // 16. 다크호스
  const minOfficialRate = Math.min(...members.map((m) => m.winRate || 0));
  const isBottomWinRate =
    (members.find((m) => m.id === memberId)?.winRate || 0) === minOfficialRate;

  if (
    isBottomWinRate &&
    (isTop(partyRates, 0.25) ||
      isTop(
        members.map((m) => ({
          id: m.id,
          score: getWinRate(
            memberStats[m.id]?.strategyWins || 0,
            memberStats[m.id]?.strategyPlays || 0
          ),
        })),
        0.25
      ))
  ) {
    badges.push({
      key: "dark-horse",
      emoji: "🌪️",
      label: "다크호스",
      tooltip: "종합 승률은 낮지만 특정 장르에서만큼은 1위! 방심하면 당합니다.",
    });
  }

  return badges;
}
