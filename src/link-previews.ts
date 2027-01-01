/** What a link to a page shows where it is shared, such as in Discord or on X */
interface LinkPreview {
  title: string;
  /** One line that stays true: sites keep a preview for a long time, so no shares, projections or countdowns */
  description: string;
  /** Under `public`, 1200 by 630 pixels. `scripts/link-preview-image.ts` draws one */
  image: string;
  imageAlt: string;
}

/**
 * Previews of single pages under a dynamic route, by path. Sites that show previews don't run the app, so the build
 * writes these into `head.json` for the server. Routes with a fixed path set theirs in `head`.
 */
const LINK_PREVIEWS: Readonly<Record<string, LinkPreview>> = {
  '/ethereum/forks/eip-8560': {
    title: 'Attester slashing pause (EIP-8560)',
    description:
      'Mainnet nodes must update before 7 January 2027. See how much stake has updated, and the version each client needs.',
    image: '/images/ethereum/forks/eip-8560.png',
    imageAlt: 'Attester slashing pause, 7 January 2027. Over half of stake must update.',
  },
  '/ethereum/forks/eip-8365': {
    title: 'No new 0x00 validators (EIP-8365)',
    description:
      'From the Heze upgrade, a deposit that would create a 0x00 validator loses its ETH. See who is still on 0x00, and how fast they convert.',
    image: '/images/ethereum/forks/eip-8365.png',
    imageAlt: 'No new 0x00 validators, from Heze. A deposit that would create one loses its ETH.',
  },
};

type Meta = { title: string } | { name: string; content: string } | { property: string; content: string };

/** The head tags of the preview at a path, when it has one of its own */
export function linkPreviewMeta(path: string, baseUrl: string, baseTitle: string): Meta[] | undefined {
  const preview = LINK_PREVIEWS[path];
  if (!preview) return undefined;
  const url = `${baseUrl}${path}`;
  const image = `${baseUrl}${preview.image}`;
  return [
    { title: `${preview.title} | ${baseTitle}` },
    { name: 'description', content: preview.description },
    { property: 'og:url', content: url },
    { property: 'og:type', content: 'website' },
    { property: 'og:title', content: preview.title },
    { property: 'og:description', content: preview.description },
    { property: 'og:image', content: image },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { property: 'og:image:alt', content: preview.imageAlt },
    { name: 'twitter:url', content: url },
    { name: 'twitter:title', content: preview.title },
    { name: 'twitter:description', content: preview.description },
    { name: 'twitter:image', content: image },
    { name: 'twitter:image:alt', content: preview.imageAlt },
  ];
}

/** Every preview's head tags by path, for the build */
export function linkPreviewHeads(baseUrl: string, baseTitle: string): Record<string, Meta[]> {
  return Object.fromEntries(
    Object.keys(LINK_PREVIEWS).map(path => [path, linkPreviewMeta(path, baseUrl, baseTitle) ?? []])
  );
}
