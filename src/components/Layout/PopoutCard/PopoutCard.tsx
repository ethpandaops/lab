import { type JSX, useState, useRef } from 'react';
import {
  ArrowsPointingOutIcon,
  ArrowDownTrayIcon,
  ClipboardDocumentIcon,
  EllipsisVerticalIcon,
} from '@heroicons/react/24/outline';
import { clsx } from 'clsx';
import { Card } from '@/components/Layout/Card';
import { Dialog } from '@/components/Overlays/Dialog';
import { ScrollAnchor } from '@/components/Navigation/ScrollAnchor';
import { Dropdown, DropdownSection, DropdownItem } from '@/components/Elements/Dropdown';
import { CopyToClipboard } from '@/components/Elements/CopyToClipboard';
import { NetworkIcon } from '@/components/Ethereum/NetworkIcon';
import { useChartDownload } from '@/hooks/useChartDownload';
import { useNetwork } from '@/hooks/useNetwork';
import { getNetworkFullLabel } from '@/utils/networks';
import type { PopoutCardProps } from './PopoutCard.types';

/**
 * PopoutCard - A card component with expand and download icons
 *
 * Displays content in a compact card view with the ability to "pop out" into a full-size modal
 * for better viewing, and download the entire card as an image with ethpandaops branding.
 *
 * Features:
 * - Expand icon button (opens content in modal)
 * - Download icon button (captures card as image with logo)
 * - Title with optional subtitle
 * - Hover effects on icons
 * - Content renders in both card and modal
 * - Configurable modal size
 * - Dark mode support
 * - Smart icon hiding during screenshot (replaces buttons with logo)
 *
 * @example
 * ```tsx
 * // Simple chart with title only
 * <PopoutCard title="Monthly Revenue">
 *   <BarChart data={monthlyData} labels={months} />
 * </PopoutCard>
 *
 * // Chart with subtitle and custom download filename
 * <PopoutCard
 *   title="Network Activity"
 *   subtitle="Last 24 hours"
 *   downloadFilename="network-activity-24h"
 * >
 *   <LineChart data={activityData} />
 * </PopoutCard>
 *
 * // Disable download if not needed
 * <PopoutCard
 *   title="Interactive Dashboard"
 *   enableDownload={false}
 * >
 *   <ComplexDashboard />
 * </PopoutCard>
 * ```
 */
