// Asset IDs carry the namespace of the provider they come from, as in
// "coingecko:bitcoin" (ADR 0007). The data itself says whose ID it is, so a
// future change of provider can find and rewrite every old ID.

export const ASSET_ID_NAMESPACES = ["coingecko"] as const;

export type AssetIdNamespace = (typeof ASSET_ID_NAMESPACES)[number];

export type AssetId = `${AssetIdNamespace}:${string}`;

const SEPARATOR = ":";

// Provider IDs are opaque: we only require that they are not empty and
// contain no whitespace and no separator.
const PROVIDER_ID_PATTERN = /^[^\s:]+$/;

type ParsedAssetId = {
  readonly namespace: AssetIdNamespace;
  readonly providerId: string;
};

function isNamespace(value: string): value is AssetIdNamespace {
  return ASSET_ID_NAMESPACES.some((namespace) => namespace === value);
}

export function parseAssetId(value: string): ParsedAssetId | null {
  const separatorIndex = value.indexOf(SEPARATOR);
  if (separatorIndex === -1) {
    return null;
  }

  const namespace = value.slice(0, separatorIndex);
  const providerId = value.slice(separatorIndex + SEPARATOR.length);

  if (!isNamespace(namespace) || !PROVIDER_ID_PATTERN.test(providerId)) {
    return null;
  }

  return { namespace, providerId };
}

export function isAssetId(value: string): value is AssetId {
  return parseAssetId(value) !== null;
}

export function toAssetId(
  namespace: AssetIdNamespace,
  providerId: string,
): AssetId {
  const assetId: AssetId = `${namespace}${SEPARATOR}${providerId}`;

  if (!isAssetId(assetId)) {
    throw new Error(`Invalid provider ID for ${namespace}: "${providerId}"`);
  }

  return assetId;
}
