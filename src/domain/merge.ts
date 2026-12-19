import type { BaseEntity } from './types';

/**
 * Mescla duas listas por id: quando o mesmo id existe nas duas,
 * vence o registro com `updatedAt` mais recente (empate: fica o local).
 * Lápides (`deletedAt`) participam normalmente, então uma exclusão
 * mais recente também vence uma edição mais antiga.
 */
export function mergeById<T extends BaseEntity>(local: T[], incoming: T[]): T[] {
  const byId = new Map<string, T>();
  for (const item of local) byId.set(item.id, item);
  for (const item of incoming) {
    const current = byId.get(item.id);
    if (!current || Date.parse(item.updatedAt) > Date.parse(current.updatedAt)) {
      byId.set(item.id, item);
    }
  }
  return [...byId.values()];
}

export function isActive<T extends BaseEntity>(item: T): boolean {
  return !item.deletedAt;
}