export function PopoutCard({
  title,
  headline = false,
  subtitle,
  modalSubtitle,
  modalDescription,
  modalDescriptionPosition = 'below',
  children,
  modalSize = 'xl',
  className,
  anchorId,
  allowContentOverflow = false,
  noPadding = false,
  enableDownload = true,
  downloadFilename,
  appendMetadataToDownload = true,
  downloadMetadataTitle,
  downloadMetadataSubtitle,
  downloadMetadataNetwork,
  headerActions,
}: PopoutCardProps): JSX.Element {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [showLogo, setShowLogo] = useState(false);
  const [showModalLogo, setShowModalLogo] = useState(false);
  const [showMetadata, setShowMetadata] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const modalContentRef = useRef<HTMLDivElement>(null);
  const { downloadElement, getElementImageDataUrl } = useChartDownload();

  // useNetwork is optional - it may not be available in test environments or outside NetworkProvider
  let currentNetwork;
  try {
    const network = useNetwork();
    currentNetwork = network.currentNetwork;
  } catch {
    // NetworkProvider not available
    currentNetwork = undefined;
  }

  // Determine if children is a render function or static content
  const isRenderFunction = typeof children === 'function';

  // Render content based on whether it's in modal or card
  // Don't memoize - React's reconciliation handles this efficiently
  // Memoizing on children function reference causes issues when parent re-renders
  const cardContent = isRenderFunction ? children({ inModal: false }) : children;
  const modalContent = isRenderFunction ? children({ inModal: true }) : children;

  const iconButtonClassName =
    'group rounded-sm p-1.5 text-muted transition-colors hover:bg-muted-20 hover:text-foreground focus:outline-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50';
  const iconClassName = 'size-4';

  // Combine subtitle and modalSubtitle for modal description
  const modalDescriptionText = [subtitle, modalSubtitle].filter(Boolean).join(' • ');

  // Render modal description box
  const descriptionBox = modalDescription ? (
    <div className="rounded-sm bg-muted-10 px-4 py-3">
      <p className="text-sm text-foreground">{modalDescription}</p>
    </div>
  ) : null;

  // Metadata footer for downloads (only shown during screenshot capture)
  const metadataTitle = downloadMetadataTitle || document.title;
  const metadataSubtitle = downloadMetadataSubtitle || window.location.href;
  const metadataNetwork = downloadMetadataNetwork || (currentNetwork ? getNetworkFullLabel(currentNetwork) : '');
  const metadataFooter =
    appendMetadataToDownload && showMetadata ? (
      <div
        className={clsx(
          'grid grid-cols-12 gap-4 border-t border-border bg-muted-5 px-6 py-3',
          noPadding ? 'mb-0' : '-mx-4 -mb-4 sm:-mx-5 sm:-mb-5'
        )}
      >
        <div className="col-span-9 space-y-1">
          <p className="text-xs font-medium text-foreground">{metadataTitle}</p>
          <p className="text-xs text-muted">{metadataSubtitle}</p>
        </div>
        {metadataNetwork && (
          <div className="col-span-3 flex items-center justify-end">
            <div className="inline-flex items-center gap-2 rounded-sm bg-muted-10 px-3 py-1.5">
              <NetworkIcon networkName={currentNetwork?.name || 'mainnet'} className="size-3.5" />
              <p className="text-xs/none font-medium text-foreground">{metadataNetwork}</p>
            </div>
          </div>
        )}
      </div>
    ) : null;

  /**
   * Handle download with smart icon hiding and logo injection
   */
  const handleDownload = async (): Promise<void> => {
    // Use modal content if modal is open, otherwise use card
    const element = isModalOpen ? modalContentRef.current : cardRef.current;
    if (!element || isDownloading) {
      return;
    }

    setIsDownloading(true);

    try {
      // Step 1: Hide icons, show logo, and show metadata footer
      if (isModalOpen) {
        setShowModalLogo(true);
      } else {
        setShowLogo(true);
      }
      if (appendMetadataToDownload) {
        setShowMetadata(true);
      }

      // Wait for DOM to update
      await new Promise(resolve => setTimeout(resolve, 100));

      // Step 2: Capture the content with logo and metadata visible
      const filename = downloadFilename || title.toLowerCase().replace(/\s+/g, '-');

      await downloadElement(element, {
        filename,
        includeHeader: false,
        watermark: true,
        pixelRatio: 2,
      });
    } catch (error) {
      console.error('Failed to download chart:', error);
    } finally {
      // Step 3: Restore icons and hide metadata
      setShowModalLogo(false);
      setShowLogo(false);
      setShowMetadata(false);
      setIsDownloading(false);
    }
  };

  /**
   * Handle copy to clipboard - returns a Blob for CopyToClipboard component
   */
  const handleCopyToClipboard = async (): Promise<Blob> => {
    // Use modal content if modal is open, otherwise use card
    const element = isModalOpen ? modalContentRef.current : cardRef.current;
    if (!element) {
      throw new Error('Element not found');
    }

    if (isDownloading) {
      throw new Error('Download already in progress');
    }

    setIsDownloading(true);

    try {
      // Step 1: Hide icons, show logo, and show metadata footer
      if (isModalOpen) {
        setShowModalLogo(true);
      } else {
        setShowLogo(true);
      }
      if (appendMetadataToDownload) {
        setShowMetadata(true);
      }

      // Wait for DOM to update
      await new Promise(resolve => setTimeout(resolve, 100));

      // Step 2: Get image data URL
      const dataUrl = await getElementImageDataUrl(element, {
        includeHeader: false,
        watermark: true,
        pixelRatio: 2,
      });

      // Step 3: Convert data URL to blob
      const response = await fetch(dataUrl);
      const blob = await response.blob();

      return blob;
    } finally {
      // Step 4: Restore icons and hide metadata
      setShowModalLogo(false);
      setShowLogo(false);
      setShowMetadata(false);
      setIsDownloading(false);
    }
  };

  return (
    <>
      <div ref={cardRef} className="h-full">
        <Card
          className={clsx(
            'flex h-full flex-col',
            noPadding && '[&>div:last-child]:p-0 [&>div:last-child]:card-inset-none',
            className
          )}
          header={
            // Header actions sit beside the title when there is room and wrap below it when there
            // isn't, so they never squeeze the title; export and expand stay top right
            <div className="flex items-start gap-x-2">
              <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-4 gap-y-3">
                <div className="min-w-0 shrink grow basis-64">
                  <h3
                    className={clsx(
                      'font-semibold wrap-break-word text-foreground',
                      headline ? 'text-lg/7 tracking-tight' : 'text-sm/6'
                    )}
                  >
                    {anchorId ? (
                      <ScrollAnchor id={anchorId} showLinkIcon={false} className="max-w-full">
                        {title}
                      </ScrollAnchor>
                    ) : (
                      title
                    )}
                  </h3>
                  {subtitle && <p className="text-xs/5 text-muted">{subtitle}</p>}
                </div>
                {headerActions && !showLogo && (
                  <div className="-my-1 flex max-w-full items-center gap-0.5">{headerActions}</div>
                )}
              </div>
              <div className="-my-1 -mr-1.5 flex shrink-0 items-center gap-0.5">
                {showLogo ? (
                  <img src="/images/ethpandaops.png" alt="ethPandaOps" className="h-8 w-auto" />
                ) : (
                  <>
                    {enableDownload && (
                      <Dropdown
                        trigger={
                          <button
                            type="button"
                            disabled={isDownloading}
                            className={iconButtonClassName}
                            aria-label="Export options"
                          >
                            <EllipsisVerticalIcon className={iconClassName} />
                          </button>
                        }
                        align="right"
                      >
                        <DropdownSection>
                          <DropdownItem icon={<ArrowDownTrayIcon className="size-5" />} onClick={handleDownload}>
                            Download
                          </DropdownItem>
                          <CopyToClipboard
                            content={handleCopyToClipboard}
                            successMessage="Copied to clipboard!"
                            errorMessage="Failed to copy image"
                          >
                            {({ onClick }) => (
                              <DropdownItem icon={<ClipboardDocumentIcon className="size-5" />} onClick={onClick}>
                                Copy to clipboard
                              </DropdownItem>
                            )}
                          </CopyToClipboard>
                        </DropdownSection>
                      </Dropdown>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(true)}
                      className={iconButtonClassName}
                      aria-label={`Open ${title} in modal`}
                    >
                      <ArrowsPointingOutIcon className={iconClassName} />
                    </button>
                  </>
                )}
              </div>
            </div>
          }
          rounded
          allowContentOverflow={allowContentOverflow}
        >
          {cardContent}
          {metadataFooter}
        </Card>
      </div>

      <Dialog
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        allowContentOverflow={true}
        panelRef={modalContentRef}
        hideCloseButton={showModalLogo}
        noPadding={noPadding}
        title={
          <div className="flex w-full items-start justify-between gap-x-2">
            {/* Header actions wrap below the title when there is no room beside it */}
            <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <span className={clsx('min-w-0 shrink grow basis-48', headline ? 'wrap-break-word' : 'truncate')}>
                {title}
              </span>
              {headerActions && !showModalLogo && (
                <div className="flex max-w-full items-center font-normal">{headerActions}</div>
              )}
            </div>
            {/* Show logo or dropdown in modal title */}
            {showModalLogo ? (
              <div className="shrink-0">
                <img src="/images/ethpandaops.png" alt="ethPandaOps" className="h-10 w-auto" />
              </div>
            ) : (
              enableDownload && (
                <Dropdown
                  trigger={
                    <button
                      type="button"
                      disabled={isDownloading}
                      className="group shrink-0 rounded-sm p-1 transition-colors hover:bg-muted-20 focus:outline-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
                      aria-label="Export options"
                    >
                      <EllipsisVerticalIcon className="size-5 text-muted transition-colors group-hover:text-foreground" />
                    </button>
                  }
                  align="right"
                >
                  <DropdownSection>
                    <DropdownItem icon={<ArrowDownTrayIcon className="size-5" />} onClick={handleDownload}>
                      Download
                    </DropdownItem>
                    <CopyToClipboard
                      content={handleCopyToClipboard}
                      successMessage="Copied to clipboard!"
                      errorMessage="Failed to copy image"
                    >
                      {({ onClick }) => (
                        <DropdownItem icon={<ClipboardDocumentIcon className="size-5" />} onClick={onClick}>
                          Copy to clipboard
                        </DropdownItem>
                      )}
                    </CopyToClipboard>
                  </DropdownSection>
                </Dropdown>
              )
            )}
          </div>
        }
        description={modalDescriptionText}
        size={modalSize}
        // Fit the viewport whatever the header height (it grows when header actions wrap): the
        // body takes the remaining height and scrolls
        className="flex max-h-dvh-less-8 flex-col [&>div:last-child]:max-h-none [&>div:last-child]:min-h-0 [&>div:last-child]:flex-1"
      >
        {modalDescriptionPosition === 'above' && descriptionBox && <div className="mb-4">{descriptionBox}</div>}
        {modalContent}
        {modalDescriptionPosition === 'below' && descriptionBox && (
          <div className={clsx(!noPadding && 'mt-4')}>{descriptionBox}</div>
        )}
        {metadataFooter}
      </Dialog>
    </>
  );
}
