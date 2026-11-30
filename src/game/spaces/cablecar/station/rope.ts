import * as THREE from "three";
import { cableY, LINE_X } from "../world";

/**
 * 18차 디자인 보완(철탑): 줄 두 가닥의 관.
 * 예전 관은 점들을 부드러운 곡선(Catmull-Rom)으로 이은 뒤 길이를 고르게 다시 나눠 그려서, 줄이 꺾이는 철탑 꼭대기와
 * 승강장 끝에서 모서리를 깎고 지나갔다(철탑 꼭대기에서 최대 십여 cm 아래). 객차는 cableY 를 그대로 따라가므로,
 * 줄 아래에 받침 바퀴를 붙이려면 그린 줄이 그 길과 같아야 한다. 그래서 cableY 의 점들을 곧은 마디로 바로 잇는다.
 * 점 사이(3.2m)의 처짐 차이는 수 mm 라 보이지 않고, 꺾이는 점(철탑, 승강장 끝)이 모두 점에 들어 있어 정확히 꺾인다.
 * 줄의 길(cableY)과 객차의 움직임은 바꾸지 않는다.
 */
export function ropeGeometry(zs: readonly number[], radius: number, sides: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const n = new THREE.Vector3();
  const prev = new THREE.Vector3();
  const next = new THREE.Vector3();
  for (const x of [-LINE_X, LINE_X]) {
    const start = positions.length / 3;
    for (let i = 0; i < zs.length; i++) {
      p.set(x, cableY(zs[i]), zs[i]);
      const a = zs[Math.max(0, i - 1)];
      const b = zs[Math.min(zs.length - 1, i + 1)];
      prev.set(x, cableY(a), a);
      next.set(x, cableY(b), b);
      t.subVectors(next, prev).normalize();
      // 줄은 y-z 평면 안에 있으므로, 단면의 두 축은 x 축과 그 평면 안의 수직 방향이다.
      n.set(0, t.z, -t.y).normalize();
      for (let k = 0; k < sides; k++) {
        const angle = (k / sides) * Math.PI * 2 + Math.PI / sides;
        const cx = Math.cos(angle) * radius;
        const cn = Math.sin(angle) * radius;
        positions.push(p.x + cx, p.y + n.y * cn, p.z + n.z * cn);
      }
    }
    for (let i = 0; i < zs.length - 1; i++) {
      for (let k = 0; k < sides; k++) {
        const a = start + i * sides + k;
        const b = start + i * sides + ((k + 1) % sides);
        const c = a + sides;
        const d = b + sides;
        indices.push(a, c, b, b, c, d);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  // 면이 바깥을 보는지 확인하고, 거꾸로면 뒤집는다(점의 순서가 z 내림차순이라 방향이 정해져 있지만 안전하게).
  const pos = g.getAttribute("position");
  const nor = g.getAttribute("normal");
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  v.fromBufferAttribute(pos, 0).sub(new THREE.Vector3(-LINE_X, cableY(zs[0]), zs[0]));
  w.fromBufferAttribute(nor, 0);
  if (v.dot(w) < 0) {
    const idx = g.getIndex();
    if (idx) {
      for (let i = 0; i < idx.count; i += 3) {
        const tmp = idx.getX(i + 1);
        idx.setX(i + 1, idx.getX(i + 2));
        idx.setX(i + 2, tmp);
      }
    }
    g.computeVertexNormals();
  }
  g.computeBoundingSphere();
  return g;
}
