import type { StakingProtocol } from './constants';

export interface ProtocolViewProps {
  protocol: StakingProtocol;
}

export interface UnknownProtocolProps {
  /** The route's protocol param, which names no protocol */
  id: string;
}
