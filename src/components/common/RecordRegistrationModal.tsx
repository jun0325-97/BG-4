// src/components/common/RecordRegistrationModal.tsx

import { useState, useMemo, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { X, Plus, Trash2, Users, Image as ImageIcon, ListOrdered } from "lucide-react";
import { useStore } from "../../store/useStore";
import { useAlertStore } from "../../store/useAlertStore";
import { supabase } from "../../utils/supabase";
import { GatheringRecord, PlayLog, PlayerResult, Member } from "../../types";
import { getLocalTodayString } from "../../utils/dateUtils";
import imageCompression from "browser-image-compression";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  DragEndEvent
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import SortablePlayLogItem from "./SortablePlayLogItem";
import "./RecordRegistrationModal.scss";

interface RecordRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** 수정 모드: 기존 기록을 넘기면 편집 모달로 동작 */
  editRecord?: GatheringRecord;
}

// 빈 PlayLog 초기값 생성 헬퍼
function emptyLog(members: Member[]): PlayLog {
  return {
    id: `log-${Date.now()}-${Math.random()}`,
    gameId: "",
    resultType: "no_result",
    durationMinutes: 0,
    participatingMembers: members.map((m) => m.id),
    results: [],
  };
}

// 참여 멤버 배열 안전 조회 (빈 배열일 때도 전체 멤버로 폴백)
function getEffectiveParticipants(log: PlayLog, members: Member[]): string[] {
  return log.participatingMembers && log.participatingMembers.length > 0
    ? log.participatingMembers
    : members.map((m) => m.id);
}

// 다중 사진 슬롯 타입
interface PhotoSlot { previewUrl: string; file: File | null; }

