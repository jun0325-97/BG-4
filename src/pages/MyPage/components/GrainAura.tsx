// src/pages/MyPage/components/GrainAura.tsx
// 🌾 캐릭터 뒤 은은한 그레인 그라데이션 오라 SVG (초경량 정적 벡터)

import { memo } from "react";

interface GrainAuraProps {
  color: string;
  memberId: string;
}

function GrainAura({ color, memberId }: GrainAuraProps) {
  const gradId = `aura-grad-${memberId}`;
  const filterId = `aura-noise-${memberId}`;
  const maskId = `aura-mask-${memberId}`;

  return (
    <svg
      className="char-grain-aura"
      viewBox="0 0 160 160"
      width="135"
      height="135"
      aria-hidden="true"
    >
      <defs>
        {/* 1. 은은한 방사형 컬러 그라데이션 */}
        <radialGradient id={gradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={color} stopOpacity="0.55" />
          <stop offset="35%" stopColor={color} stopOpacity="0.32" />
          <stop offset="65%" stopColor={color} stopOpacity="0.12" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </radialGradient>

        {/* 2. 초경량 미세 그레인 노이즈 필터 (160x160 국소 영역 전용) */}
        <filter
          id={filterId}
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          filterUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.82"
            numOctaves="2"
            stitchTiles="stitch"
            result="noise"
          />
          <feColorMatrix
            type="matrix"
            values="0 0 0 0 1
                    0 0 0 0 1
                    0 0 0 0 1
                    0 0 0 0.42 0"
            in="noise"
            result="monoNoise"
          />
          <feComposite operator="in" in="monoNoise" in2="SourceGraphic" result="grain" />
        </filter>

        {/* 3. 중심에서 자연스럽게 사라지는 페이드 마스크 */}
        <radialGradient id={`mask-radial-${memberId}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.6" />
          <stop offset="85%" stopColor="#ffffff" stopOpacity="0.15" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>

        <mask id={maskId}>
          <circle cx="80" cy="80" r="75" fill={`url(#mask-radial-${memberId})`} />
        </mask>
      </defs>

      {/* 부드러운 언더레이 베이스 컬러 */}
      <circle cx="80" cy="80" r="75" fill={`url(#${gradId})`} />

      {/* 은은한 그레인(모래/필름 노이즈) 질감 오버레이 */}
      <circle
        cx="80"
        cy="80"
        r="75"
        fill={`url(#${gradId})`}
        filter={`url(#${filterId})`}
        mask={`url(#${maskId})`}
        opacity="0.95"
      />
    </svg>
  );
}

export default memo(GrainAura);
