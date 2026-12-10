import {
  type OptionsStateData,
} from '@global-torque/invest-data/repository';

// Feature stores share the runtime helpers, so they get the same latest-request rule.
export {
  applyOfflineHydrationMeta,
  createActionState,
  createRepositoryStates,
  invalidateActionState,
  withActionState,
} from '@global-torque/invest-runtime/repository/action-state';

export type { OptionsStateData };

type ListFormatterCache<TInput, TOutput> = {
  format: (item: TInput) => TOutput;
  prune: (items: TInput[]) => void;
};

export function formatValidCachedItems<TInput, TOutput>(
  items: readonly TInput[],
  cache: ListFormatterCache<TInput, TOutput>,
  describeItem: (item: TInput, index: number) => string,
): { validItems: TInput[]; formattedItems: TOutput[] } {
  const validItems: TInput[] = [];
  const formattedItems: TOutput[] = [];
  items.forEach((item, index) => {
    try {
      formattedItems.push(cache.format(item));
      validItems.push(item);
    }
    catch (error) {
      console.error(`Skipping invalid ${describeItem(item, index)}`, error);
    }
  });
  cache.prune(validItems);
  return { validItems, formattedItems };
}
