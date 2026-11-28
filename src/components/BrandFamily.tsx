import { BRAND } from "@/lib/brand";
import { BRAND_ASSETS } from "@/lib/brandAssets";

/**
 * 세 브랜드를 한자리에서 소개하는 유일한 곳(서비스 이야기 안).
 * 산넘어산은 가상 여행과 휴식, 선넘어선은 시민 참여와 변화, 서울路는 지역 문화와 새로운 발견.
 * 다른 화면은 그 화면의 역할에 맞는 브랜드 하나만 보여 준다. 로고는 기획자가 건넨 공식 원본 파일을 그대로 쓴다.
 */
const FAMILY = [
  { name: BRAND.service, logo: BRAND_ASSETS.serviceLogo, message: BRAND.messages.service, role: BRAND.roles.service },
  { name: BRAND.team, logo: BRAND_ASSETS.teamLogo, message: BRAND.messages.team, role: BRAND.roles.team },
  { name: BRAND.seoullo, logo: BRAND_ASSETS.seoulloLogo, message: BRAND.messages.seoullo, role: BRAND.roles.seoullo },
];

export function BrandFamily() {
  return (
    <ul className="brand-family">
      {FAMILY.map((brand) => (
        <li key={brand.name}>
          {brand.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={brand.logo} alt={brand.name} width={190} height={91} loading="lazy" decoding="async" />
          ) : (
            <strong>{brand.name}</strong>
          )}
          <span className="brand-family-text">
            <span className="brand-family-message">{brand.message}</span>
            <span className="brand-family-role">{brand.role}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
