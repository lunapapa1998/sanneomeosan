import type { SpaceId, SpaceModule } from "@/game/core/types";
import { beyond } from "./beyond";
import { cablecar } from "./cablecar";
import { dullegil } from "./dullegil";
import { library } from "./library";
import { summit } from "./summit";

/**
 * 공간 이름과 3D 모듈을 잇는 곳.
 * 새 공간은 src/game/spaces/<이름>/ 에 만들고, info.ts 에 소개를 적고, 여기에 등록한다.
 */
export { getSpaceInfo, PUBLIC_SPACES, SPACES } from "./info";

const MODULES: Record<SpaceId, SpaceModule> = { dullegil, library, cablecar, summit, beyond };

export function isSpaceId(value: string | null | undefined): value is SpaceId {
  return !!value && value in MODULES;
}

export function getSpaceModule(id: SpaceId): SpaceModule {
  return MODULES[id];
}
