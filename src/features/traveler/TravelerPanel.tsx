"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { CanvasTexture, SRGBColorSpace } from "three";
import type * as THREE from "three";
import { Avatar, type AvatarMotion } from "@/game/core/Avatar";
import { useGame } from "@/game/core/store";
import { Cover } from "@/features/seoullo/SeoulloFlow";
import { BRAND } from "@/lib/brand";
import { useJournal } from "@/lib/journal";
import { NicknameField } from "@/components/NicknameField";
import { DEFAULT_HEART, HATS, OUTFITS, isHatOpen, isOutfitOpen, regionIdsOf, resolveLook, type Look } from "@/lib/traveler";

/** 미리보기에서 여행자가 서는 높이(발바닥). */
const FIGURE_Y = -1.07;
/** 여행자의 키(발끝~정수리)와 머리 장식이 그 위로 더하는 높이. 구도를 장식에 맞추는 데만 쓴다. */
const FIGURE_HEIGHT = 1.8;
const HAT_RISE: Record<string, number> = { donkatsu: 0.24, baguette: 0.14 };

/**
 * 18차: 미리보기의 바닥. 가장자리로 갈수록 배경색에 녹아드는 둥근 무대(딱딱한 원판 대신). 그림자를 받는다.
 * 기기 안에서 작은 그림 한 장을 그릴 뿐이다.
 */
function useStageFloor(): THREE.CanvasTexture | null {
  const map = useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 63);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.62, "rgba(255,255,255,0.9)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return texture;
  }, []);
  useEffect(() => () => map?.dispose(), [map]);
  return map;
}

/** 미리보기 속의 여행자. 돌려 보는 각도만 바깥에서 받는다. */
function Figure({ look, turn, walking, name }: { look: Look; turn: number; walking: boolean; name: string }) {
  const group = useRef<THREE.Group>(null);
  const motion = useRef<AvatarMotion>({ phase: 0, moving: 0, sit: 0, lie: 0, recline: 0 });
  const floor = useStageFloor();
  const top = FIGURE_HEIGHT + (look.hat ? (HAT_RISE[look.hat] ?? 0) : 0);
  useFrame((state, dt) => {
    const m = motion.current;
    m.moving += ((walking ? 1 : 0) - m.moving) * Math.min(1, dt * 6);
    m.phase += dt * 7 * m.moving;
    if (group.current) group.current.rotation.y += (turn - group.current.rotation.y) * Math.min(1, dt * 8);
    // 18차 구도: 발끝부터 장식 꼭대기까지가 상자 높이의 약 80%를 채우도록 카메라를 당기고 물린다.
    // 가로가 좁은 상자(휴대전화)에서는 어깨와 팔이 잘리지 않게 폭도 맞춘다. 가장 높은 장식(남산 왕돈까스 접시)도 위쪽에 닿지 않는다(남산타워 장식은 2026-12-03에 뺐다).
    const camera = state.camera as THREE.PerspectiveCamera;
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const distance = Math.max((top + 0.62) / (2 * tan), 1.75 / (2 * tan * camera.aspect));
    const centerY = FIGURE_Y + top / 2 - 0.04;
    const k = Math.min(1, dt * 5);
    camera.position.x += (0 - camera.position.x) * k;
    camera.position.y += (centerY + 0.28 - camera.position.y) * k;
    camera.position.z += (distance - camera.position.z) * k;
    camera.lookAt(0, centerY, 0);
  });
  return (
    <group ref={group} position={[0, FIGURE_Y, 0]}>
      <Avatar outfit={look.outfit} eyes={look.eyes} hat={look.hat} heart={look.heart} word={look.word} name={name} motion={motion} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]} receiveShadow>
        <circleGeometry args={[1.05, 48]} />
        <meshLambertMaterial color="#E2DAC8" map={floor} transparent depthWrite={false} />
      </mesh>
    </group>
  );
}

