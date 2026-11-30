import { useGame } from "@/game/core/store";
import { useJournal } from "@/lib/journal";

/**
 * 고른 동네의 미션을 연다(18차 지시 4: 튜토리얼을 마친 뒤 지역을 다시 고르지 않게).
 * 쓰던 기록이 있으면 그 기록을 이 동네로 이어 쓴다(journal.beginRecord 의 원래 규칙). 동네가 없으면 서울로의 지역 고르기를 연다.
 * 가상 튜토리얼을 마친 것만으로는 스탬프를 주지 않는다. 스탬프는 미션의 기록을 마쳤을 때만 받는다(policy.ts).
 */
export function openMission(regionId: string | null): void {
  const game = useGame.getState();
  if (!regionId) {
    game.openOverlay("seoullo");
    return;
  }
  const record = useJournal.getState().beginRecord(regionId);
  game.openOverlay("seoullo", `record:${record.id}`);
}
