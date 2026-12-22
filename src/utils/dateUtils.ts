// src/utils/dateUtils.ts
// 타임존(UTC vs KST 로컬) 오차 없이 YYYY-MM-DD 날짜를 안전하게 생성·파싱하는 공통 유틸

const DOW_LABELS = ["일", "월", "화", "수", "목", "금", "토"] as const;

export interface LocalDateParts {
  isoDate: string; // "YYYY-MM-DD"
  year: string;    // "2026"
  monthKey: string; // "2026-05"
  yearNum: number;
  month: number;   // 1 ~ 12
  day: number;     // 1 ~ 31
  dow: string;     // "일" ~ "토"
}

/**
 * 사용자의 현재 로컬 타임존 기준 오늘 날짜를 "YYYY-MM-DD"로 반환
 * (new Date().toISOString() 사용 시 오전 9시 이전 KST에서 어제 날짜가 되는 버그 방지)
 */
export function getLocalTodayString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * "YYYY-MM-DD" (또는 ISO 문자열)에서 타임존 흔들림 없이 연·월·일·요일 추출
 */
export function parseLocalDateParts(dateStr: string): LocalDateParts {
  const clean = (dateStr || "").trim().slice(0, 10);
  const [yStr, mStr, dStr] = clean.split("-");
  const yearNum = parseInt(yStr, 10);
  const month = parseInt(mStr, 10);
  const day = parseInt(dStr, 10);

  if (isNaN(yearNum) || isNaN(month) || isNaN(day)) {
    return {
      isoDate: clean,
      year: yStr || "",
      monthKey: clean.slice(0, 7),
      yearNum: 0,
      month: 0,
      day: 0,
      dow: "",
    };
  }

  // 로컬 달력 생성자 new Date(year, monthIndex, day)를 사용하여 UTC 오프셋 영향 원천 차단
  const localDate = new Date(yearNum, month - 1, day);
  const dow = DOW_LABELS[localDate.getDay()] ?? "";
  const paddedMonth = String(month).padStart(2, "0");
  const paddedDay = String(day).padStart(2, "0");

  return {
    isoDate: `${yearNum}-${paddedMonth}-${paddedDay}`,
    year: String(yearNum),
    monthKey: `${yearNum}-${paddedMonth}`,
    yearNum,
    month,
    day,
    dow,
  };
}
