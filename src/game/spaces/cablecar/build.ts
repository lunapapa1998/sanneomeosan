import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Season } from "./seasons";
import { useCablecar } from "./state";

/**
 * 같은 재질의 도형 여러 개를 하나의 메시로 합친다.
 * 승강장·객차처럼 상자 수십 개로 된 구조물을 재질 수만큼만 그리게 해서, 모바일에서도 가볍다.
 */
export class Batch {
  private parts: THREE.BufferGeometry[] = [];
  private base = new THREE.Matrix4();
  private local = new THREE.Matrix4();
  private position = new THREE.Vector3();
  private quaternion = new THREE.Quaternion();
  private euler = new THREE.Euler();
  private scale = new THREE.Vector3(1, 1, 1);

  /** 이후에 넣는 도형들의 기준 위치와 방향(y축 회전). */
  at(x = 0, y = 0, z = 0, heading = 0): this {
    this.base.makeRotationY(heading).setPosition(x, y, z);
    return this;
  }

  add(geometry: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): this {
    this.euler.set(rx, ry, rz, "YXZ");
    this.quaternion.setFromEuler(this.euler);
    this.local.compose(this.position.set(x, y, z), this.quaternion, this.scale);
    geometry.applyMatrix4(this.local).applyMatrix4(this.base);
    this.parts.push(geometry);
    return this;
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): this {
    return this.add(new THREE.BoxGeometry(w, h, d), x, y, z, ry, rx, rz);
  }

  cyl(top: number, bottom: number, h: number, sides: number, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): this {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, sides, 1), x, y, z, ry, rx, rz);
  }

  build(): THREE.BufferGeometry {
    if (this.parts.length === 0) return new THREE.BufferGeometry();
    const merged = mergeGeometries(this.parts, false) ?? new THREE.BufferGeometry();
    for (const part of this.parts) part.dispose();
    this.parts = [];
    return merged;
  }
}

/** 로우폴리 공통 재질. */
export function flat(color: string, extra: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
}

/**
 * 계절이 바뀌면 색을 다시 칠한다.
 * 세계를 새로 만들지 않고, 이미 있는 메시의 색·재질만 고친다(paint 안에서 처리).
 * React 상태를 거치지 않고 프레임 안에서 확인하므로 화면이 다시 그려지지 않는다.
 */
export function useSeasonPaint(paint: (season: Season) => void): void {
  const applied = useRef<{ season: Season | null; paint: ((season: Season) => void) | null }>({ season: null, paint: null });
  useFrame(() => {
    const season = useCablecar.getState().season;
    const last = applied.current;
    if (last.season === season && last.paint === paint) return;
    last.season = season;
    last.paint = paint;
    paint(season);
  });
}
