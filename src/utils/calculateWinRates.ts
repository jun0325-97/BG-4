import { Member, PlayLog, GatheringRecord } from "../types";

export type SeasonFilter = "all" | "year" | "recent";

export const RECENT_GATHERING_COUNT = 3;

export interface RankedMember extends Member {
  rawWinRate: number;
  totalWinsScore: number;
  firstPlaceCount: number;
  ratedPlays: number;
}

export interface RankHistoryPoint {
  recordId: string;
  date: string;
  shortDate: string; // e.g. "5.10"
  year: string;
  emoji: string;
  memo: string;
  gamesCount: number;
  // 동적 키: `${color}_rank` (1~4), `${color}_rate` (0~100)
  [key: string]: string | number | MemberSnapshot[] | undefined;
  snapshots: MemberSnapshot[];
}

export interface MemberSnapshot {
  memberId: string;
  name: string;
  color: Member["color"];
  rank: number;
  prevRank: number | null;
  rankDelta: number; // 양수면 순위 상승 (예: 3위 -> 1위면 +2)
  winRate: number;
  dailyWins: number;
}

/**
 * 기록 중 가장 최신 연도를 반환 (올해 기록이 아직 없을 때도 빈 화면이 되지 않도록 안전 폴백)
 */
export function getTargetSeasonYear(records: GatheringRecord[]): string {
  const currentYear = String(new Date().getFullYear());
  if (records.length === 0) return currentYear;
  const hasCurrentYear = records.some((r) => r.date.startsWith(currentYear));
  if (hasCurrentYear) return currentYear;

  const sorted = [...records].sort((a, b) => b.date.localeCompare(a.date));
  return sorted[0].date.slice(0, 4) || currentYear;
}

/**
 * 시즌 필터에 따라 대상 모임 기록을 필터링
 */
export function filterRecordsBySeason(
  records: GatheringRecord[],
  season: SeasonFilter,
  targetYear?: string
): GatheringRecord[] {
  if (records.length === 0) return [];
  const sortedDesc = [...records].sort((a, b) => b.date.localeCompare(a.date));

  if (season === "recent") {
    return sortedDesc.slice(0, RECENT_GATHERING_COUNT);
  }
  if (season === "year") {
    const year = targetYear || getTargetSeasonYear(records);
    return sortedDesc.filter((r) => r.date.startsWith(year));
  }
  return sortedDesc;
}

/**
 * 동점자 발생 시 일관된 순위 산정을 위한 정렬 함수
 * 1) 표시 승률(winRate) -> 2) 정밀 승률(rawWinRate) -> 3) 1등 횟수 -> 4) 누적 승점 -> 5) 참여 판수 -> 6) ID 순
 */
export function sortRankedMembers<T extends Member>(members: T[]): T[] {
  return [...members].sort((a, b) => {
    if (b.winRate !== a.winRate) return b.winRate - a.winRate;
    const ra = a as unknown as Partial<RankedMember>;
    const rb = b as unknown as Partial<RankedMember>;
    if ((rb.rawWinRate ?? 0) !== (ra.rawWinRate ?? 0)) {
      return (rb.rawWinRate ?? 0) - (ra.rawWinRate ?? 0);
    }
    if ((rb.firstPlaceCount ?? 0) !== (ra.firstPlaceCount ?? 0)) {
      return (rb.firstPlaceCount ?? 0) - (ra.firstPlaceCount ?? 0);
    }
    if ((rb.totalWinsScore ?? 0) !== (ra.totalWinsScore ?? 0)) {
      return (rb.totalWinsScore ?? 0) - (ra.totalWinsScore ?? 0);
    }
    if ((rb.ratedPlays ?? 0) !== (ra.ratedPlays ?? 0)) {
      return (rb.ratedPlays ?? 0) - (ra.ratedPlays ?? 0);
    }
    return a.id.localeCompare(b.id);
  });
}

/**
 * 실제 승패 결과가 존재하는 경쟁 플레이 로그인지 판별
 * (no_result, unknown, 또는 결과 배열이 비어 있는 협력/미입력 기록은 승률 분모에서 제외)
 */
export function isRatedPlayLog(log: PlayLog): boolean {
  if (
    !log.resultType ||
    log.resultType === "no_result" ||
    log.resultType === "unknown"
  ) {
    return false;
  }
  if (!log.results || log.results.length === 0) {
    return false;
  }
  if (log.resultType === "ranked") {
    return log.results.some((r) => typeof r.rank === "number" && r.rank > 0);
  }
  if (log.resultType === "winner_only") {
    return log.results.some((r) => r.isWinner === true);
  }
  return false;
}

