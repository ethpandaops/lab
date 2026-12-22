import { type JSX, useMemo } from 'react';
import { Dialog } from '@/components/Overlays/Dialog';
import { Disclosure } from '@/components/Layout/Disclosure';
import { ClientLogo } from '@/components/Ethereum/ClientLogo';
import { Slot } from '@/components/Ethereum/Slot';
import { formatSlot } from '@/utils';
import type { BlockDetailsModalProps } from './BlockDetailsModal.types';
import type { ParsedBlock } from '@/pages/ethereum/execution/locally-built-blocks/hooks';

/**
 * Formats a wei value to ETH with proper formatting
 */
function formatEth(wei: string | null | undefined): string {
  if (!wei) return '0 ETH';
  const eth = parseFloat(wei) / 1e18;
  return `${eth.toFixed(6)} ETH`;
}

/**
 * Formats bytes to KB/MB
 */
function formatBytes(bytes: number | null | undefined): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Formats a percentage
 */
function formatPercent(used: number | null | undefined, limit: number | null | undefined): string {
  if (!used || !limit) return '0%';
  return `${((used / limit) * 100).toFixed(2)}%`;
}

/**
 * Modal displaying details of blocks built by a specific client in a specific slot
 */
export function BlockDetailsModal({
  open,
  onClose,
  slot,
  client,
  isExecutionClient,
  blocks,
}: BlockDetailsModalProps): JSX.Element {
  // Filter blocks based on context
  // For pairing context (isExecutionClient === null), blocks are already filtered
  // For slot+client context, filter by the specific client
  // Memoized to avoid re-filtering on every render
  const filteredBlocks = useMemo(
    () =>
      isExecutionClient === null
        ? blocks // Pairing context - already filtered
        : blocks.filter(block => {
            const targetClient = isExecutionClient ? block.parsedExecutionClient : block.parsedConsensusClient;
            return targetClient === client;
          }),
    [blocks, isExecutionClient, client]
  );

  // For pairing context (slot === null), group by slot first, then by node
  // For single slot context (slot !== null), group by node only
  const isPairingContext = slot === null;

  let nodeGroups: NodeGroup[] = [];
  let slotGroups: SlotGroup[] = [];

  if (isPairingContext) {
    // Group by slot, then by node
    const slotMap = new Map<number, ParsedBlock[]>();
    filteredBlocks.forEach(block => {
      if (!block.slot) return;
      if (!slotMap.has(block.slot)) {
        slotMap.set(block.slot, []);
      }
      slotMap.get(block.slot)!.push(block);
    });

    // Convert to array and sort by slot descending
    slotGroups = Array.from(slotMap.entries())
      .map(([slotNumber, blocks]) => {
        // Group blocks within this slot by node
        const nodeMap = new Map<string, ParsedBlock[]>();
        blocks.forEach(block => {
          const nodeName = block.meta_client_name;
          if (!nodeName) return;
          if (!nodeMap.has(nodeName)) {
            nodeMap.set(nodeName, []);
          }
          nodeMap.get(nodeName)!.push(block);
        });

        const nodes = Array.from(nodeMap.entries()).flatMap(([nodeName, nodeBlocks]) => {
          const [representativeBlock] = nodeBlocks;
          return representativeBlock ? [{ nodeName, blocks: nodeBlocks, representativeBlock }] : [];
        });

        return {
          slot: slotNumber,
          slotStartDateTime: blocks[0]?.slot_start_date_time || 0,
          nodes,
          totalBlocks: blocks.length,
        };
      })
      .sort((a, b) => b.slot - a.slot);
  } else {
    // Original logic: group by node for single slot context
    const nodeMap = new Map<string, ParsedBlock[]>();
    filteredBlocks.forEach(block => {
      const nodeName = block.meta_client_name;
      if (!nodeName) return;

      if (!nodeMap.has(nodeName)) {
        nodeMap.set(nodeName, []);
      }
      nodeMap.get(nodeName)!.push(block);
    });

    /**
     * Deduplicate blocks within each node
     *
     * A node may report the same block multiple times (e.g., different beacon block versions
     * or reprocessing). We deduplicate based on execution payload characteristics to show
     * only unique blocks. The composite key uses:
     * - execution_payload_block_number: The execution block number
     * - execution_payload_transactions_count: Number of transactions
     * - execution_payload_gas_used: Gas consumed
     * - execution_payload_value: Block value in wei
     *
     * These fields together uniquely identify a block's execution payload.
     */
    const deduplicatedNodeMap = new Map<string, ParsedBlock[]>();
    nodeMap.forEach((blocks, nodeName) => {
      const seenBlocks = new Set<string>();
      const uniqueBlocks = blocks.filter(block => {
        const compositeKey = [
          block.execution_payload_block_number,
          block.execution_payload_transactions_count,
          block.execution_payload_gas_used,
          block.execution_payload_value,
        ].join('|');

        if (seenBlocks.has(compositeKey)) return false;
        seenBlocks.add(compositeKey);
        return true;
      });
      deduplicatedNodeMap.set(nodeName, uniqueBlocks);
    });

    nodeGroups = Array.from(deduplicatedNodeMap.entries()).flatMap(([nodeName, nodeBlocks]) => {
      const [representativeBlock] = nodeBlocks;
      return representativeBlock ? [{ nodeName, blocks: nodeBlocks, representativeBlock }] : [];
    });
  }

  const nodeCount = isPairingContext ? slotGroups.reduce((sum, s) => sum + s.nodes.length, 0) : nodeGroups.length;

  // Generate title and description based on context
  const title = slot !== null ? `Block Details - Slot ${formatSlot(slot)}` : `Block Details - ${client}`;
  const description =
    isExecutionClient !== null
      ? `${client} (${isExecutionClient ? 'Execution' : 'Consensus'} Client)`
      : 'Client Pairing across all visible slots';

  return (
    <Dialog open={open} onClose={onClose} title={title} description={description} size="full">
      <div>
        {isPairingContext ? (
          // Pairing context: group by slot, then nodes
          <div className="space-y-2">
            <h3 className="mb-3 flex gap-4 text-sm font-semibold text-muted">
              <span>{slotGroups.length} slots</span>
              <span>{nodeCount} Xatu nodes</span>
            </h3>
            <div className="max-h-96 space-y-2 overflow-y-auto">
              {slotGroups.map(slotGroup => (
                <SlotCard key={slotGroup.slot} slotGroup={slotGroup} />
              ))}
            </div>
          </div>
        ) : (
          // Single slot context: group by node only
          <div className="space-y-2">
            <h3 className="mb-3 text-sm font-semibold text-muted">Xatu nodes ({nodeCount})</h3>
            <div className="max-h-96 space-y-2 overflow-y-auto">
              {nodeGroups.map((nodeGroup, index) => (
                <NodeCard key={nodeGroup.nodeName} nodeGroup={nodeGroup} index={index} />
              ))}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}

interface NodeGroup {
  nodeName: string;
  blocks: ParsedBlock[];
  representativeBlock: ParsedBlock;
}

interface SlotGroup {
  slot: number;
  slotStartDateTime: number;
  nodes: NodeGroup[];
  totalBlocks: number;
}

/**
 * Card displaying all nodes that built blocks in a specific slot (for pairing context)
 */
function SlotCard({ slotGroup }: { slotGroup: SlotGroup }): JSX.Element {
  const { slot, nodes } = slotGroup;

  const title = (
    <div className="flex items-center gap-4">
      <span className="text-sm font-medium text-foreground">
        Slot <Slot slot={slot} />
      </span>
      <div className="flex items-center gap-3 text-xs text-muted">
        <span className="rounded-sm bg-primary-20 px-1.5 py-0.5 font-medium text-primary">
          {nodes.length} Xatu node{nodes.length !== 1 ? 's' : ''}
        </span>
      </div>
    </div>
  );

  return (
    <Disclosure title={title}>
      <div className="space-y-3">
        {nodes.map((nodeGroup, index) => (
          <div key={nodeGroup.nodeName} className="rounded-sm border border-border bg-background-30 p-3">
            <div className="mb-2 flex items-center gap-2 text-xs">
              <span className="text-muted">#{index + 1}</span>
              <span className="flex-1 truncate text-sm text-foreground">{nodeGroup.nodeName}</span>
            </div>
            <BlockDetails
              block={nodeGroup.representativeBlock}
              executionClient={nodeGroup.representativeBlock.parsedExecutionClient}
              consensusClient={nodeGroup.representativeBlock.parsedConsensusClient}
            />
          </div>
        ))}
      </div>
    </Disclosure>
  );
}

/**
 * Card displaying details for a single node (for single-slot context)
 */
function NodeCard({ nodeGroup, index }: { nodeGroup: NodeGroup; index: number }): JSX.Element {
  const { nodeName, blocks, representativeBlock } = nodeGroup;
  const executionClient = representativeBlock.parsedExecutionClient;
  const consensusClient = representativeBlock.parsedConsensusClient;

  // Calculate total transactions across all blocks from this node
  const txCounts = blocks.flatMap(b => b.execution_payload_transactions_count ?? []);
  const totalTxs = txCounts.reduce((sum, count) => sum + count, 0);

  const title = (
    <div className="flex items-center gap-4">
      <span className="text-xs text-muted">#{index + 1}</span>
      <span className="flex-1 truncate text-sm">{nodeName}</span>
      <div className="flex items-center gap-3 text-xs text-muted">
        {blocks.length > 1 && (
          <span className="rounded-sm bg-primary-20 px-1.5 py-0.5 font-medium text-primary">
            {blocks.length} blocks
          </span>
        )}
        {executionClient && (
          <div className="flex items-center gap-1.5">
            <ClientLogo client={executionClient} size={16} />
            <span>{executionClient}</span>
          </div>
        )}
        {consensusClient && (
          <div className="flex items-center gap-1.5">
            <ClientLogo client={consensusClient} size={16} />
            <span>{consensusClient}</span>
          </div>
        )}
        {txCounts.length > 0 && (
          <span>
            {totalTxs} tx{totalTxs !== 1 ? 's' : ''}
          </span>
        )}
      </div>
    </div>
  );

  return (
    <Disclosure title={title}>
      <BlockDetails block={representativeBlock} executionClient={executionClient} consensusClient={consensusClient} />
    </Disclosure>
  );
}

/**
 * Displays detailed information for a single block
 */
function BlockDetails({
  block,
  executionClient,
  consensusClient,
}: {
  block: ParsedBlock;
  executionClient: string | null;
  consensusClient: string | null;
}): JSX.Element {
  return (
    <div className="grid grid-cols-3 gap-4 pb-2">
      {/* Block Information */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-foreground">Block Information</h3>

        <div>
          <div className="text-xs text-muted">Block Number</div>
          <div className="text-sm text-foreground">
            {/* 0 when the payload was not collected */}
            {block.execution_payload_block_number ? block.execution_payload_block_number.toLocaleString() : 'N/A'}
          </div>
        </div>

        <div>
          <div className="text-xs text-muted">Block Version</div>
          <div className="text-sm text-foreground">{block.block_version || 'N/A'}</div>
        </div>

        <div>
          <div className="text-xs text-muted">Block Size</div>
          <div className="text-sm text-foreground">{formatBytes(block.block_total_bytes)}</div>
          <div className="text-xs text-muted">{formatBytes(block.block_total_bytes_compressed)} compressed</div>
        </div>

        <div>
          <div className="text-xs text-muted">Transactions</div>
          <div className="text-sm text-foreground">{block.execution_payload_transactions_count ?? 'N/A'}</div>
          {block.execution_payload_transactions_total_bytes != null && (
            <div className="text-xs text-muted">{formatBytes(block.execution_payload_transactions_total_bytes)}</div>
          )}
        </div>

        <div>
          <div className="text-xs text-muted">Gas Used / Limit</div>
          {block.execution_payload_gas_used == null || block.execution_payload_gas_limit == null ? (
            <div className="text-sm text-foreground">N/A</div>
          ) : (
            <>
              <div className="text-sm text-foreground">
                {block.execution_payload_gas_used.toLocaleString()} /{' '}
                {block.execution_payload_gas_limit.toLocaleString()}
              </div>
              <div className="text-xs text-muted">
                {formatPercent(block.execution_payload_gas_used, block.execution_payload_gas_limit)} used
              </div>
            </>
          )}
        </div>
      </div>

      {/* Client Information */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-foreground">Client Information</h3>

        <div>
          <div className="text-xs text-muted">Xatu node</div>
          <div className="text-sm text-foreground">{block.meta_client_name || 'Unknown'}</div>
          <div className="text-xs text-muted">{block.meta_client_version || 'N/A'}</div>
        </div>

        <div>
          <div className="text-xs text-muted">Implementation</div>
          <div className="text-sm text-foreground">{block.meta_client_implementation || 'N/A'}</div>
        </div>

        <div>
          <div className="text-xs text-muted">Consensus</div>
          <div className="flex items-center gap-2">
            {consensusClient && <ClientLogo client={consensusClient} size={20} />}
            <div>
              <div className="text-sm text-foreground">{consensusClient || 'Unknown'}</div>
              <div className="text-xs text-muted">{block.meta_consensus_version || 'N/A'}</div>
            </div>
          </div>
        </div>

        <div>
          <div className="text-xs text-muted">Execution</div>
          <div className="flex items-center gap-2">
            {executionClient && <ClientLogo client={executionClient} size={20} />}
            <div className="text-sm text-foreground">{executionClient || 'Unknown'}</div>
          </div>
        </div>

        <div>
          <div className="text-xs text-muted">Location</div>
          <div className="text-sm text-foreground">
            {block.meta_client_geo_city || 'Unknown'}, {block.meta_client_geo_country_code || 'N/A'}
          </div>
        </div>
      </div>

      {/* Payload Values */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-foreground">Payload Values</h3>

        <div>
          <div className="text-xs text-muted">Execution Value</div>
          <div className="text-sm text-foreground">{formatEth(block.execution_payload_value)}</div>
        </div>

        <div>
          <div className="text-xs text-muted">Consensus Value</div>
          <div className="text-sm text-foreground">{formatEth(block.consensus_payload_value)}</div>
        </div>
      </div>
    </div>
  );
}
