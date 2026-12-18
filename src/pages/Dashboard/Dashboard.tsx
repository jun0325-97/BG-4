import { useMemo, useState } from "react";
import { useStore } from "../../store/useStore";
import "./Dashboard.scss";
import CrewStats from "./components/CrewStats/CrewStats";
import RankingPodium from "./components/RankingPodium/RankingPodium";
import RankHistoryChart from "./components/RankHistoryChart/RankHistoryChart";
import RecentGatherings from "./components/RecentGatherings/RecentGatherings";
import MemberCards from "./components/MemberCards/MemberCards";
import DashboardSkeleton from "./components/DashboardSkeleton/DashboardSkeleton";
import PageTransition from "../../components/common/PageTransition";
import {
  filterRecordsBySeason,
  getDynamicMembers,
  getTargetSeasonYear,
  SeasonFilter,
} from "../../utils/calculateWinRates";

export default function Dashboard() {
  const { members, records, isLoading, isInitialFetched } = useStore();
  const [season, setSeason] = useState<SeasonFilter>("all");

  const targetYear = useMemo(() => getTargetSeasonYear(records), [records]);
  const currentYear = String(new Date().getFullYear());
  const seasonYearLabel = targetYear === currentYear ? "올해" : `${targetYear}`;

  const filteredRecords = useMemo(
    () => filterRecordsBySeason(records, season, targetYear),
    [records, season, targetYear]
  );

  const dynamicMembers = useMemo(
    () => getDynamicMembers(members, filteredRecords),
    [members, filteredRecords]
  );

  if (isLoading && !isInitialFetched) {
    return <DashboardSkeleton />;
  }

  return (
    <PageTransition>
      <div className="dashboard-container">
        {/* 🏆 히어로: 3D 시상대 랭킹 & 시즌 필터 */}
        <section className="race-section--hero">
          <RankingPodium
            members={dynamicMembers}
            season={season}
            onSeasonChange={setSeason}
            seasonYearLabel={seasonYearLabel}
            filteredCount={filteredRecords.length}
          />
        </section>

        {/* 📈 시계열 순위/승률 범프 차트: 왕좌의 변천사 */}
        {records.length > 0 && (
          <section className="history-section">
            <RankHistoryChart
              members={members}
              records={filteredRecords}
              season={season}
              seasonYearLabel={seasonYearLabel}
            />
          </section>
        )}

        {/* 📊 크루 통계 (1행 3열 고정 벤토 그리드) */}
        <section className="stats-section">
          <CrewStats />
        </section>

        {/* 📅 최근 모임 기록 */}
        <section className="gatherings-section">
          <RecentGatherings />
        </section>

        {/* 👥 멤버 카드 (선택한 시즌 필터와 순위 동기화) */}
        <section className="member-section">
          <MemberCards members={dynamicMembers} />
        </section>
      </div>
    </PageTransition>
  );
}
