/**
 * 内置 ROM 与卡带架副本的存档身份。
 *
 * 精选入口（不写 IndexedDB）和「加入我的卡带架」副本必须使用同一个令牌，
 * 否则同一款游戏会分裂成两套 SRAM / .state 命名空间。
 */
export function builtinSaveToken(builtinId: string): string {
  return `builtin-${builtinId}`;
}

/** 普通卡带用 ROM id；内置来源的副本沿用 manifest id 的稳定令牌。 */
export function saveTokenForRom(rom: { id: string; builtinId?: string }): string {
  return rom.builtinId ? builtinSaveToken(rom.builtinId) : rom.id;
}
