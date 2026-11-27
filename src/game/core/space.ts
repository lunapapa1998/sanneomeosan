import type { SpaceModule, SpaceRuntime } from "./types";

/**
 * 공간마다 world의 모양이 다르므로, 공통 시스템에 넘길 때는 타입을 한 번 지운다.
 * 공간 쪽 코드는 자기 world 타입을 그대로 쓰고, 공통 시스템은 runtime만 본다.
 */
export function defineSpace<W extends { runtime: SpaceRuntime }>(module: SpaceModule<W>): SpaceModule {
  return module as unknown as SpaceModule;
}
