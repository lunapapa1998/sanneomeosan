/**
 * 서울의 해 뜨는 시각과 해 지는 시각(16차, 숲의 침대의 하늘 바라보기).
 *
 * 미국 해양대기청(NOAA)이 공개한 태양 위치 계산식(Jean Meeus, Astronomical Algorithms 바탕)을 이 기기에서 계산한다.
 * 해의 윗가장자리가 지평선에 닿는 때(대기 굴절 34′ + 해의 반지름 16′ = 고도 -0.833°)를 쓰며, 한국천문연구원의
 * 일출몰 시각과 같은 정의다. 바다 높이 0m 기준이고 산의 높이나 지형은 넣지 않는다. 외부 서비스나 유료 API를 쓰지 않는다.
 * 검증: docs/DECISIONS.md B183(한국천문연구원 발표 값과의 비교).
 */

/** 서울특별시청 부근(위도, 경도). 남산과의 차이는 1분 안쪽이다. */
const SEOUL = { lat: 37.5665, lon: 126.978 };
/** 한국 표준시(UTC+9). 서머타임이 없다. */
const KST = 9;

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** 그 날(한국 날짜) 해가 뜨고 지는 때를 하루의 분(0~1440, 한국 시각)으로 돌려준다. */
function sunEvent(year: number, month: number, day: number, rising: boolean): number | null {
  // 그 날 한국 정오의 율리우스일.
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  const jdn = day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
  let minutes = rising ? 6 * 60 : 18 * 60;
  // 해의 위치는 시각에 따라 조금씩 바뀌므로 두 번 고쳐 잰다.
  for (let i = 0; i < 3; i += 1) {
    const jd = jdn - 0.5 + (minutes - KST * 60) / 1440;
    const t = (jd - 2451545) / 36525;
    const l0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360;
    const mAnom = 357.52911 + t * (35999.05029 - 0.0001537 * t);
    const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
    const c =
      Math.sin(rad(mAnom)) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(rad(2 * mAnom)) * (0.019993 - 0.000101 * t) + Math.sin(rad(3 * mAnom)) * 0.000289;
    const trueLong = l0 + c;
    const omega = 125.04 - 1934.136 * t;
    const lambda = trueLong - 0.00569 - 0.00478 * Math.sin(rad(omega));
    const eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
    const eps = eps0 + 0.00256 * Math.cos(rad(omega));
    const decl = deg(Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lambda))));
    const yy = Math.tan(rad(eps / 2)) ** 2;
    const eqTime =
      4 *
      deg(
        yy * Math.sin(2 * rad(l0)) -
          2 * e * Math.sin(rad(mAnom)) +
          4 * e * yy * Math.sin(rad(mAnom)) * Math.cos(2 * rad(l0)) -
          0.5 * yy * yy * Math.sin(4 * rad(l0)) -
          1.25 * e * e * Math.sin(2 * rad(mAnom)),
      );
    const cosH = (Math.cos(rad(90.833)) - Math.sin(rad(SEOUL.lat)) * Math.sin(rad(decl))) / (Math.cos(rad(SEOUL.lat)) * Math.cos(rad(decl)));
    if (cosH > 1 || cosH < -1) return null;
    const hourAngle = deg(Math.acos(cosH));
    const noon = 720 - 4 * SEOUL.lon - eqTime + KST * 60;
    minutes = rising ? noon - 4 * hourAngle : noon + 4 * hourAngle;
  }
  return minutes;
}

export interface SunDay {
  /** 해 뜨는 때와 지는 때(한국 시각, 하루의 분). */
  rise: number;
  set: number;
}

/** 한국 날짜(이 기기의 날짜를 한국 시각으로 본 것)의 해 뜨고 지는 때. */
export function seoulSun(date: Date): SunDay | null {
  const k = new Date(date.getTime() + KST * 3600_000);
  const y = k.getUTCFullYear();
  const mo = k.getUTCMonth() + 1;
  const d = k.getUTCDate();
  const rise = sunEvent(y, mo, d, true);
  const set = sunEvent(y, mo, d, false);
  if (rise === null || set === null) return null;
  return { rise, set };
}

/** 하루의 분을 "07:29" 꼴로(24시간제). 반올림한다. */
export function hhmm(minutes: number): string {
  const total = Math.round(minutes);
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** 지금 한국 시각(하루의 분). */
export function seoulMinutes(date: Date): number {
  const k = new Date(date.getTime() + KST * 3600_000);
  return k.getUTCHours() * 60 + k.getUTCMinutes();
}

/**
 * 하늘 바라보기의 시간대(16차): 아침, 낮, 일몰 무렵, 밤. 실제 서울의 해 뜨고 지는 때로 나눈다.
 * 아침은 해 뜬 뒤 세 시간까지, 일몰 무렵은 노을 추천 시간(해 지기 30분 전 ~ 해 진 뒤 20분), 밤은 그 뒤부터 해 뜰 때까지.
 */
export type SkyTime = "morning" | "day" | "dusk" | "night";
export function skyTime(now: number, sun: SunDay): SkyTime {
  if (now >= sun.set - 30 && now <= sun.set + 20) return "dusk";
  if (now < sun.rise || now > sun.set + 20) return "night";
  if (now < sun.rise + 180) return "morning";
  return "day";
}