/** 색상(0~360)과 진하기(0~1)를 #RRGGBB 로. 밝기는 언제나 가장 밝게 둔다. */
function wheelColor(hue: number, strength: number): string {
  const c = strength;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = 1 - c;
  const [r, g, b] = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x] : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];
  const hex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`.toUpperCase();
}

/** #RRGGBB 를 색상(0~360)과 진하기(0~1)로. 원 위의 손잡이 자리를 정하는 데 쓴다. */
function wheelSpot(color: string): { hue: number; strength: number } {
  const n = parseInt(color.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return { hue: 0, strength: 0 };
  const hue = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { hue: hue * 60, strength: max === 0 ? 0 : d / max };
}

/**
 * 하트 색 고르기. 둥근 색 원을 누르거나 끌면 그 자리의 색이 바로 하트에 입혀진다.
 * 원의 둘레는 색상, 가운데로 갈수록 옅은 색이다. 원을 누르기 어려운 사람을 위해 아래에 같은 일을 하는 막대 두 개를 둔다.
 */
function HeartWheel({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  const { hue, strength } = wheelSpot(value);
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (box.left + box.width / 2);
    const dy = e.clientY - (box.top + box.height / 2);
    // 위쪽이 0도, 시계 방향으로 돈다(색 원의 그림과 같은 기준).
    const angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
    onChange(wheelColor((angle + 360) % 360, Math.min(1, Math.hypot(dx, dy) / (box.width / 2))));
  };
  const rad = (hue * Math.PI) / 180;
  return (
    <div className="heart-pick">
      <div
        className="heart-wheel"
        aria-hidden="true"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pick(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons > 0) pick(e);
        }}
      >
        <span className="heart-wheel-dot" style={{ left: `${50 + Math.sin(rad) * strength * 50}%`, top: `${50 - Math.cos(rad) * strength * 50}%`, background: value }} />
      </div>
      <div className="heart-bars">
        <p className="heart-now">
          <span className="heart-now-shape" style={{ color: value }} aria-hidden="true">
            ♥
          </span>
          지금의 하트 색
        </p>
        <label className="field">
          <span>색상</span>
          <input type="range" min={0} max={359} step={1} value={Math.round(hue)} onChange={(e) => onChange(wheelColor(Number(e.target.value), strength || 1))} />
        </label>
        <label className="field">
          <span>선명도</span>
          <input type="range" min={0} max={100} step={1} value={Math.round(strength * 100)} onChange={(e) => onChange(wheelColor(hue, Number(e.target.value) / 100))} />
        </label>
        <button type="button" className="link-button" onClick={() => onChange(DEFAULT_HEART)}>
          기본 색으로 되돌리기
        </button>
      </div>
    </div>
  );
}

/**
 * 나의 여행자. 지금의 모습과, 지금 입을 수 있는 옷과 장식만 보여 준다.
 * 무엇이 열려 있는지는 받은 스탬프와 다녀온 공간에서 계산한다. 고른 것(옷, 장식, 하트 색, 이름)만 이 기기에 저장한다.
 */
export function TravelerPanel() {
  const closeOverlay = useGame((s) => s.closeOverlay);
  const profile = useGame((s) => s.profile);
  const updateProfile = useGame((s) => s.updateProfile);
  const stamps = useJournal((s) => s.stamps);
  const visited = useJournal((s) => s.visited);
  const [turn, setTurn] = useState(0.35);
  const [walking, setWalking] = useState(false);
  const unlocks = { regionIds: regionIdsOf(stamps), visited };
  const look = resolveLook({ outfit: profile.outfit, hat: profile.hat, heart: profile.heart }, unlocks);
  // 저장해 둔 옷이 더는 열려 있지 않으면 화이트를 입고 있는 것으로 보여 준다.
  const worn = isOutfitOpen(profile.outfit, unlocks) ? profile.outfit : "white";
  const outfits = OUTFITS.filter((o) => isOutfitOpen(o.id, unlocks));
  const hats = HATS.filter((h) => isHatOpen(h.id, unlocks));
  // 아직 열리지 않은 것이 있는지만 본다. 몇 개인지는 세어 보이지 않는다(물건이 늘어도 문구를 고치지 않게).
  const waiting = OUTFITS.length - outfits.length + HATS.length - hats.length > 0;

  return (
    <Cover title={BRAND.service} onBack={closeOverlay} backLabel="돌아가기">
      <h1>내 여행자 꾸미기</h1>
      <p className="page-lead">스탬프를 모을수록 옷과 장식이 하나씩 열려요!</p>

      <div className="traveler-stage">
        <Canvas flat shadows dpr={[1, 2]} camera={{ fov: 30, position: [0, 0.35, 5.4] }} gl={{ antialias: true }} aria-label={`여행자 미리보기, 티셔츠 앞에 I 하트 ${look.word}, 뒤에 ${profile.nickname.trim() || "이름 없음"}`}>
          <color attach="background" args={["#EFE9DC"]} />
          {/* 18차 조명: 따뜻한 주광(그림자), 왼쪽의 옅은 보조광, 뒤에서 머리와 어깨의 윤곽을 살리는 역광. */}
          <hemisphereLight args={["#FFFFFF", "#D9D2C2", 1.15]} />
          <directionalLight position={[2.5, 4.5, 3.5]} intensity={1.45} color="#FFF6E8" castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-normalBias={0.02} />
          <directionalLight position={[-3, 1.6, 2.2]} intensity={0.32} color="#E8F0FF" />
          <directionalLight position={[-1.8, 3.2, -3.4]} intensity={0.75} color="#FFFFFF" />
          <Figure look={look} turn={turn} walking={walking} name={profile.nickname} />
        </Canvas>
      </div>
      <div className="traveler-turn">
        <label className="field">
          <span>앞뒤 살펴보기</span>
          <input type="range" min={-3.14} max={3.14} step={0.01} value={turn} onChange={(e) => setTurn(Number(e.target.value))} />
        </label>
        <button type="button" className="choice" aria-pressed={walking} onClick={() => setWalking(!walking)}>
          걸어 보기
        </button>
      </div>
      <p className="note">처음엔 살짝 졸린 눈! 스탬프를 모을수록 호기심에 눈이 동그래져요. 눈 모양은 서울에 대한 호기심을 표현한 것으로, 보는 능력과는 관계가 없습니다.</p>

      <section className="home-section" aria-labelledby="t-outfit">
        <h2 id="t-outfit">티셔츠</h2>
        <div className="wardrobe" role="radiogroup" aria-label="티셔츠 색">
          {outfits.map((o) => (
            <label key={o.id} className="wardrobe-item">
              <input type="radio" name="outfit" checked={worn === o.id} onChange={() => updateProfile({ outfit: o.id })} />
              <span className="wardrobe-swatch" style={{ background: o.hex }} aria-hidden="true" />
              <span className="wardrobe-name">{o.name}</span>
              <span className="wardrobe-from">I ♥ {o.word}</span>
            </label>
          ))}
        </div>
      </section>

      <section className="home-section" aria-labelledby="t-heart">
        <h2 id="t-heart">하트 색 고르기</h2>
        <HeartWheel value={look.heart} onChange={(heart) => updateProfile({ heart })} />
      </section>

      {hats.length > 0 && (
        <section className="home-section" aria-labelledby="t-hat">
          <h2 id="t-hat">머리 장식</h2>
          <div className="wardrobe" role="radiogroup" aria-label="머리 장식">
            <label className="wardrobe-item">
              <input type="radio" name="hat" checked={!look.hat} onChange={() => updateProfile({ hat: null })} />
              <span className="wardrobe-swatch is-none" aria-hidden="true" />
              <span className="wardrobe-name">없음</span>
            </label>
            {hats.map((h) => (
              <label key={h.id} className="wardrobe-item">
                <input type="radio" name="hat" checked={look.hat === h.id} onChange={() => updateProfile({ hat: h.id })} />
                <span className={`wardrobe-swatch is-${h.id}`} aria-hidden="true" />
                <span className="wardrobe-name">{h.name}</span>
                <span className="wardrobe-from">{h.story}</span>
              </label>
            ))}
          </div>
        </section>
      )}

      {waiting && <p className="note">아직 만나지 못한 옷과 장식이 있어요! 더 많은 장소를 둘러보고 스탬프를 모아 하나씩 만나보세요.</p>}

      <section className="home-section" aria-labelledby="t-name">
        <h2 id="t-name">여행자 이름</h2>
        {/* 17차: 이름은 티셔츠 뒷면에 적힌다(앞면은 지역 문구). 16차의 "앞면에 표시될 이름입니다."에서 앞면만 뒷면으로 바꿨다. */}
        <NicknameField
          label="여행자 이름"
          hint="티셔츠 뒷면에 표시될 이름입니다."
          placeholder="이름을 입력하세요"
          value={profile.nickname}
          onChange={(nickname) => updateProfile({ nickname })}
        />
        <p className="note">내가 고른 옷과 장식, 하트 색, 이름은 이 기기에만 저장돼요.</p>
      </section>
    </Cover>
  );
}
