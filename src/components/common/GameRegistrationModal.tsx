import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { X, Image as ImageIcon, Trash2, Search } from "lucide-react";
import { useStore } from "../../store/useStore";
import { useAlertStore } from "../../store/useAlertStore";
import { supabase } from "../../utils/supabase";
import { BoardGame, GameResultType, GAME_GENRES } from "../../types";
import { POPULAR_GAMES, PopularGame } from "../../utils/popularGames";
import imageCompression from "browser-image-compression";
import "./GameRegistrationModal.scss";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** 수정 모드: 기존 게임을 넘기면 편집 모달로 동작 */
  editGame?: BoardGame;
}

export default function GameRegistrationModal({ isOpen, onClose, editGame }: Props) {
  const navigate = useNavigate();
  const { members, addGame, updateGame, deleteGame } = useStore();
  const { showAlert, showConfirm } = useAlertStore();
  const isEditMode = !!editGame;

  // 자체 DB 검색 관련 상태
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<PopularGame[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [name, setName] = useState(editGame?.name ?? "");
  const [genre, setGenre] = useState<string>(editGame?.genre ?? GAME_GENRES[0]);
  const [minPlayers, setMinPlayers] = useState(editGame?.minPlayers?.toString() ?? "");
  const [maxPlayers, setMaxPlayers] = useState(editGame?.maxPlayers?.toString() ?? "");
  const [playTime, setPlayTime] = useState(editGame?.playTimeMinutes?.toString() ?? "");
  const [ownerId, setOwnerId] = useState(() => {
    if (editGame?.ownerId) return editGame.ownerId;
    const hansol = members.find((m) => m.name === "한솔");
    return hansol?.id ?? members[0]?.id ?? "cafe";
  });
  const [resultType, setResultType] = useState<GameResultType>(editGame?.resultType ?? "unknown");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState(editGame?.imageUrl ?? "");
  const [description, setDescription] = useState(editGame?.description ?? "");
  const [isUploading, setIsUploading] = useState(false);
  const wasOpenRef = useRef(false);

  // 모달이 열릴 때 편집 대상 또는 기본 소유자(한솔) 상태를 정확히 동기화
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }

    const defaultOwner =
      members.find((m) => m.name === "한솔")?.id ?? members[0]?.id ?? "cafe";

    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      setSearchQuery("");
      setSearchResults([]);
      setShowDropdown(false);
      setName(editGame?.name ?? "");
      setGenre(editGame?.genre ?? GAME_GENRES[0]);
      setMinPlayers(editGame?.minPlayers?.toString() ?? "");
      setMaxPlayers(editGame?.maxPlayers?.toString() ?? "");
      setPlayTime(editGame?.playTimeMinutes?.toString() ?? "");
      setOwnerId(editGame?.ownerId ?? defaultOwner);
      setResultType(editGame?.resultType ?? "unknown");
      setImageFile(null);
      setImageUrl(editGame?.imageUrl ?? "");
      setDescription(editGame?.description ?? "");
    } else if (!editGame && ownerId === "cafe" && members.length > 0) {
      const hansol = members.find((m) => m.name === "한솔");
      if (hansol) setOwnerId(hansol.id);
    }
  }, [isOpen, editGame, members, ownerId]);

  // 드롭다운 외부 클릭 시 닫기
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // 검색어 변경 시 즉시 로컬 DB 필터링
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const query = searchQuery.replace(/\s+/g, "").toLowerCase();
    const results = POPULAR_GAMES.filter(game =>
      game.name.replace(/\s+/g, "").toLowerCase().includes(query)
    );
    setSearchResults(results);
  }, [searchQuery]);

  if (!isOpen) return null;

  const handleSelect = (game: PopularGame) => {
    setShowDropdown(false);
    setSearchQuery(""); // 선택 후 검색어 초기화

    setName(game.name);
    setGenre(game.genre);
    setMinPlayers(game.minPlayers.toString());
    setMaxPlayers(game.maxPlayers.toString());
    setPlayTime(game.playTimeMinutes.toString());

    if (game.imageUrl) {
      setImageUrl(game.imageUrl);
      setImageFile(null); // 외부 URL이므로 파일은 비움
    }
    if (game.description) {
      setDescription(game.description);
    }
    showAlert(`'${game.name}' 정보를 자동으로 채웠습니다!`, "success");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUploading(true);

    let finalImageUrl = imageUrl;

    try {
      if (imageFile) {
        // 1. 이미지 압축 (최대 1MB, 1200px)
        let uploadFile = imageFile;
        try {
          const options = {
            maxSizeMB: 1,
            maxWidthOrHeight: 1200,
            useWebWorker: true,
          };
          uploadFile = await imageCompression(imageFile, options);
        } catch (error) {
          console.error("이미지 압축 실패:", error);
          // 압축 실패 시 원본 사용
        }

        const fileExt = imageFile.name.split('.').pop();
        const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;

        const { error: uploadError } = await supabase.storage
          .from("images")
          .upload(`games/${fileName}`, uploadFile);

        if (uploadError) {
          console.error("Storage upload error:", uploadError);
          throw new Error(`이미지 업로드 실패: ${uploadError.message}`);
        }

        const { data } = supabase.storage.from("images").getPublicUrl(`games/${fileName}`);
        finalImageUrl = data.publicUrl;
      }

      // 2. 고아 이미지 정리 로직 (기존 이미지가 Supabase Storage에 있는 경우에만)
      if (isEditMode && editGame && editGame.imageUrl && editGame.imageUrl !== finalImageUrl) {
        if (editGame.imageUrl.includes('/public/images/')) {
          const parts = editGame.imageUrl.split('/public/images/');
          if (parts.length > 1) {
            await supabase.storage.from('images').remove([parts[1]]);
          }
        }
      }

      const gameData: BoardGame = {
        id: editGame?.id ?? `g-${Date.now()}`,
        name,
        genre: genre as BoardGame["genre"],
        minPlayers: Number(minPlayers),
        maxPlayers: Number(maxPlayers),
        playTimeMinutes: Number(playTime),
        ownerId,
        resultType,
        imageUrl: finalImageUrl || undefined,
        description: description || undefined,
      };

      if (isEditMode && editGame) {
        await updateGame(gameData);
        showAlert(`'${name}' 수정 완료!`, "success");
        onClose();
        navigate("/library");
      } else {
        await addGame(gameData);
        showAlert(`'${name}' 등록 완료!`, "success");
        setName("");
        setGenre(GAME_GENRES[0]);
        setMinPlayers("");
        setMaxPlayers("");
        setPlayTime("");
        // setOwnerId는 초기화하지 않고 이전 선택값 유지
        setResultType("unknown");
        setImageFile(null);
        setImageUrl("");
        setDescription("");
        onClose();
        navigate("/library");
      }
    } catch (err: unknown) {
      console.error("Game registration error:", err);
      const message = err instanceof Error ? err.message : String(err);
      showAlert(`${isEditMode ? "수정" : "등록"} 실패: ${message}`, "error");
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = () => {
    if (!editGame) return;
    showConfirm(`정말 '${editGame.name}'을(를) 삭제하시겠습니까?`, async () => {
      try {
        await deleteGame(editGame.id);
        showAlert("게임이 삭제되었습니다.", "success");
        onClose();
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        showAlert(`삭제 실패: ${message}`, "error");
      }
    });
  };

  return (
    <div className="fullscreen-modal-overlay">
      <header className="modal-header">
        <h2 className="modal-title">{isEditMode ? "게임 정보 수정" : "새로운 게임 등록"}</h2>
        <button className="close-btn" onClick={onClose}>
          <X size={18} strokeWidth={1.9} />
        </button>
      </header>

      <div className="modal-body">
        <form onSubmit={handleSubmit} className="registration-form">

          {/* 자체 DB 자동완성 검색 영역 */}
          {!isEditMode && (
            <div className="form-group bgg-search-wrapper" ref={dropdownRef}>
              <label>보드게임 검색</label>
              <div className="search-input-box">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setShowDropdown(true);
                  }}
                  onFocus={() => setShowDropdown(true)}
                  placeholder="보드게임 이름 입력 (예: 스플렌더)"
                />
                <button type="button" className="search-btn" disabled>
                  <Search size={18} strokeWidth={1.8} />
                </button>
              </div>

              {showDropdown && searchQuery.trim() !== "" && (
                <div className="bgg-dropdown">
                  {searchResults.length > 0 ? (
                    searchResults.map(game => (
                      <div key={game.name} className="bgg-item" onClick={() => handleSelect(game)}>
                        <span className="item-name">{game.name}</span>
                        <span className="item-year">{game.genre}</span>
                      </div>
                    ))
                  ) : (
                    <div className="bgg-empty">목록에 없는 게임입니다. 아래에 직접 입력해주세요.</div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="form-group image-input-group">
            <label>게임 표지 이미지 (선택)</label>
            <div className="image-preview-wrapper">
              <div className="image-preview-box" onClick={() => document.getElementById("game-image-upload")?.click()}>
                {imageUrl ? (
                  <img src={imageUrl} alt="미리보기" className="preview-img" />
                ) : (
                  <div className="empty-preview">
                    <ImageIcon size={40} />
                    <span>클릭하여 사진첩에서<br />이미지를 업로드하세요</span>
                  </div>
                )}
              </div>
              {imageUrl && (
                <button
                  type="button"
                  className="remove-image-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    setImageFile(null);
                    setImageUrl("");
                  }}
                >
                  <X size={16} />
                </button>
              )}
            </div>
            <input
              id="game-image-upload"
              type="file"
              accept="image/jpeg, image/png, image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  if (file.size > 3 * 1024 * 1024) {
                    showAlert("이미지 용량은 3MB 이하여야 합니다.", "error");
                    return;
                  }
                  setImageFile(file);
                  const localUrl = URL.createObjectURL(file);
                  setImageUrl(localUrl);
                }
              }}
              style={{ display: "none" }}
            />
          </div>

          <div className="form-group">
            <label>게임 이름</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="예: 스플렌더"
            />
          </div>

          <div className="form-group">
            <label>게임 한 줄 메모 (선택)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="예: 우주로 떠나는 고도의 심리전"
            />
          </div>

          <div className="form-group">
            <label>장르</label>
            <select value={genre} onChange={(e) => setGenre(e.target.value)}>
              {GAME_GENRES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div className="form-row triple-row">
            <div className="form-group">
              <label>최소 인원</label>
              <input
                type="number"
                required
                min="1"
                value={minPlayers}
                onChange={(e) => setMinPlayers(e.target.value)}
                placeholder="2"
              />
            </div>
            <div className="form-group">
              <label>최대 인원</label>
              <input
                type="number"
                required
                min="1"
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(e.target.value)}
                placeholder="4"
              />
            </div>
            <div className="form-group">
              <label>플레이 타임</label>
              <select
                value={playTime}
                onChange={(e) => setPlayTime(e.target.value)}
                required
              >
                <option value="">- 선택 -</option>
                <option value="15">15분 이하</option>
                <option value="30">30분</option>
                <option value="45">45분</option>
                <option value="60">1시간</option>
                <option value="90">1시간 30분</option>
                <option value="120">2시간 이상</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label>소유자</label>
            <select
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
              <option value="cafe">공용/카페</option>
            </select>
          </div>

          <div className="form-group">
            <label>결과 기록 방식</label>
            <div className="result-type-segment">
              {[
                { value: "unknown", icon: "🤔", label: "나중에" },
                { value: "ranked",  icon: "🏆", label: "점수/순위" },
                { value: "winner_only", icon: "⚔️", label: "승패만" },
                { value: "no_result", icon: "🤝", label: "승패없음" },
              ].map(({ value, icon, label }) => (
                <button
                  key={value}
                  type="button"
                  className={`result-type-btn ${resultType === value ? "active" : ""}`}
                  onClick={() => setResultType(value as GameResultType)}
                >
                  <span className="rt-icon">{icon}</span>
                  <span className="rt-label">{label}</span>
                </button>
              ))}
            </div>
            <p className="result-type-hint">
              {resultType === "unknown" && "아직 안 해봐서 몰라요 — 나중에 수정 가능"}
              {resultType === "ranked" && "예: 스플렌더, 카탄 — 점수·순위를 입력"}
              {resultType === "winner_only" && "예: 아발론, 머더미스터리 — 승자/패자 구분"}
              {resultType === "no_result" && "예: 협력게임 — 승패 없이 참여 기록만"}
            </p>
          </div>

          <div className="modal-actions">
            {isEditMode && (
              <button type="button" className="delete-btn" onClick={handleDelete}>
                <Trash2 size={16} /> 삭제
              </button>
            )}
            <button type="submit" className="submit-btn" disabled={isUploading}>
              {isUploading ? "처리 중..." : (isEditMode ? "수정 완료" : "등록하기")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
