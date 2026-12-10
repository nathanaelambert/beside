import type { PoolClient } from "pg";
import { rewardItems } from "@beside/domain/catalog";
import type { RewardItem } from "@beside/domain/types";

/**
 * Bring `reward_item` in line with the built-in catalog, idempotently.
 *
 * New items are appended in catalog order (after every existing row, so `row_order`
 * of existing items never changes); built-in items whose name, category or art
 * changed are refreshed in place. Rows that are already current are not touched,
 * and items that are not in the catalog (custom or retired) are left alone.
 * Replaces hand-written SQL sprite migrations.
 */
export async function syncRewardCatalog(
  client: Pick<PoolClient, "query">,
  items: readonly RewardItem[] = rewardItems,
) {
  const result = await client.query(
    `INSERT INTO reward_item (id, name, category, artifact)
     SELECT item.value->>'id', item.value->>'name', item.value->>'category', item.value->'artifact'
     FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY AS item(value, position)
     ORDER BY item.position
     ON CONFLICT (id) DO UPDATE
     SET name = EXCLUDED.name, category = EXCLUDED.category, artifact = EXCLUDED.artifact
     WHERE (reward_item.name, reward_item.category, reward_item.artifact)
       IS DISTINCT FROM (EXCLUDED.name, EXCLUDED.category, EXCLUDED.artifact)`,
    [JSON.stringify(items)],
  );
  return { changed: result.rowCount ?? 0 };
}
