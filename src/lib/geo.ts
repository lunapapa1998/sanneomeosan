import type { RecordLocation } from "./journal";

/**
 * 위치 확인. 모든 계산은 이 기기 안에서 하고, 위치를 어디로도 보내지 않는다.
 *
 * 서울 안인지는 자치구 경계 데이터(src/content/seoul-districts.json)로 판정한다.
 * 이 데이터는 2013년 기준의 단순화된 경계라서 실제 행정구역과 수백 미터까지 다를 수 있다.
 * 그래서 "확실히 안" 또는 "확실히 밖"일 때만 결론을 내고, 경계 근처이거나 기기의 위치 오차가 크면
 * '미확인'으로 처리한다. 이 판정은 프로토타입의 참여 확인 기준이며, 공인된 행정구역 인증이 아니다.
 */

interface District {
  name: string;
  ring: [number, number][];
}

/** 경계 데이터의 최대 오차(약 330m)를 덮는 여유. */
const BOUNDARY_MARGIN_M = 350;
/** 기기가 알려 준 오차가 이보다 크면 판정하지 않는다. */
const MAX_ACCURACY_M = 1500;

let cache: District[] | null = null;
async function loadDistricts(): Promise<District[]> {
  if (!cache) {
    const data = (await import("@/content/seoul-districts.json")).default as unknown as { districts: District[] };
    cache = data.districts;
  }
  return cache;
}

function inRing(lng: number, lat: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function districtAt(districts: District[], lng: number, lat: number): string | null {
  for (const d of districts) if (inRing(lng, lat, d.ring)) return d.name;
  return null;
}

/** 좌표와 오차 반경으로 서울 안/밖/미확인을 가린다. */
export async function classify(lat: number, lng: number, accuracy: number): Promise<RecordLocation> {
  const districts = await loadDistricts();
  const base: RecordLocation = {
    status: "uncertain",
    // 정밀한 좌표는 남기지 않는다(소수 셋째 자리, 약 100m).
    lat: Math.round(lat * 1000) / 1000,
    lng: Math.round(lng * 1000) / 1000,
    accuracy: Math.round(accuracy),
    checkedAt: new Date().toISOString(),
  };
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || accuracy > MAX_ACCURACY_M) return base;

  const center = districtAt(districts, lng, lat);
  // 오차 반경(최소 경계 여유)만큼 떨어진 여덟 방향도 함께 본다.
  const radius = Math.max(accuracy, BOUNDARY_MARGIN_M);
  const dLat = radius / 111320;
  const dLng = radius / (111320 * Math.cos((lat * Math.PI) / 180));
  let insideCount = 0;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    if (districtAt(districts, lng + Math.cos(a) * dLng, lat + Math.sin(a) * dLat)) insideCount++;
  }
  if (center && insideCount === 8) return { ...base, status: "inside", district: center };
  if (!center && insideCount === 0) return { ...base, status: "outside" };
  return base;
}

/** 현재 위치를 한 번 확인한다. 사용자가 버튼을 눌렀을 때만 부른다. */
export function locate(): Promise<RecordLocation> {
  const now = () => new Date().toISOString();
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      resolve({ status: "unsupported", checkedAt: now() });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        classify(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy)
          .then(resolve)
          .catch(() => resolve({ status: "unavailable", checkedAt: now() }));
      },
      (err) => {
        const status = err.code === 1 ? "denied" : err.code === 3 ? "timeout" : "unavailable";
        resolve({ status, checkedAt: now() });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  });
}

/** 위치 확인 결과를 방문자의 말로 풀어 쓴 안내. */
export function describeLocation(location: RecordLocation): { title: string; body: string; ok: boolean } {
  switch (location.status) {
    case "inside":
      return {
        ok: true,
        title: `서울 ${location.district ?? ""} 안으로 확인했습니다.`,
        body: "이 기기 안에서만 확인했고, 위치를 다른 곳으로 보내지 않았습니다.",
      };
    case "outside":
      return {
        ok: false,
        title: "서울 밖으로 확인했습니다.",
        body: "서울路의 초대장은 서울 안에서 남긴 기록으로 받을 수 있습니다. 기록 자체는 그대로 저장할 수 있어요.",
      };
    case "uncertain":
      return {
        ok: false,
        title: "서울 안인지 확인하지 못했습니다.",
        body: "서울 경계와 가깝거나 위치 오차가 큽니다. 하늘이 트인 곳에서 잠시 뒤 다시 확인해 주세요.",
      };
    case "denied":
      return {
        ok: false,
        title: "위치 사용이 허용되지 않았습니다.",
        body: "브라우저 주소창의 자물쇠(또는 사이트 설정)에서 위치를 허용한 뒤 다시 확인할 수 있습니다. 허용하지 않아도 기록은 남길 수 있지만 초대장은 받을 수 없습니다.",
      };
    case "timeout":
      return {
        ok: false,
        title: "위치를 찾는 데 시간이 너무 오래 걸렸습니다.",
        body: "실내이거나 신호가 약할 수 있습니다. 밖에서 다시 확인해 주세요.",
      };
    case "unavailable":
      return {
        ok: false,
        title: "지금은 위치를 알 수 없습니다.",
        body: "기기의 위치 서비스(GPS)가 켜져 있는지 확인하고 다시 시도해 주세요.",
      };
    case "unsupported":
      return {
        ok: false,
        title: "이 브라우저는 위치 확인을 지원하지 않습니다.",
        body: "다른 브라우저나 휴대전화에서 다시 시도해 주세요.",
      };
    default:
      return { ok: false, title: "아직 위치를 확인하지 않았습니다.", body: "버튼을 누르면 그때 한 번만 위치를 확인합니다." };
  }
}
