import { forwardRef, useMemo } from "react";
import * as THREE from "three";
import { avatarMaterial, bake, bakeWith, join, place } from "./build";

/**
 * 18차: 손에 드는 행동 소품(수집품이 아니라 누구나 처음부터 쓰는 것). 모양만 다시 빚었고 쓰이는 때는 그대로다.
 * 소품마다 조각을 한 덩어리로 이어 한 번에 그린다. 무늬(글줄, 그림)도 그림 파일 없이 얇은 조각으로 만든다.
 * 앞쪽은 +z, 여행자의 얼굴 쪽은 -z(소품의 그룹이 몸 앞에서 얼굴 쪽으로 기운다).
 */

let material: THREE.MeshLambertMaterial | null = null;
export function propMaterial(): THREE.MeshLambertMaterial {
  if (!material) material = avatarMaterial();
  return material;
}

/** 얼굴 쪽(-z)을 보는 얇은 판(글줄·그림). 두께 없이 판 하나라 가볍다. */
function decal(width: number, height: number, x: number, y: number, z: number, color: string, glow = 0.1): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(width, height);
  g.rotateY(Math.PI);
  g.translate(x, y, z);
  return bake(g, color, () => 1, glow);
}

/** 펼친 책의 한쪽 면 높이: 가운데(제본) 쪽은 골로 꺼지고, 바깥으로 가며 둥글게 부푼다. t 는 0(제본)~1(바깥). */
function pageLift(t: number): number {
  return 0.026 * Math.sin(Math.min(1, t * 1.7) * Math.PI * 0.5) * (1 - 0.25 * t);
}

/**
 * 펼친 책: 초록 하드커버, 가운데가 골로 꺼지고 바깥으로 부푼 속지, 옅은 글줄, 라벤더 가름끈.
 * 속지가 여행자의 얼굴 쪽을 본다(예전과 같은 자리와 기울기).
 */
function buildBook(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const W = 0.27;
  const H = 0.17;
  for (const side of [-1, 1]) {
    // 표지판: 속지보다 조금 크다. 바깥쪽이 얼굴 쪽으로 조금 접혀 V 꼴로 펼쳐진다.
    const board = place(new THREE.BoxGeometry(W + 0.012, H * 2 + 0.02, 0.012), [side * (W / 2 + 0.006), 0, 0.012], [0, side * 0.12, 0]);
    parts.push(bake(board, "#345443", (_q, n) => 0.92 + n.z * 0.06 + n.y * 0.04, 0.06));
    // 속지 덩어리: 얼굴 쪽 면을 pageLift 만큼 부풀린다.
    const block = new THREE.BoxGeometry(W - 0.01, H * 2 - 0.012, 0.012, 10, 1, 1);
    const pos = block.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const t = (x + (W - 0.01) / 2) / (W - 0.01);
      const tt = side > 0 ? t : 1 - t;
      const z = pos.getZ(i);
      if (z < 0) pos.setZ(i, z - pageLift(tt));
    }
    block.computeVertexNormals();
    place(block, [side * (W / 2), 0, -0.002], [0, side * 0.12, 0]);
    parts.push(
      bakeWith(
        block,
        (_p, n, out) => {
          // 앞면(얼굴 쪽)은 아이보리, 옆으로 보이는 종이 결은 조금 어둡다.
          if (n.z < -0.5) out.set("#F8F3E7");
          else out.set("#E7DDC8");
        },
        0.14,
      ),
    );
    // 글줄: 면의 부푼 높이를 따라 짧은 조각으로 나눠 붙인다(조각마다 그 구간의 가장 높은 곳에 맞춰 묻히지 않게).
    for (let line = 0; line < 9; line++) {
      const y = H - 0.04 - line * 0.03;
      const len = line === 8 ? 0.6 : line % 4 === 3 ? 0.78 : 1;
      const count = 6;
      for (let s = 0; s < count; s++) {
        const t0 = 0.14 + (s / count) * 0.74 * len;
        const t1 = 0.14 + ((s + 1) / count) * 0.74 * len;
        const tm = (t0 + t1) / 2;
        const lift = Math.max(pageLift(t0), pageLift(tm), pageLift(t1));
        const lx = (tm - 0.5) * (W - 0.01);
        const seg = decal((t1 - t0) * (W - 0.01) + 0.001, 0.008, side > 0 ? lx : -lx, y, -0.0072 - lift, "#B8AF9E", 0.06);
        place(seg, [side * (W / 2), 0, -0.002], [0, side * 0.12, 0]);
        parts.push(seg);
      }
    }
  }
  // 등(제본): 뒤쪽의 둥근 등.
  parts.push(bake(place(new THREE.CylinderGeometry(0.02, 0.02, H * 2 + 0.02, 12, 1, false, 0, Math.PI), [0, 0, 0.018], [0, Math.PI / 2, 0]), "#2C4A3A", (_q, n) => 0.9 + n.z * 0.08, 0.06));
  // 가름끈: 제본의 골을 따라 내려와 책 아래로 늘어진다.
  const ribbon = place(new THREE.PlaneGeometry(0.014, 0.36), [-0.012, -0.06, -0.01], [0, Math.PI, 0.06]);
  parts.push(bake(ribbon, "#B7A7D8", () => 1, 0.12));
  return join(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
}

