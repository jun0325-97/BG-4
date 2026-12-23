// src/pages/Archive/Archive.tsx

import {
  useState,
  useMemo,
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
} from "react";
import { createPortal } from "react-dom";
import { useLocation, useSearchParams } from "react-router-dom";
import { useStore } from "../../store/useStore";
import { Edit2, X, ChevronLeft, ChevronRight } from "lucide-react";
import RecordRegistrationModal from "../../components/common/RecordRegistrationModal";
import { GatheringRecord, Member, PlayLog } from "../../types";
import { parseLocalDateParts } from "../../utils/dateUtils";
import PageTransition from "../../components/common/PageTransition";
import "./Archive.scss";

// ── 상단 월별 가로 스크롤러 (다회차 진행 도트 포함) ────────────
interface MonthHeatmapProps {
  chronologicalRecords: GatheringRecord[];
  selectedYear: string;
  activeMonth: string | null;
  activeRecordId: string | null;
  onMonthClick: (month: string) => void;
}

function MonthHeatmap({
  chronologicalRecords,
  selectedYear,
  activeMonth,
  activeRecordId,
  onMonthClick,
}: MonthHeatmapProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // 각 월에 속한 모임 ID 배열 (월 2회 이상일 때 현재 몇 번째 모임인지 도트로 표현)
  const monthRecordIds = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (let m = 1; m <= 12; m++) {
      const key = `${selectedYear}-${String(m).padStart(2, "0")}`;
      map[key] = [];
    }
    chronologicalRecords.forEach((rec) => {
      const key = parseLocalDateParts(rec.date).monthKey;
      if (map[key]) {
        map[key].push(rec.id);
      }
    });
    return map;
  }, [chronologicalRecords, selectedYear]);

  useEffect(() => {
    if (activeMonth && scrollRef.current) {
      const container = scrollRef.current;
      const activeEl = container.querySelector(
        ".month-pill--active"
      ) as HTMLElement | null;
      if (activeEl) {
        const containerWidth = container.clientWidth;
        const elOffset = activeEl.offsetLeft;
        const elWidth = activeEl.offsetWidth;

        container.scrollTo({
          left: elOffset - containerWidth / 2 + elWidth / 2,
          behavior: "smooth",
        });
      }
    }
  }, [activeMonth, selectedYear]);

  const MONTH_NAMES = [
    "1월",
    "2월",
    "3월",
    "4월",
    "5월",
    "6월",
    "7월",
    "8월",
    "9월",
    "10월",
    "11월",
    "12월",
  ];

  return (
    <div className="month-scroller" ref={scrollRef}>
      {MONTH_NAMES.map((label, i) => {
        const key = `${selectedYear}-${String(i + 1).padStart(2, "0")}`;
        const ids = monthRecordIds[key] || [];
        const count = ids.length;
        const isActive = activeMonth === key;
        const hasData = count > 0;

        return (
          <button
            key={key}
            type="button"
            className={`month-pill ${isActive ? "month-pill--active" : ""} ${
              !hasData ? "month-pill--empty" : ""
            }`}
            onClick={() => hasData && onMonthClick(key)}
            disabled={!hasData}
            aria-label={`${label} ${count}회`}
          >
            <span className="month-pill__label">{label}</span>
            <span className="month-pill__dots" aria-hidden="true">
              {ids.map((id) => (
                <span
                  key={id}
                  className={`m-dot ${
                    isActive && id === activeRecordId ? "is-current" : ""
                  }`}
                />
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ── 4인 그리드 표 셀 데이터 생성 헬퍼 (각 플레이 판마다 별개 Row) ──
type CellKind = "first" | "rank" | "coop" | "empty";

interface GridCellData {
  text: string;
  kind: CellKind;
}

interface GameGridRow {
  rowId: string;
  gameName: string;
  imageUrl?: string;
  cells: Record<string, GridCellData>;
}

function buildGameGridRows(
  playLogs: PlayLog[],
  members: Member[],
  boardGames: { id: string; name: string; imageUrl?: string; genre?: string }[]
): GameGridRow[] {
  const allMemberIds = members.map((m) => m.id);

  return playLogs.map((log) => {
    const game = boardGames.find((g) => g.id === log.gameId);
    const gameName = game?.name || "알 수 없는 게임";
    const isCoopGenre = game?.genre === "협력";
    const cells: Record<string, GridCellData> = {};

    const participants =
      log.participatingMembers && log.participatingMembers.length > 0
        ? log.participatingMembers
        : allMemberIds;

    const hasAnyWinner = log.results.some((r) => r.isWinner || r.rank === 1);

    members.forEach((m) => {
      if (!participants.includes(m.id)) {
        cells[m.id] = { text: "", kind: "empty" };
        return;
      }

      if (log.resultType === "no_result" || (!hasAnyWinner && isCoopGenre)) {
        cells[m.id] = {
          text: isCoopGenre ? "협동" : "참여",
          kind: "coop",
        };
        return;
      }

      const res = log.results.find((r) => r.memberId === m.id);

      if (log.resultType === "ranked") {
        if (res?.rank === 1) {
          cells[m.id] = { text: "1등", kind: "first" };
        } else if (res?.rank && res.rank > 1) {
          cells[m.id] = { text: `${res.rank}등`, kind: "rank" };
        } else {
          cells[m.id] = { text: "", kind: "empty" };
        }
      } else if (log.resultType === "winner_only") {
        if (res?.isWinner) {
          cells[m.id] = { text: "1등", kind: "first" };
        } else {
          cells[m.id] = { text: "", kind: "empty" };
        }
      } else {
        cells[m.id] = { text: "", kind: "empty" };
      }
    });

    return {
      rowId: log.id,
      gameName,
      imageUrl: game?.imageUrl,
      cells,
    };
  });
}

// ── 가로 스냅 다이어리 카드 ──────────────────────────────────
interface DiaryCardProps {
  record: GatheringRecord;
  members: Member[];
  boardGames: { id: string; name: string; imageUrl?: string; genre?: string }[];
  isActive: boolean;
  isTarget: boolean;
  onSelect: () => void;
  onEdit: (record: GatheringRecord) => void;
  onPhotoClick: (photos: string[], index: number) => void;
  cardRef?: (el: HTMLElement | null) => void;
}

function DiaryCard({
  record,
  members,
  boardGames,
  isActive,
  isTarget,
  onSelect,
  onEdit,
  onPhotoClick,
  cardRef,
}: DiaryCardProps) {
  const { month, day, dow } = parseLocalDateParts(record.date);

  const photos: string[] = record.photoUrls?.length
    ? record.photoUrls
    : record.photoUrl
    ? [record.photoUrl]
    : [];

  const gridRows = useMemo(
    () => buildGameGridRows(record.playLogs, members, boardGames),
    [record.playLogs, members, boardGames]
  );

  return (
    <article
      ref={cardRef}
      id={`record-${record.id}`}
      className={`diary-card ${isActive ? "is-active" : "is-side"} ${
        isTarget ? "diary-card--target-highlight" : ""
      }`}
      onClick={() => {
        if (!isActive) onSelect();
      }}
    >
      {/* 1. 카드 상단 헤더 */}
      <div className="diary-card__header">
        <div className="diary-card__date-group">
          <div className="diary-card__emoji">
            <span>{record.emoji || "🎲"}</span>
          </div>
          <div className="diary-card__title-box">
            <div className="diary-card__date-row">
              <h2 className="diary-card__date">
                {month}월 {day}일
              </h2>
              <span className="diary-card__dow">{dow}요일</span>
            </div>
            <span className="diary-card__summary">
              총 {record.playLogs.length}판 플레이
            </span>
          </div>
        </div>

        <button
          type="button"
          className="diary-card__edit-btn"
          onClick={(e) => {
            e.stopPropagation();
            onEdit(record);
          }}
          title="기록 수정"
          aria-label="기록 수정"
        >
          <Edit2 size={15} strokeWidth={1.8} />
        </button>
      </div>

      {/* 2. 사진 갤러리 (1~3장 콜라주) */}
      {photos.length > 0 && (
        <div className={`diary-card__photos diary-card__photos--${photos.length}`}>
          {photos.map((url, i) => (
            <div
              key={i}
              className="diary-card__photo-wrap"
              onClick={(e) => {
                e.stopPropagation();
                onPhotoClick(photos, i);
              }}
            >
              <img src={url} alt={`모임 인증샷 ${i + 1}`} loading="lazy" />
              <div className="diary-card__photo-overlay">
                <span>🔍</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 3. 한 줄 메모 */}
      {record.memo && <p className="diary-card__memo">{record.memo}</p>}

      {/* 4. 4인 고정 게임 결과 매트릭스 표 (각 판 별개 Row) */}
      {gridRows.length > 0 && (
        <div className="diary-card__logs">
          <div className="result-matrix">
            <div className="result-matrix__head">
              <div className="rm-game-col rm-head-label">게임</div>
              {members.map((m) => (
                <div key={m.id} className="rm-member-col">
                  <span className="rm-member-dot" data-color={m.color} />
                  <span className="rm-member-name">{m.name}</span>
                </div>
              ))}
            </div>

            <div className="result-matrix__body">
              {gridRows.map((row) => (
                <div key={row.rowId} className="result-matrix__row">
                  <div className="rm-game-col">
                    <div className="rm-game-thumb">
                      {row.imageUrl ? (
                        <img
                          src={row.imageUrl}
                          alt={row.gameName}
                          loading="lazy"
                        />
                      ) : (
                        <span>🎲</span>
                      )}
                    </div>
                    <div className="rm-game-text">
                      <span className="rm-game-name">{row.gameName}</span>
                    </div>
                  </div>

                  {members.map((m) => {
                    const cell = row.cells[m.id] || {
                      text: "",
                      kind: "empty",
                    };
                    return (
                      <div key={m.id} className="rm-cell">
                        {cell.kind === "first" && (
                          <span
                            className="rm-badge rm-badge--first"
                            data-color={m.color}
                          >
                            <span
                              className="rm-first-dot"
                              aria-hidden="true"
                            />
                            {cell.text}
                          </span>
                        )}
                        {cell.kind === "rank" && (
                          <span className="rm-badge rm-badge--rank">
                            {cell.text}
                          </span>
                        )}
                        {cell.kind === "coop" && (
                          <span className="rm-badge rm-badge--coop">
                            {cell.text}
                          </span>
                        )}
                        {cell.kind === "empty" && (
                          <span className="rm-empty" aria-hidden="true" />
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </article>
  );
}

// ── 라이트박스 (document.body 포털 렌더링으로 상단 헤더 가림 완벽 차단) ──
interface LightboxProps {
  photos: string[];
  initialIndex: number;
  onClose: () => void;
}

function Lightbox({ photos, initialIndex, onClose }: LightboxProps) {
  const [current, setCurrent] = useState(initialIndex);

  const prev = () => setCurrent((c) => (c > 0 ? c - 1 : photos.length - 1));
  const next = () => setCurrent((c) => (c < photos.length - 1 ? c + 1 : 0));

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") {
        setCurrent((c) => (c > 0 ? c - 1 : photos.length - 1));
      }
      if (e.key === "ArrowRight") {
        setCurrent((c) => (c < photos.length - 1 ? c + 1 : 0));
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose, photos.length]);

  return createPortal(
    <div className="photo-lightbox" onClick={onClose}>
      <button
        type="button"
        className="lightbox-close"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        aria-label="사진 닫기"
      >
        <X size={20} strokeWidth={2.2} />
      </button>

      <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
        <img
          src={photos[current]}
          alt={`사진 ${current + 1}`}
          className="lightbox-img"
        />
      </div>

      {photos.length > 1 && (
        <>
          <button
            type="button"
            className="lightbox-nav lightbox-nav--prev"
            onClick={(e) => {
              e.stopPropagation();
              prev();
            }}
            aria-label="이전 사진"
          >
            <ChevronLeft size={24} strokeWidth={2.1} />
          </button>
          <button
            type="button"
            className="lightbox-nav lightbox-nav--next"
            onClick={(e) => {
              e.stopPropagation();
              next();
            }}
            aria-label="다음 사진"
          >
            <ChevronRight size={24} strokeWidth={2.1} />
          </button>
          <div className="lightbox-dots">
            {photos.map((_, i) => (
              <span
                key={i}
                className={`lightbox-dot ${
                  i === current ? "lightbox-dot--active" : ""
                }`}
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrent(i);
                }}
              />
            ))}
          </div>
        </>
      )}
    </div>,
    document.body
  );
}

// ── 메인 페이지 ────────────────────────────────────────────────
export default function Archive() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const targetId = searchParams.get("id");

  const {
    records: GATHERING_RECORDS,
    members: MEMBERS,
    boardGames: BOARD_GAMES,
  } = useStore();

  const years = useMemo(() => {
    return Array.from(
      new Set(
        GATHERING_RECORDS.map((rec) => parseLocalDateParts(rec.date).year).filter(
          Boolean
        )
      )
    ).sort((a, b) => a.localeCompare(b));
  }, [GATHERING_RECORDS]);

  const [selectedYear, setSelectedYear] = useState<string>(() => {
    if (targetId) {
      const found = GATHERING_RECORDS.find((r) => r.id === targetId);
      if (found) return parseLocalDateParts(found.date).year;
    }
    return years[years.length - 1] || "";
  });

  // 상단 월별 바(1월 -> 12월)와 방향이 일치하도록 시간 오름차순(좌=과거, 우=최신) 정렬
  const chronologicalRecords = useMemo(() => {
    if (!selectedYear) return [];
    return GATHERING_RECORDS.filter(
      (rec) => parseLocalDateParts(rec.date).year === selectedYear
    ).sort((a, b) => {
      const cmp = a.date.localeCompare(b.date);
      return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
    });
  }, [GATHERING_RECORDS, selectedYear]);

  // 모임 추가·삭제·날짜 변경으로 인한 정렬 순서 변화를 감지하기 위한 시그니처
  const chronologicalOrderKey = useMemo(
    () => chronologicalRecords.map((r) => `${r.id}:${r.date}`).join("|"),
    [chronologicalRecords]
  );

  const [activeIndex, setActiveIndex] = useState<number>(() =>
    Math.max(0, chronologicalRecords.length - 1)
  );
  const [activeCardHeight, setActiveCardHeight] = useState<number | null>(null);
  const [editingRecord, setEditingRecord] = useState<GatheringRecord | null>(
    null
  );
  const [lightbox, setLightbox] = useState<{
    photos: string[];
    index: number;
  } | null>(null);

  const trackRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const cardElRefs = useRef<(HTMLElement | null)[]>([]);
  const isProgrammaticScrollRef = useRef(false);
  const programmaticTimerRef = useRef<number | null>(null);
  const lastActiveIdRef = useRef<string | null>(null);
  const prevSyncStateRef = useRef<{
    year: string;
    locationKey: string;
    wasEmpty: boolean;
  }>({ year: "", locationKey: "", wasEmpty: true });
  const dragStateRef = useRef<{
    isDown: boolean;
    startX: number;
    scrollLeft: number;
    moved: boolean;
  }>({ isDown: false, startX: 0, scrollLeft: 0, moved: false });

  const scrollToCardIndex = useCallback(
    (index: number, behavior: ScrollBehavior = "smooth") => {
      const track = trackRef.current;
      const slide = slideRefs.current[index];
      if (!track || !slide) return;

      const targetLeft =
        slide.offsetLeft - track.clientWidth / 2 + slide.offsetWidth / 2;

      if (programmaticTimerRef.current) {
        window.clearTimeout(programmaticTimerRef.current);
      }

      isProgrammaticScrollRef.current = true;
      if (behavior === "smooth") {
        track.scrollTo({ left: targetLeft, behavior: "smooth" });
        programmaticTimerRef.current = window.setTimeout(() => {
          isProgrammaticScrollRef.current = false;
        }, 420);
      } else {
        track.scrollLeft = targetLeft;
        programmaticTimerRef.current = window.setTimeout(() => {
          isProgrammaticScrollRef.current = false;
        }, 120);
      }

      setActiveIndex(index);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (programmaticTimerRef.current) {
        window.clearTimeout(programmaticTimerRef.current);
      }
      if (rafScrollRef.current) {
        cancelAnimationFrame(rafScrollRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (years.length > 0 && (!selectedYear || !years.includes(selectedYear))) {
      setSelectedYear(years[years.length - 1]);
    }
  }, [years, selectedYear]);

  // URL ?id=... 진입 또는 기록 등록·수정 직후 해당 모임의 연도로 자동 전환
  useEffect(() => {
    if (!targetId || GATHERING_RECORDS.length === 0) return;
    const targetRec = GATHERING_RECORDS.find((rec) => rec.id === targetId);
    if (targetRec) {
      const year = parseLocalDateParts(targetRec.date).year;
      if (year) {
        setSelectedYear((prev) => (prev !== year ? year : prev));
      }
    }
  }, [targetId, location.key, GATHERING_RECORDS]);

  useLayoutEffect(() => {
    if (chronologicalRecords.length === 0) {
      prevSyncStateRef.current.wasEmpty = true;
      setActiveIndex(0);
      return;
    }

    const prevState = prevSyncStateRef.current;
    const isYearOrNavChange =
      prevState.wasEmpty ||
      prevState.year !== selectedYear ||
      prevState.locationKey !== location.key;

    let nextIdx = chronologicalRecords.length - 1;

    if (isYearOrNavChange) {
      if (targetId) {
        const foundIdx = chronologicalRecords.findIndex(
          (r) => r.id === targetId
        );
        if (foundIdx >= 0) {
          nextIdx = foundIdx;
        }
      }
    } else if (lastActiveIdRef.current) {
      // 동일 연도 내에서 날짜 수정으로 순서가 바뀌거나 다른 카드가 삭제된 경우 현재 보던 기록 유지
      const keptIdx = chronologicalRecords.findIndex(
        (r) => r.id === lastActiveIdRef.current
      );
      if (keptIdx >= 0) {
        nextIdx = keptIdx;
      } else {
        nextIdx = Math.min(
          Math.max(0, activeIndex),
          chronologicalRecords.length - 1
        );
      }
    }

    prevSyncStateRef.current = {
      year: selectedYear,
      locationKey: location.key,
      wasEmpty: false,
    };

    setActiveIndex(nextIdx);
    const raf = requestAnimationFrame(() => {
      scrollToCardIndex(nextIdx, "auto");
    });
    return () => cancelAnimationFrame(raf);
    // activeIndex는 삭제 시 인접 인덱스 폴백 용도로만 참조
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedYear,
    chronologicalOrderKey,
    targetId,
    location.key,
    scrollToCardIndex,
  ]);

  const safeActiveIndex = Math.min(
    Math.max(0, activeIndex),
    Math.max(0, chronologicalRecords.length - 1)
  );
  const activeRecord = chronologicalRecords[safeActiveIndex] || null;
  lastActiveIdRef.current = activeRecord?.id ?? null;
  const activeMonth = activeRecord
    ? parseLocalDateParts(activeRecord.date).monthKey
    : null;

  // 현재 활성화된 카드의 실제 높이를 추적해 하단 페이지네이션이 짧은 카드 밑에도 딱 붙도록 정렬
  useEffect(() => {
    const activeCardEl = cardElRefs.current[safeActiveIndex];
    if (!activeCardEl) {
      setActiveCardHeight(null);
      return;
    }

    const updateHeight = () => {
      setActiveCardHeight(activeCardEl.offsetHeight);
    };

    updateHeight();

    const observer = new ResizeObserver(() => {
      updateHeight();
    });
    observer.observe(activeCardEl);

    return () => observer.disconnect();
  }, [safeActiveIndex, chronologicalRecords]);

  // 현재 활성 월에 속한 모임들 (월 2회 이상 모임 시 날짜 빠른 스위치 제공)
  const sameMonthEntries = useMemo(() => {
    if (!activeMonth) return [];
    const list: { index: number; record: GatheringRecord }[] = [];
    chronologicalRecords.forEach((rec, idx) => {
      if (parseLocalDateParts(rec.date).monthKey === activeMonth) {
        list.push({ index: idx, record: rec });
      }
    });
    return list;
  }, [chronologicalRecords, activeMonth]);

  const rafScrollRef = useRef<number | null>(null);
  const handleTrackScroll = () => {
    if (isProgrammaticScrollRef.current) return;
    if (rafScrollRef.current) cancelAnimationFrame(rafScrollRef.current);

    rafScrollRef.current = requestAnimationFrame(() => {
      const track = trackRef.current;
      if (!track || chronologicalRecords.length === 0) return;

      const center = track.scrollLeft + track.clientWidth / 2;
      let closestIdx = 0;
      let minDist = Infinity;

      slideRefs.current.forEach((el, idx) => {
        if (!el || idx >= chronologicalRecords.length) return;
        const elCenter = el.offsetLeft + el.offsetWidth / 2;
        const dist = Math.abs(center - elCenter);
        if (dist < minDist) {
          minDist = dist;
          closestIdx = idx;
        }
      });

      setActiveIndex((prev) => (prev !== closestIdx ? closestIdx : prev));
    });
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    if (!track) return;
    dragStateRef.current = {
      isDown: true,
      startX: e.pageX - track.offsetLeft,
      scrollLeft: track.scrollLeft,
      moved: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    const track = trackRef.current;
    if (!state.isDown || !track) return;
    const x = e.pageX - track.offsetLeft;
    const walk = x - state.startX;
    if (Math.abs(walk) > 6) {
      state.moved = true;
      track.classList.add("is-dragging");
      track.scrollLeft = state.scrollLeft - walk;
    }
  };

  const handleMouseUpOrLeave = () => {
    const state = dragStateRef.current;
    const track = trackRef.current;
    if (!state.isDown) return;
    state.isDown = false;
    if (track) {
      track.classList.remove("is-dragging");
      if (state.moved) {
        const center = track.scrollLeft + track.clientWidth / 2;
        let closestIdx = safeActiveIndex;
        let minDist = Infinity;
        slideRefs.current.forEach((el, idx) => {
          if (!el || idx >= chronologicalRecords.length) return;
          const dist = Math.abs(center - (el.offsetLeft + el.offsetWidth / 2));
          if (dist < minDist) {
            minDist = dist;
            closestIdx = idx;
          }
        });
        scrollToCardIndex(closestIdx, "smooth");
      }
    }
  };

  const handleMonthClick = (monthKey: string) => {
    const matchingIndices: number[] = [];
    chronologicalRecords.forEach((rec, idx) => {
      if (parseLocalDateParts(rec.date).monthKey === monthKey) {
        matchingIndices.push(idx);
      }
    });
    if (matchingIndices.length === 0) return;

    const currentPosInMonth = matchingIndices.indexOf(safeActiveIndex);
    const nextIdx =
      currentPosInMonth >= 0
        ? matchingIndices[(currentPosInMonth + 1) % matchingIndices.length]
        : matchingIndices[matchingIndices.length - 1];

    scrollToCardIndex(nextIdx, "smooth");
  };

  return (
    <PageTransition>
      <div className="archive-container">
        <div className="archive-top-row">
          <h1 className="page-title">게임 다이어리</h1>

          {years.length > 1 && (
            <div className="year-tabs">
              {years.map((year) => (
                <button
                  key={year}
                  type="button"
                  className={`year-tab ${selectedYear === year ? "active" : ""}`}
                  onClick={() => setSelectedYear(year)}
                >
                  {year}
                </button>
              ))}
            </div>
          )}
        </div>

        {chronologicalRecords.length === 0 ? (
          <div className="archive-empty">
            <span className="archive-empty__icon">🎲</span>
            <p>아직 기록이 없어요</p>
            <p className="archive-empty__sub">첫 모임을 기록해보세요!</p>
          </div>
        ) : (
          <>
            {/* 1. 상단 가로 월별 스크롤러 (다회차 진행 도트 연동) */}
            <MonthHeatmap
              chronologicalRecords={chronologicalRecords}
              selectedYear={selectedYear}
              activeMonth={activeMonth}
              activeRecordId={activeRecord?.id ?? null}
              onMonthClick={handleMonthClick}
            />

            {/* 2. 카드 데크 상단 툴바 (월 2회 이상 시 날짜 서브 탭 자동 노출) */}
            <div className="diary-deck-toolbar">
              <div className="diary-deck-toolbar__status">
                <span className="status-month">
                  {activeRecord
                    ? `${parseLocalDateParts(activeRecord.date).month}월`
                    : ""}
                </span>

                {sameMonthEntries.length >= 2 && (
                  <div
                    className="month-sub-pills"
                    role="tablist"
                    aria-label="해당 월 모임 날짜 선택"
                  >
                    {sameMonthEntries.map(({ index, record }, orderIdx) => {
                      const { day } = parseLocalDateParts(record.date);
                      const isSubActive = index === safeActiveIndex;
                      return (
                        <button
                          key={record.id}
                          type="button"
                          className={`month-sub-pill ${
                            isSubActive ? "is-active" : ""
                          }`}
                          onClick={() => scrollToCardIndex(index, "smooth")}
                        >
                          {orderIdx + 1}차 · {day}일
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="diary-deck-toolbar__nav">
                <span className="status-count">
                  {safeActiveIndex + 1} / {chronologicalRecords.length}
                </span>
                {chronologicalRecords.length > 1 && (
                  <>
                    <button
                      type="button"
                      className="deck-nav-btn"
                      onClick={() =>
                        safeActiveIndex > 0 &&
                        scrollToCardIndex(safeActiveIndex - 1, "smooth")
                      }
                      disabled={safeActiveIndex <= 0}
                      aria-label="이전 모임 기록"
                    >
                      <ChevronLeft size={16} strokeWidth={1.9} />
                    </button>
                    <button
                      type="button"
                      className="deck-nav-btn"
                      onClick={() =>
                        safeActiveIndex < chronologicalRecords.length - 1 &&
                        scrollToCardIndex(safeActiveIndex + 1, "smooth")
                      }
                      disabled={
                        safeActiveIndex >= chronologicalRecords.length - 1
                      }
                      aria-label="다음 모임 기록"
                    >
                      <ChevronRight size={16} strokeWidth={1.9} />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* 3. 활성 카드 높이에 맞춰 부드럽게 수축·확장하는 뷰포트 래퍼 */}
            <div
              className="diary-carousel-viewport"
              style={
                activeCardHeight
                  ? { height: `${activeCardHeight + 22}px` }
                  : undefined
              }
            >
              <div
                className={`diary-carousel-track ${
                  chronologicalRecords.length === 1 ? "is-single" : ""
                }`}
                ref={trackRef}
                onScroll={handleTrackScroll}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUpOrLeave}
                onMouseLeave={handleMouseUpOrLeave}
              >
                {chronologicalRecords.map((record, idx) => (
                  <div
                    key={record.id}
                    className="diary-slide"
                    ref={(el) => {
                      slideRefs.current[idx] = el;
                    }}
                  >
                    <DiaryCard
                      record={record}
                      members={MEMBERS}
                      boardGames={BOARD_GAMES}
                      isActive={idx === safeActiveIndex}
                      isTarget={record.id === targetId}
                      onSelect={() => scrollToCardIndex(idx, "smooth")}
                      onEdit={setEditingRecord}
                      onPhotoClick={(photos, index) =>
                        setLightbox({ photos, index })
                      }
                      cardRef={(el) => {
                        cardElRefs.current[idx] = el;
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* 4. 현재 카드 바로 아래에 정렬되는 미니 페이지네이션 */}
            {chronologicalRecords.length > 1 && (
              <div
                className="diary-pagination"
                role="tablist"
                aria-label="모임 순서 이동"
              >
                {chronologicalRecords.map((rec, idx) => (
                  <button
                    key={rec.id}
                    type="button"
                    className={`diary-dot ${
                      idx === safeActiveIndex ? "is-active" : ""
                    }`}
                    onClick={() => scrollToCardIndex(idx, "smooth")}
                    aria-label={`${rec.date} 모임으로 이동`}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {/* 수정 모달 */}
        {editingRecord && (
          <RecordRegistrationModal
            isOpen={true}
            onClose={() => setEditingRecord(null)}
            editRecord={editingRecord}
          />
        )}

        {/* 사진 라이트박스 (포털 렌더링) */}
        {lightbox && (
          <Lightbox
            photos={lightbox.photos}
            initialIndex={lightbox.index}
            onClose={() => setLightbox(null)}
          />
        )}
      </div>
    </PageTransition>
  );
}
