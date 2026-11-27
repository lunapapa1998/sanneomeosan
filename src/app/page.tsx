import AppShell from "@/components/AppShell";

export default function Home() {
  return (
    <>
      <AppShell />
      <noscript>
        <main className="page">
          <div className="page-inner">
            <p className="page-brand">산넘어산</p>
            <h1>자바스크립트를 켜야 남산을 걸을 수 있습니다</h1>
            <p className="page-lead">산넘어산은 브라우저 안에서 3D 공간을 그립니다. 브라우저 설정에서 자바스크립트를 허용한 뒤 다시 열어 주세요.</p>
          </div>
        </main>
      </noscript>
    </>
  );
}