export default function RecordRegistrationModal({
  isOpen,
  onClose,
  editRecord,
}: RecordRegistrationModalProps) {
  const { members, boardGames, addRecord, updateRecord, deleteRecord } = useStore();
  const { showAlert, showConfirm } = useAlertStore();
  const navigate = useNavigate();

  const isEditMode = !!editRecord;

  const sortedBoardGames = useMemo(() => {
    return [...boardGames].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  }, [boardGames]);

  const [date, setDate] = useState(
    editRecord?.date ?? getLocalTodayString()
  );
  const [emoji, setEmoji] = useState(editRecord?.emoji ?? "🎲");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [memo, setMemo] = useState(editRecord?.memo ?? "");

  // 다중 사진 슬롯 상태
  const [photoSlots, setPhotoSlots] = useState<PhotoSlot[]>(() => {
    const existing = editRecord?.photoUrls?.length
      ? editRecord.photoUrls
      : editRecord?.photoUrl
      ? [editRecord.photoUrl]
      : [];
    return existing.map(url => ({ previewUrl: url, file: null }));
  });
  const addPhotoRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);


  const EMOJI_LIST = [
    '🎲', '🃏', '♟️', '🧩', '🏆', '🎉', '🔥', '⛺', '🍕', '🍻',
    '👻', '🤩', '😎', '🤪', '🤔', '😡', '🤬', '🥳', '😴', '🤯',
    '😭', '😱', '🤫', '👀', '🧠', '👑', '💸', '💎', '⏳', '💡',
    '⚔️', '🛡️', '💣', '🧸', '🍔', '🍟', '🍖', '🍣', '🍰', '☕',
    '🍷', '🍺', '🚗', '✈️', '🏝️', '🏕️', '🌙', '⭐', '🌈', '🌧️',
    '🐶', '🐱', '🦊', '🦁', '🐸', '🦄', '🐲', '👽', '🤖', '👾'
  ];

  // ── 다중 playLogs 상태 ──────────────────────────────────
  const [playLogs, setPlayLogs] = useState<PlayLog[]>(
    editRecord?.playLogs && editRecord.playLogs.length > 0
      ? editRecord.playLogs
      : [emptyLog(members)]
  );
  // 클릭한 로그 인덱스에 대해 참여멤버 피커 열림
  const [openParticipantPicker, setOpenParticipantPicker] = useState<number | null>(null);
  // 새 업데이트 카드로 자동 스크롤 용 ref
  const newLogRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);

  // 모달이 열릴 때마다 최신 로컬 오늘 날짜·멤버 목록·수정 대상 데이터를 정확히 동기화
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }

    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      setDate(editRecord?.date ?? getLocalTodayString());
      setEmoji(editRecord?.emoji ?? "🎲");
      setShowEmojiPicker(false);
      setMemo(editRecord?.memo ?? "");
      setIsReorderMode(false);
      setOpenParticipantPicker(null);

      const existingPhotos = editRecord?.photoUrls?.length
        ? editRecord.photoUrls
        : editRecord?.photoUrl
        ? [editRecord.photoUrl]
        : [];
      setPhotoSlots((prev) => {
        prev.forEach((slot) => {
          if (slot.file && slot.previewUrl.startsWith("blob:")) {
            URL.revokeObjectURL(slot.previewUrl);
          }
        });
        return existingPhotos.map((url) => ({ previewUrl: url, file: null }));
      });

      setPlayLogs(
        editRecord?.playLogs && editRecord.playLogs.length > 0
          ? editRecord.playLogs.map((l) => ({
              ...l,
              participatingMembers: getEffectiveParticipants(l, members),
              results: l.results.map((r) => ({ ...r })),
            }))
          : [emptyLog(members)]
      );
    } else if (members.length > 0) {
      // 모달이 열린 직후 비동기 멤버 로딩이 완료된 경우 빈 참여 멤버 보정
      setPlayLogs((prev) =>
        prev.map((l) =>
          !l.participatingMembers || l.participatingMembers.length === 0
            ? { ...l, participatingMembers: members.map((m) => m.id) }
            : l
        )
      );
    }
  }, [isOpen, editRecord, members]);

  // ── 드래그 앤 드롭 상태 ────────────────────────────────
  const [isReorderMode, setIsReorderMode] = useState(false);
  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: {
        distance: 5,
      }
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 150,
        tolerance: 5,
      }
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setPlayLogs((items) => {
        const oldIndex = items.findIndex((i) => i.id === active.id);
        const newIndex = items.findIndex((i) => i.id === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  if (!isOpen) return null;

  // ── 게임 선택 변경 ──────────────────────────────────────
  const handleGameChange = (logIndex: number, gameId: string) => {
    const game = boardGames.find((g) => g.id === gameId);
    setPlayLogs((prev) =>
      prev.map((log, i) =>
        i === logIndex
          ? {
            ...log,
            gameId,
            resultType: game?.resultType ?? "no_result",
            durationMinutes: game?.playTimeMinutes ?? 0,
            results: [],
          }
          : log
      )
    );
  };

  // ── 결과 입력 변경 ──────────────────────────────────────
  const handleResultChange = (
    logIndex: number,
    memberId: string,
    field: "rank" | "isWinner",
    value: number | boolean | undefined
  ) => {
    setPlayLogs((prev) =>
      prev.map((log, i) => {
        if (i !== logIndex) return log;
        const existing = log.results.find((r) => r.memberId === memberId);
        const updatedResults: PlayerResult[] = existing
          ? log.results.map((r) =>
            r.memberId === memberId ? { ...r, [field]: value } : r
          )
          : [...log.results, { memberId, [field]: value }];
        return { ...log, results: updatedResults };
      })
    );
  };

  // ── 게임 추가 (자동 스크롤 포함) ─────────────────────────
  const handleAddLog = () => {
    setPlayLogs((prev) => [...prev, emptyLog(members)]);
    // 다음 렌더링 후 새 카드로 스크롤
    setTimeout(() => {
      newLogRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  // ── 게임 삭제 ───────────────────────────────────────────
  const handleRemoveLog = (logIndex: number) => {
    setPlayLogs((prev) => prev.filter((_, i) => i !== logIndex));
  };



  // ── 참여 멤버 토글 ───────────────────────────────────────
  const handleToggleMember = (logIndex: number, memberId: string) => {
    setPlayLogs(prev => prev.map((log, i) => {
      if (i !== logIndex) return log;
      const currentParticipants = getEffectiveParticipants(log, members);
      let newParticipants: string[];
      if (currentParticipants.includes(memberId)) {
        // 최소 1명은 남겨두기 위함 (선택)
        if (currentParticipants.length <= 1) return log;
        newParticipants = currentParticipants.filter(id => id !== memberId);
      } else {
        newParticipants = [...currentParticipants, memberId];
      }
      // 불참 처리된 멤버의 기존 입력 결과도 함께 정리
      const filteredResults = log.results.filter(r => newParticipants.includes(r.memberId));
      return { ...log, participatingMembers: newParticipants, results: filteredResults };
    }));
  };

  // ── 제출 ────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (playLogs.length === 0) {
      showAlert("게임을 최소 1개 이상 추가해 주세요!", "error");
      return;
    }
    if (playLogs.some((log) => !log.gameId)) {
      showAlert("모든 게임 항목에서 게임을 선택해 주세요!", "error");
      return;
    }

    setIsUploading(true);
    const finalPhotoUrls: string[] = [];

    try {
      // 각 슬롯 처리: 새 파일이면 업로드, 기존 URL이면 그대로
      for (const slot of photoSlots) {
        if (!slot.previewUrl) continue;
        if (slot.file) {
          let uploadFile = slot.file;
          try {
            const options = { maxSizeMB: 1, maxWidthOrHeight: 1200, useWebWorker: true };
            uploadFile = await imageCompression(slot.file, options);
          } catch { /* 압축 실패 시 원본 사용 */ }

          const fileExt = slot.file.name.split('.').pop();
          const fileName = `records/${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
          const { error: uploadError } = await supabase.storage.from("images").upload(fileName, uploadFile);
          if (uploadError) throw new Error(`이미지 업로드 실패: ${uploadError.message}`);
          const { data } = supabase.storage.from("images").getPublicUrl(fileName);
          finalPhotoUrls.push(data.publicUrl);
        } else {
          finalPhotoUrls.push(slot.previewUrl);
        }
      }

      // 고아 이미지 정리 (수정 모드: 삭제된 기존 사진)
      if (isEditMode && editRecord) {
        const oldUrls = editRecord.photoUrls ?? (editRecord.photoUrl ? [editRecord.photoUrl] : []);
        for (const oldUrl of oldUrls) {
          if (!finalPhotoUrls.includes(oldUrl)) {
            const parts = oldUrl.split('/public/images/');
            if (parts.length > 1) await supabase.storage.from('images').remove([parts[1]]);
          }
        }
      }

      if (isEditMode && editRecord) {
        const updated: GatheringRecord = {
          ...editRecord,
          date,
          emoji,
          memo,
          photoUrl: finalPhotoUrls[0],
          photoUrls: finalPhotoUrls.length > 0 ? finalPhotoUrls : undefined,
          playLogs,
        };
        await updateRecord(updated);
        showAlert("기록이 수정되었습니다!", "success");
        onClose();
        navigate(`/archive?id=${updated.id}`);
      } else {
        const newRecord: GatheringRecord = {
          id: `r-${Date.now()}`,
          date,
          emoji,
          memo,
          photoUrl: finalPhotoUrls[0],
          photoUrls: finalPhotoUrls.length > 0 ? finalPhotoUrls : undefined,
          playLogs,
        };
        await addRecord(newRecord);
        showAlert("새로운 기록이 등록되었습니다!", "success");
        setDate(getLocalTodayString());
        setEmoji("🎲");
        setMemo("");
        setPhotoSlots([]);
        setPlayLogs([emptyLog(members)]);
        onClose();
        navigate(`/archive?id=${newRecord.id}`);
      }
    } catch (err: unknown) {
      console.error("Record registration error:", err);
      const message = err instanceof Error ? err.message : String(err);
      showAlert(`등록/수정 실패: ${message}`, "error");
    } finally {
      setIsUploading(false);
    }

  };

  const handleDelete = () => {
    if (!editRecord) return;
    showConfirm("정말 이 모임 기록을 삭제하시겠습니까? 관련 게임 기록도 모두 삭제됩니다.", async () => {
      try {
        await deleteRecord(editRecord.id);
        showAlert("모임 기록이 삭제되었습니다.", "success");
        onClose();
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        showAlert(`삭제 실패: ${message}`, "error");
      }
    });
  };

  return (
    <div className="fullscreen-modal-overlay">
      <div className="modal-header">
        <h2 className="modal-title">{isEditMode ? "모임 기록 수정" : "새 모임 기록 추가"}</h2>
        <button className="close-btn" onClick={onClose}>
          <X size={18} strokeWidth={1.9} />
        </button>
      </div>

      <div className="modal-body">
        <form onSubmit={handleSubmit} className="record-form">

          {/* 날짜 & 이모지 */}
          <div className="form-group date-emoji-group">
            {/* <label>언제, 어떤 분위기였나요?</label> */}
            <div className="date-emoji-inputs">
              <div className="emoji-picker-container">
                <button
                  type="button"
                  className="emoji-btn"
                  onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                >
                  {emoji}
                </button>
                {showEmojiPicker && (
                  <div className="emoji-dropdown">
                    {EMOJI_LIST.map(e => (
                      <button
                        key={e}
                        type="button"
                        onClick={() => { setEmoji(e); setShowEmojiPicker(false); }}
                      >
                        {e}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
          </div>

          {/* 인증샷 — 다중 업로드 (3장) */}
          <div className="form-group photo-upload-group">
            <label>모임 인증샷 <span className="photo-count-hint">(최대 3장)</span></label>
            <div className="photo-slots-row">
              {photoSlots.map((slot, i) => (
                <div key={i} className="photo-slot">
                  <img src={slot.previewUrl} alt={`사진 ${i + 1}`} />
                  <button
                    type="button"
                    className="photo-slot__remove"
                    onClick={() => setPhotoSlots(prev => prev.filter((_, idx) => idx !== i))}
                    aria-label="사진 삭제"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
              {photoSlots.length < 3 && (
                <button
                  type="button"
                  className="photo-add-btn"
                  onClick={() => addPhotoRef.current?.click()}
                >
                  <ImageIcon size={20} />
                  <span>{photoSlots.length === 0 ? '사진 추가' : '추가'}</span>
                </button>
              )}
            </div>
            <input
              ref={addPhotoRef}
              type="file"
              accept="image/jpeg, image/png, image/webp"
              style={{ display: "none" }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 5 * 1024 * 1024) {
                  showAlert("이미지 용량은 5MB 이하여야 합니다.", "error");
                  return;
                }
                setPhotoSlots(prev => [...prev, { previewUrl: URL.createObjectURL(file), file }]);
                e.target.value = '';
              }}
            />
          </div>

          {/* ── 게임 목록 (다중) ── */}
          <div className="play-logs-section">
            <div className="play-logs-header">
              <span className="play-logs-title">플레이한 게임</span>
              <div className="play-logs-header-actions">
                {playLogs.length > 1 && (
                  <button
                    type="button"
                    className={`reorder-mode-btn ${isReorderMode ? 'active' : ''}`}
                    onClick={() => setIsReorderMode(!isReorderMode)}
                  >
                    <ListOrdered size={14} /> {isReorderMode ? "편집 완료" : "순서 편집"}
                  </button>
                )}
                {!isReorderMode && (
                  <button
                    type="button"
                    className="add-log-btn"
                    onClick={handleAddLog}
                  >
                    <Plus size={14} /> 게임 추가
                  </button>
                )}
              </div>
            </div>

            {isReorderMode ? (
              <div className="sortable-list-container">
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext
                    items={playLogs.map(log => log.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    {playLogs.map((log, index) => (
                      <SortablePlayLogItem
                        key={log.id}
                        id={log.id}
                        log={log}
                        index={index}
                        boardGames={boardGames}
                        members={members}
                      />
                    ))}
                  </SortableContext>
                </DndContext>
              </div>
            ) : (
              <>
                {playLogs.map((log, logIndex) => {
                  const selectedGame = boardGames.find((g) => g.id === log.gameId);
              // 마지막 카드에만 ref 연결
              const isLast = logIndex === playLogs.length - 1;
              return (
                <div key={log.id} className="play-log-card" ref={isLast ? newLogRef : undefined}>
                  {/* 카드 헤더: 게임 번호 + 참여멤버 피커 + 삭제 */}
                  <div className="log-card-header">
                    <span className="log-num">GAME {logIndex + 1}</span>

                    <div className="header-actions">
                      {/* 폰 타입 참여멤버 피커 */}
                      <div className="participant-picker-wrapper">
                        <button
                          type="button"
                          className="participant-icon-btn"
                          onClick={() => setOpenParticipantPicker(
                            openParticipantPicker === logIndex ? null : logIndex
                          )}
                          title="참여 멤버 편집"
                        >
                          <Users size={15} />
                          <span className="participant-count">
                            {getEffectiveParticipants(log, members).length}
                          </span>
                        </button>

                        {/* 드롭다운 피커 */}
                        {openParticipantPicker === logIndex && (
                          <div className="participant-dropdown">
                            <p className="picker-label">참여 멤버 선택</p>
                            {members.map(m => {
                              const isParticipating = getEffectiveParticipants(log, members).includes(m.id);
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  className={`picker-member-btn ${isParticipating ? 'active' : ''}`}
                                  onClick={() => handleToggleMember(logIndex, m.id)}
                                >
                                  {m.name}
                                  {isParticipating && <span className="check">✔</span>}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>



                      {playLogs.length > 1 && (
                        <button
                          type="button"
                          className="remove-log-btn"
                          onClick={() => handleRemoveLog(logIndex)}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 게임 선택 */}
                  <div className="form-group">
                    {/* <label>어떤 게임?</label> */}
                    <select
                      value={log.gameId}
                      onChange={(e) => handleGameChange(logIndex, e.target.value)}
                      required
                    >
                      <option value="">-- 보드게임 선택 --</option>
                      {sortedBoardGames.map((game) => (
                        <option key={game.id} value={game.id}>
                          {game.name} ({game.genre})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 멤버별 결과 */}
                  {selectedGame && (
                    <div className="player-results-section">
                      {/* <h3>참여 멤버 기록</h3> */}
                      <div className="player-list">
                        {members
                          .filter(m => getEffectiveParticipants(log, members).includes(m.id))
                          .map((member) => {
                            const res = log.results.find(
                              (r) => r.memberId === member.id
                            );
                            return (
                              <div key={member.id} className="player-row">
                                <span
                                  className="member-name"
                                  style={{ color: `var(--${member.color})` }}
                                >
                                  {member.name}
                                </span>

                                {selectedGame.resultType === "ranked" && (
                                  <div className="inputs-ranked">
                                    <input
                                      type="number"
                                      placeholder="등수"
                                      min="1"
                                      value={res?.rank ?? ""}
                                      onChange={(e) =>
                                        handleResultChange(
                                          logIndex,
                                          member.id,
                                          "rank",
                                          e.target.value ? Number(e.target.value) : undefined
                                        )
                                      }
                                      required
                                    />
                                  </div>
                                )}
                                {selectedGame.resultType === "winner_only" && (
                                  <label className="input-winner">
                                    <input
                                      type="checkbox"
                                      checked={res?.isWinner ?? false}
                                      onChange={(e) =>
                                        handleResultChange(
                                          logIndex,
                                          member.id,
                                          "isWinner",
                                          e.target.checked
                                        )
                                      }
                                    />
                                    승리 👑
                                  </label>
                                )}
                                {selectedGame.resultType === "no_result" && (
                                  <span className="no-result-text">참여 🤝</span>
                                )}
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            </>
          )}
          </div>

          {/* 메모 */}
          <div className="form-group">
            <label>한 줄 메모</label>
            <textarea
              placeholder=""
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              rows={3}
            />
          </div>

          <div className="modal-actions">
            {isEditMode && (
              <button type="button" className="delete-btn" onClick={handleDelete}>
                <Trash2 size={16} /> 삭제
              </button>
            )}
            <button type="submit" className="submit-btn" disabled={isUploading}>
              {isUploading ? "업로드 중..." : (isEditMode ? "수정 완료" : "등록하기")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}