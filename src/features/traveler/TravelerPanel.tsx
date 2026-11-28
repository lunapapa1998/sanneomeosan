"use client";

import { useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import { Avatar, type AvatarMotion } from "@/game/core/Avatar";
import { useGame } from "@/game/core/store";
import { Cover } from "@/features/seoullo/SeoulloFlow";
import { BRAND } from "@/lib/brand";
import { useJournal } from "@/lib/journal";
import { NICKNAME_MAX } from "@/lib/profile";
import { HATS, OUTFITS, isHatOpen, isOutfitOpen, regionIdsOf, resolveLook, type Look } from "@/lib/traveler";

/** 미리보기 속의 여행자. 돌려 보는 각도만 바깥에서 받는다. */
function Figure({ look, turn, walking }: { look: Look; turn: number; walking: boolean }) {
  const group = useRef<THREE.Group>(null);
  const motion = useRef<AvatarMotion>({ phase: 0, moving: 0, sit: 0, lie: 0, recline: 0 });
  useFrame((_, dt) => {
    const m = motion.current;
    m.moving += ((walking ? 1 : 0) - m.moving) * Math.min(1, dt * 6);
    m.phase += dt * 7 * m.moving;
    if (group.current) group.current.rotation.y += (turn - group.current.rotation.y) * Math.min(1, dt * 8);
  });
  return (
    <group ref={group} position={[0, -0.95, 0]}>
      <Avatar outfit={look.outfit} eyes={look.eyes} hat={look.hat} motion={motion} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]} receiveShadow>
        <circleGeometry args={[0.95, 40]} />
        <meshLambertMaterial color="#E7E0D0" />
      </mesh>
    </group>
  );
}

/**
 * 나의 여행자. 받은 초대장으로 열린 옷과 머리 장식을 골라 입는다.
 * 무엇이 열려 있는지는 언제나 초대장에서 계산한다. 고른 것만 이 기기에 저장한다.
 */
export function TravelerPanel() {
  const closeOverlay = useGame((s) => s.closeOverlay);
  const profile = useGame((s) => s.profile);
  const updateProfile = useGame((s) => s.updateProfile);
  const invitations = useJournal((s) => s.invitations);
  const [turn, setTurn] = useState(0.35);
  const [walking, setWalking] = useState(false);
  const regionIds = regionIdsOf(invitations);
  const look = resolveLook({ outfit: profile.outfit, hat: profile.hat }, regionIds);
  // 저장해 둔 옷이 더는 열려 있지 않으면 화이트를 입고 있는 것으로 보여 준다.
  const worn = isOutfitOpen(profile.outfit, regionIds) ? profile.outfit : "white";
  const eyeName = ["졸린 듯한 실눈", "조금 동그래진 눈", "동글동글한 눈"][look.eyes];

  return (
    <Cover title={BRAND.service} onBack={closeOverlay} backLabel="돌아가기">
      <h1>{BRAND.traveler}</h1>
      <p className="page-kicker">{BRAND.storyLines[1]}</p>
      <p className="page-lead">{BRAND.collectionCopy}</p>

      <div className="traveler-stage">
        <Canvas flat shadows dpr={[1, 2]} camera={{ fov: 30, position: [0, 0.35, 5.4] }} gl={{ antialias: true }} aria-label="여행자 미리보기">
          <color attach="background" args={["#EFE9DC"]} />
          <hemisphereLight args={["#FFFFFF", "#D9D2C2", 1.25]} />
          <directionalLight position={[2.5, 4.5, 3.5]} intensity={1.5} castShadow shadow-mapSize={[1024, 1024]} />
          <Figure look={look} turn={turn} walking={walking} />
        </Canvas>
      </div>
      <div className="traveler-turn">
        <label className="field">
          <span>돌려 보기</span>
          <input type="range" min={-3.14} max={3.14} step={0.01} value={turn} onChange={(e) => setTurn(Number(e.target.value))} />
        </label>
        <button type="button" className="choice" aria-pressed={walking} onClick={() => setWalking(!walking)}>
          걸어 보기
        </button>
      </div>
      <p className="note">
        눈은 {eyeName}입니다. 받은 초대장이 늘수록 눈이 동그래집니다. 서울에 대한 호기심과 발견의 즐거움을 뜻하며, 보는 능력과는 아무 관계가 없습니다.
      </p>

      <section className="home-section" aria-labelledby="t-outfit">
        <h2 id="t-outfit">티셔츠</h2>
        <div className="wardrobe" role="radiogroup" aria-label="티셔츠 색">
          {OUTFITS.map((o) => {
            const open = isOutfitOpen(o.id, regionIds);
            return (
              <label key={o.id} className={`wardrobe-item${open ? "" : " is-locked"}`}>
                <input type="radio" name="outfit" checked={worn === o.id} disabled={!open} onChange={() => updateProfile({ outfit: o.id })} />
                <span className="wardrobe-swatch" style={{ background: o.hex }} aria-hidden="true" />
                <span className="wardrobe-name">{o.name}</span>
                <span className="wardrobe-from">{open ? (o.regionId ? "열림" : "처음부터") : `${o.from}으로 열려요`}</span>
              </label>
            );
          })}
        </div>
      </section>

      <section className="home-section" aria-labelledby="t-hat">
        <h2 id="t-hat">머리 장식</h2>
        <div className="wardrobe" role="radiogroup" aria-label="머리 장식">
          <label className="wardrobe-item">
            <input type="radio" name="hat" checked={!look.hat} onChange={() => updateProfile({ hat: null })} />
            <span className="wardrobe-swatch is-none" aria-hidden="true" />
            <span className="wardrobe-name">없음</span>
            <span className="wardrobe-from">장식 없이</span>
          </label>
          {HATS.map((h) => {
            const open = isHatOpen(h.id, regionIds);
            return (
              <label key={h.id} className={`wardrobe-item${open ? "" : " is-locked"}`}>
                <input type="radio" name="hat" checked={look.hat === h.id} disabled={!open} onChange={() => updateProfile({ hat: h.id })} />
                <span className={`wardrobe-swatch is-${h.id}`} aria-hidden="true" />
                <span className="wardrobe-name">{h.name}</span>
                <span className="wardrobe-from">{open ? h.story : `${h.from}으로 열려요`}</span>
              </label>
            );
          })}
        </div>
        <p className="note">옷과 장식은 자유롭게 섞어 입을 수 있습니다. 장식은 한 번에 하나만 씁니다.</p>
      </section>

      <section className="home-section" aria-labelledby="t-name">
        <h2 id="t-name">이름</h2>
        <label className="field">
          <span>여행자의 이름</span>
          <input type="text" value={profile.nickname} maxLength={NICKNAME_MAX} autoComplete="off" onChange={(e) => updateProfile({ nickname: e.target.value })} />
        </label>
        <p className="note">
          고른 옷과 장식, 이름은 이 기기의 브라우저에만 저장됩니다. 다른 기기에서는 이어지지 않으며, 브라우저 데이터를 지우면 초대장과 함께 사라집니다.
        </p>
      </section>
    </Cover>
  );
}
