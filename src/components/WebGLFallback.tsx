"use client";

/** 3D 공간을 그릴 수 없을 때 보이는 안내. 무엇이 문제이고 무엇을 할 수 있는지 알려 준다. */
export function WebGLFallback({ reason, onTextTour }: { reason: "unsupported" | "lost" | "error"; onTextTour: () => void }) {
  const title =
    reason === "lost"
      ? "3D 화면이 멈췄습니다"
      : reason === "error"
        ? "남산을 불러오지 못했습니다"
        : "이 브라우저에서는 3D 남산을 그릴 수 없습니다";
  const body =
    reason === "lost"
      ? "기기의 그래픽 자원이 부족해 화면 연결이 끊겼습니다. 다른 탭이나 앱을 닫고 다시 불러오면 대부분 해결됩니다."
      : reason === "error"
        ? "3D 화면을 준비하는 중에 오류가 났습니다. 다시 불러와도 같다면 글로 둘러볼 수 있습니다."
        : "산넘어산의 3D 공간은 WebGL이라는 브라우저 기능을 씁니다. 지금 환경에서는 이 기능이 꺼져 있거나 지원되지 않습니다.";

  return (
    <main className="page">
      <div className="page-inner">
        <svg className="page-art" viewBox="0 0 340 130" role="img" aria-label="안개 낀 남산과 타워">
          <circle cx="250" cy="36" r="20" fill="#F4D58D" />
          <path d="M0 108 L77 43 L130 85 L188 30 L294 114 L340 80 L340 130 L0 130Z" fill="#3F6B4F" />
          <path d="M0 118 L52 88 L111 119 L178 69 L246 118 L310 90 L340 107 L340 130 L0 130Z" fill="#6C9665" />
          {/* 타워: 가는 안테나, 전망대, 아래로 넓어지는 기둥. 가로 막대 두 줄은 십자가처럼 보여서 쓰지 않는다. */}
          <path d="M188 17 V5" stroke="#24382E" strokeWidth="1.6" fill="none" />
          <rect x="183" y="15" width="10" height="5" rx="2" fill="#24382E" />
          <path d="M186.6 20 H189.4 L191 31 H185Z" fill="#24382E" />
        </svg>
        <p className="page-brand">산넘어산</p>
        <h1>{title}</h1>
        <p className="page-lead">{body}</p>

        {reason === "unsupported" && (
          <ul className="page-steps">
            <li>Chrome, Safari, Edge 최신 버전으로 열어 보세요.</li>
            <li>브라우저 설정에서 하드웨어 가속이 꺼져 있다면 켜 주세요.</li>
            <li>절전 모드나 저전력 모드를 잠시 꺼 보세요.</li>
          </ul>
        )}

        <p className="page-actions">
          <button type="button" className="button-primary" onClick={onTextTour}>
            글로 둘러보기
          </button>
          <button type="button" className="button-quiet" onClick={() => window.location.reload()}>
            다시 불러오기
          </button>
        </p>
      </div>
    </main>
  );
}