export function getDynamicMembers(
  members: Member[],
  records: GatheringRecord[]
): RankedMember[] {
  const stats: Record<
    string,
    { plays: number; wins: number; firstPlaces: number }
  > = {};
  members.forEach((m) => {
    stats[m.id] = { plays: 0, wins: 0, firstPlaces: 0 };
  });

  records.forEach((rec) => {
    rec.playLogs.forEach((log: PlayLog) => {
      if (!isRatedPlayLog(log)) return;

      const participants =
        log.participatingMembers && log.participatingMembers.length > 0
          ? log.participatingMembers
          : members.map((m) => m.id);
      const n = participants.length;

      participants.forEach((memberId) => {
        if (!stats[memberId]) return;

        const res = log.results.find((r) => r.memberId === memberId);
        let winValue = 0;
        let isFirst = false;

        if (log.resultType === "ranked") {
          const myRank = res?.rank;
          if (myRank) {
            if (myRank === 1) isFirst = true;
            if (n <= 1) {
              winValue = 1.0;
            } else {
              const safeRank = Math.min(myRank, n);
              winValue = Math.max(0, (n - safeRank) / (n - 1));
            }
          }
        } else if (log.resultType === "winner_only") {
          if (res?.isWinner) {
            winValue = 1.0;
            isFirst = true;
          }
        }

        stats[memberId].plays += 1;
        stats[memberId].wins += winValue;
        if (isFirst) stats[memberId].firstPlaces += 1;
      });
    });
  });

  const computed: RankedMember[] = members.map((m) => {
    const s = stats[m.id];
    const rawWinRate = s.plays === 0 ? 0 : (s.wins / s.plays) * 100;
    const calculatedWinRate = Math.round(rawWinRate);
    return {
      ...m,
      winRate: calculatedWinRate,
      rawWinRate,
      totalWinsScore: s.wins,
      firstPlaceCount: s.firstPlaces,
      ratedPlays: s.plays,
    };
  });

  return sortRankedMembers(computed);
}

/**
 * 모임 회차별 누적 순위(1~4위) 및 승률 변천사 데이터 생성 (범프 차트용)
 */
export function buildRankHistory(
  members: Member[],
  records: GatheringRecord[]
): RankHistoryPoint[] {
  if (members.length === 0 || records.length === 0) return [];

  // 날짜 오름차순 정렬 (같은 날짜가 여러 개면 id 보조 정렬)
  const chronological = [...records].sort((a, b) => {
    const cmp = a.date.localeCompare(b.date);
    return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
  });

  const accumulated: GatheringRecord[] = [];
  let prevRankMap: Record<string, number> = {};

  return chronological.map((rec) => {
    accumulated.push(rec);

    // 이 모임 당일 각 멤버의 1등 횟수 집계
    const dailyWinCounts: Record<string, number> = {};
    members.forEach((m) => {
      dailyWinCounts[m.id] = 0;
    });
    rec.playLogs.forEach((log) => {
      if (log.resultType === "ranked") {
        log.results.forEach((r) => {
          if (r.rank === 1 && dailyWinCounts[r.memberId] !== undefined) {
            dailyWinCounts[r.memberId] += 1;
          }
        });
      } else if (log.resultType === "winner_only") {
        log.results.forEach((r) => {
          if (r.isWinner && dailyWinCounts[r.memberId] !== undefined) {
            dailyWinCounts[r.memberId] += 1;
          }
        });
      }
    });

    // 현재 회차까지의 누적 순위 산출
    const ranked = getDynamicMembers(members, accumulated);
    const [year, month, day] = rec.date.split("-");
    const shortDate =
      month && day ? `${parseInt(month, 10)}.${parseInt(day, 10)}` : rec.date;

    const snapshots: MemberSnapshot[] = ranked.map((m, idx) => {
      const currentRank = idx + 1;
      const prevRank = prevRankMap[m.id] ?? null;
      const rankDelta = prevRank !== null ? prevRank - currentRank : 0;
      return {
        memberId: m.id,
        name: m.name,
        color: m.color,
        rank: currentRank,
        prevRank,
        rankDelta,
        winRate: m.winRate,
        dailyWins: dailyWinCounts[m.id] || 0,
      };
    });

    const nextRankMap: Record<string, number> = {};
    const point: RankHistoryPoint = {
      recordId: rec.id,
      date: rec.date,
      shortDate,
      year: year || "",
      emoji: rec.emoji || "🎲",
      memo: rec.memo || "",
      gamesCount: rec.playLogs.length,
      snapshots,
    };

    snapshots.forEach((s) => {
      nextRankMap[s.memberId] = s.rank;
      point[`${s.color}_rank`] = s.rank;
      point[`${s.color}_rate`] = s.winRate;
    });

    prevRankMap = nextRankMap;
    return point;
  });
}
