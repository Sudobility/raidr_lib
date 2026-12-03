import { useRaidrManifests } from '@sudobility/raidr_client';
import type { ApiManifestSummary } from '@sudobility/raidr_types';
import type { NetworkClient } from '@sudobility/types';
import {
  CATALOG_PAGE_SIZE,
  type CatalogResult,
  toCatalogResult,
  useCatalogFilter,
} from './catalog';

/** Inputs for `useManifestCatalog`. */
export interface UseManifestCatalogOptions {
  networkClient: NetworkClient;
  baseUrl: string;
}

/** Searchable, paginated list of published API manifests with filter state kept per session. */
export function useManifestCatalog(
  options: UseManifestCatalogOptions
): CatalogResult<ApiManifestSummary> {
  const filter = useCatalogFilter('apiManifests');
  const query = useRaidrManifests(options.networkClient, options.baseUrl, {
    ...(filter.search ? { q: filter.search } : {}),
    limit: CATALOG_PAGE_SIZE,
    offset: filter.page * CATALOG_PAGE_SIZE,
  });
  return toCatalogResult('apiManifests', filter, query);
}
