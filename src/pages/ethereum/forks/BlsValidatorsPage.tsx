import type { JSX } from 'react';
import { Alert } from '@/components/Feedback/Alert';
import { Container } from '@/components/Layout/Container';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { useNetwork } from '@/hooks/useNetwork';
import { BlsValidators } from './components/BlsValidators';
import { tracksBlsValidators } from './utils/bls-validators';

/** EIP-8365, which stops new validators with 0x00 (BLS) withdrawal credentials, and the validators that still have them */
export function BlsValidatorsPage(): JSX.Element {
  const { currentNetwork } = useNetwork();
  return (
    <Container>
      {!currentNetwork ? (
        <div className="flex flex-col gap-4">
          <LoadingContainer className="h-44 rounded-sm" />
          <LoadingContainer className="h-96 rounded-sm" />
        </div>
      ) : tracksBlsValidators(currentNetwork) ? (
        <BlsValidators network={currentNetwork} />
      ) : (
        <Alert
          variant="info"
          title={`0x00 validators aren't tracked on ${currentNetwork.display_name}`}
          description="Switch to Mainnet to see them."
        />
      )}
    </Container>
  );
}