/**
 * 펼친 스프링 공책: 파란 표지 위에 줄 쳐진 두 면, 가운데를 지나는 고리 아홉 개.
 * 17차(지시 10-5)의 "책과 같은 모양을 조금 더 눕힌 공책"의 자리를 그대로 쓴다. 연필은 오른손에 든다(Pencil).
 */
function buildNotebook(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const W = 0.23;
  const H = 0.15;
  parts.push(bake(place(new THREE.BoxGeometry(W * 2 + 0.02, H * 2 + 0.016, 0.012), [0, 0, 0.006]), "#5E7FA0", (_q, n) => 0.9 + n.z * 0.06, 0.06));
  for (const side of [-1, 1]) {
    parts.push(bake(place(new THREE.BoxGeometry(W - 0.012, H * 2 - 0.008, 0.01), [side * (W / 2 + 0.002), 0, -0.005]), "#FBF8F0", (_q, n) => (n.z < -0.5 ? 1 : 0.9), 0.14));
    // 가로줄과 왼쪽 여백의 붉은 줄.
    for (let i = 0; i < 9; i++) {
      parts.push(decal(W - 0.04, 0.003, side * (W / 2 + 0.006), H - 0.04 - i * 0.028, -0.0106, "#A9C3DA", 0.08));
    }
    parts.push(decal(0.003, H * 2 - 0.03, side * 0.045, 0, -0.0108, "#E3A2A0", 0.08));
  }
  // 스프링 고리: 두 면 사이(가운데)를 꿰어 지난다.
  for (let i = 0; i < 9; i++) {
    const y = -H + 0.025 + i * ((H * 2 - 0.05) / 8);
    parts.push(bake(place(new THREE.TorusGeometry(0.014, 0.0028, 4, 12), [0, y, -0.006], [Math.PI / 2, 0, 0]), "#C9CCD1", (_q, n) => 0.85 + n.y * 0.15, 0.1));
  }
  return join(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
}

/** 연필: 노란 육각 몸통, 깎은 나무, 흑연 심, 은색 꼭지쇠, 분홍 지우개. 끝(심)이 -y 쪽. */
function buildPencil(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(bake(place(new THREE.CylinderGeometry(0.011, 0.011, 0.15, 6), [0, 0.03, 0]), "#EDB840", (_q, n) => 0.9 + n.x * 0.1, 0.08));
  parts.push(bake(place(new THREE.ConeGeometry(0.011, 0.03, 6), [0, -0.06, 0], [Math.PI, 0, 0]), "#E8C9A0", () => 0.95, 0.06));
  parts.push(bake(place(new THREE.ConeGeometry(0.0042, 0.011, 6), [0, -0.0715, 0], [Math.PI, 0, 0]), "#3A3330", () => 1, 0));
  parts.push(bake(place(new THREE.CylinderGeometry(0.0118, 0.0118, 0.016, 10), [0, 0.113, 0]), "#C7C3B8", (_q, n) => 0.85 + n.x * 0.15, 0.08));
  parts.push(bake(place(new THREE.CapsuleGeometry(0.0108, 0.012, 3, 10), [0, 0.13, 0]), "#E79AA0", () => 0.95, 0.08));
  return join(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
}

/**
 * 엽서: 아이보리 카드 한 장. 얼굴 쪽 면에는 하늘과 남산과 타워의 작은 그림(흰 테두리 안), 바깥 면에는 우표 자리와 주소 줄.
 * 글자는 적지 않는다(지어낸 문구를 넣지 않는다).
 */
function buildPostcard(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const W = 0.24;
  const H = 0.16;
  parts.push(bake(new THREE.BoxGeometry(W * 2, H * 2, 0.01), "#F4F0E7", (_q, n) => (Math.abs(n.z) > 0.5 ? 1 : 0.88), 0.14));
  // 그림(얼굴 쪽): 하늘, 먼 산, 가까운 산, 타워.
  parts.push(decal(W * 2 - 0.04, H * 2 - 0.04, 0, 0, -0.0055, "#A9D2EE", 0.14));
  const hill = (cx: number, w: number, h: number, color: string, z: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(cx - w, -H + 0.02);
    shape.quadraticCurveTo(cx - w * 0.4, -H + 0.02 + h * 1.1, cx, -H + 0.02 + h);
    shape.quadraticCurveTo(cx + w * 0.4, -H + 0.02 + h * 1.1, cx + w, -H + 0.02);
    shape.lineTo(cx - w, -H + 0.02);
    const g = new THREE.ShapeGeometry(shape, 8);
    g.rotateY(Math.PI);
    g.translate(0, 0, z);
    return bake(g, color, () => 1, 0.12);
  };
  parts.push(hill(0.12, 0.22, 0.11, "#7FA88A", -0.006));
  parts.push(hill(-0.05, 0.2, 0.17, "#4F8060", -0.0065));
  parts.push(decal(0.012, 0.09, 0.05, -0.0, -0.007, "#F7F4EC", 0.16));
  parts.push(decal(0.034, 0.018, 0.05, 0.05, -0.0072, "#F7F4EC", 0.16));
  parts.push(decal(0.004, 0.04, 0.05, 0.078, -0.0072, "#D65A4A", 0.16));
  // 바깥 면: 우표 자리(라벤더)와 주소 줄 세 개.
  const back = (w: number, h: number, x: number, y: number, color: string) => {
    const g = new THREE.PlaneGeometry(w, h);
    g.translate(x, y, 0.0056);
    return bake(g, color, () => 1, 0.1);
  };
  parts.push(back(0.07, 0.085, -0.15, 0.06, "#B7A7D8"));
  for (let i = 0; i < 3; i++) parts.push(back(0.2, 0.004, 0.06, -0.02 - i * 0.04, "#B8AF9E"));
  parts.push(back(0.004, 0.22, -0.02, -0.01, "#D9D2C2"));
  return join(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
}

/**
 * 작은 카메라: 아이보리 몸체의 아랫부분을 초록 가죽으로 감싼 장난감 같은 카메라. 렌즈(겹겹의 경통)가 바깥(풍경 쪽)을 보고,
 * 여행자 쪽 면에는 작은 화면이 있어 뒤에서 보면 사진을 고르는 모습이 보인다. 위에는 셔터(라벤더)와 다이얼.
 */
function buildCamera(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const W = 0.38;
  const H = 0.19;
  const D = 0.11;
  // 몸체(모서리를 둥글게 깎은 상자 대신, 옆이 둥근 알약꼴: 상자 + 양옆 반원기둥).
  parts.push(bake(new THREE.BoxGeometry(W - 0.06, H, D), "#F4F0E7", (_q, n) => 0.92 + n.y * 0.08, 0.12));
  for (const side of [-1, 1]) {
    parts.push(bake(place(new THREE.CylinderGeometry(D / 2, D / 2, H, 14, 1, false, side > 0 ? 0 : Math.PI, Math.PI), [side * ((W - 0.06) / 2), 0, 0]), "#F4F0E7", (_q, n) => 0.92 + n.y * 0.08, 0.12));
  }
  // 가죽 띠: 아래쪽 절반을 감싼다(조금 크게 해서 겉에 보이게).
  parts.push(bake(place(new THREE.BoxGeometry(W - 0.058, H * 0.46, D + 0.004), [0, -H * 0.24, 0]), "#345443", (_q, n) => 0.9 + n.y * 0.08, 0.06));
  for (const side of [-1, 1]) {
    parts.push(bake(place(new THREE.CylinderGeometry(D / 2 + 0.002, D / 2 + 0.002, H * 0.46, 14, 1, false, side > 0 ? 0 : Math.PI, Math.PI), [side * ((W - 0.06) / 2), -H * 0.24, 0]), "#345443", () => 0.92, 0.06));
  }
  // 렌즈: 은색 테, 검은 경통 두 단, 하늘색 유리와 반짝임.
  parts.push(bake(place(new THREE.CylinderGeometry(0.074, 0.074, 0.016, 28), [0.02, -0.005, D / 2 + 0.008], [Math.PI / 2, 0, 0]), "#C9CCD1", (_q, n) => 0.85 + n.y * 0.15, 0.1));
  parts.push(bake(place(new THREE.CylinderGeometry(0.062, 0.066, 0.04, 28), [0.02, -0.005, D / 2 + 0.034], [Math.PI / 2, 0, 0]), "#26332C", (_q, n) => 0.9 + n.y * 0.15, 0.04));
  parts.push(bake(place(new THREE.CylinderGeometry(0.05, 0.054, 0.02, 28), [0.02, -0.005, D / 2 + 0.062], [Math.PI / 2, 0, 0]), "#1E2924", () => 1, 0.04));
  parts.push(bake(place(new THREE.CircleGeometry(0.04, 24), [0.02, -0.005, D / 2 + 0.0725]), "#91C3E7", () => 1, 0.35));
  parts.push(bake(place(new THREE.CircleGeometry(0.011, 10), [0.004, 0.012, D / 2 + 0.0735]), "#FFFFFF", () => 1, 0.6));
  // 뷰파인더 창과 플래시(바깥 면 위쪽).
  parts.push(bake(place(new THREE.PlaneGeometry(0.05, 0.03), [-0.12, 0.05, D / 2 + 0.001]), "#2B3A33", () => 1, 0.04));
  parts.push(bake(place(new THREE.PlaneGeometry(0.05, 0.026), [0.13, 0.055, D / 2 + 0.001]), "#FFFFFF", () => 1, 0.3));
  // 여행자 쪽 면: 작은 화면.
  parts.push(bake(place(new THREE.PlaneGeometry(0.15, 0.1), [0.03, 0.01, -D / 2 - 0.001], [0, Math.PI, 0]), "#3C5566", () => 1, 0.25));
  parts.push(bake(place(new THREE.PlaneGeometry(0.13, 0.04), [0.03, 0.035, -D / 2 - 0.0015], [0, Math.PI, 0]), "#91C3E7", () => 1, 0.3));
  parts.push(bake(place(new THREE.PlaneGeometry(0.13, 0.04), [0.03, -0.01, -D / 2 - 0.0015], [0, Math.PI, 0]), "#5C8A5E", () => 1, 0.25));
  // 위: 셔터 단추(라벤더)와 다이얼, 양옆의 끈 고리.
  parts.push(bake(place(new THREE.CylinderGeometry(0.022, 0.024, 0.02, 14), [0.12, H / 2 + 0.01, 0]), "#B7A7D8", (_q, n) => 0.9 + n.y * 0.1, 0.1));
  parts.push(bake(place(new THREE.CylinderGeometry(0.03, 0.03, 0.018, 16), [-0.08, H / 2 + 0.009, 0]), "#C9CCD1", (_q, n) => 0.85 + n.y * 0.15, 0.08));
  for (const side of [-1, 1]) {
    parts.push(bake(place(new THREE.TorusGeometry(0.014, 0.004, 4, 10), [side * (W / 2 + 0.004), H * 0.32, 0], [0, Math.PI / 2, 0]), "#C9CCD1", () => 0.9, 0.08));
  }
  return join(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
}

const cache = new Map<string, THREE.BufferGeometry>();
function geometryOf(id: "book" | "notebook" | "pencil" | "postcard" | "camera"): THREE.BufferGeometry {
  let g = cache.get(id);
  if (!g) {
    g = id === "book" ? buildBook() : id === "notebook" ? buildNotebook() : id === "pencil" ? buildPencil() : id === "postcard" ? buildPostcard() : buildCamera();
    cache.set(id, g);
  }
  return g;
}

type PropProps = { position: [number, number, number]; rotation?: [number, number, number] };

/** 몸 앞에 드는 소품 하나(바깥 그룹은 Avatar 가 보이고 감추며 크기를 줄였다 편다). */
export const PropItem = forwardRef<THREE.Group, PropProps & { id: "book" | "notebook" | "postcard" | "camera" }>(function PropItem({ id, position, rotation = [0, 0, 0] }, ref) {
  const geometry = useMemo(() => geometryOf(id), [id]);
  const mat = useMemo(() => propMaterial(), []);
  // 크기를 줄였다 펼 때 소품의 가운데를 축으로 하도록, 자리와 기울기를 바깥 그룹(ref)에 둔다.
  return (
    <group ref={ref} position={position} rotation={rotation} visible={false}>
      <mesh geometry={geometry} material={mat} castShadow dispose={null} />
    </group>
  );
});

/** 오른손에 쥐는 연필(필기). 손 그룹 안에 둔다. */
export const Pencil = forwardRef<THREE.Group, PropProps>(function Pencil({ position, rotation = [0, 0, 0] }, ref) {
  const geometry = useMemo(() => geometryOf("pencil"), []);
  const mat = useMemo(() => propMaterial(), []);
  return (
    <group ref={ref} position={position} rotation={rotation} visible={false}>
      <mesh geometry={geometry} material={mat} dispose={null} />
    </group>
  );
});
