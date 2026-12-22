import { describe, expect, it } from 'vitest';
import type { IntTransactionCallFrame, IntTransactionCallFrameOpcodeResourceGas } from '@/api/types.gen';
import { aggregateOpcodeResourceGas } from './resourceGas';

type Opcode = IntTransactionCallFrameOpcodeResourceGas;

const split = (opcodes: Opcode[], frames: IntTransactionCallFrame[]): Record<string, number> =>
  Object.fromEntries(aggregateOpcodeResourceGas(opcodes, frames).map(({ category, gas }) => [category, gas]));

describe('aggregateOpcodeResourceGas', () => {
  it('counts a precompile and loading delegated code, as in Hoodi’s 0xffe43a53', () => {
    const opcodes: Opcode[] = [
      { call_frame_id: 0, gas: 132_689, gas_compute: 4_769, gas_address_access: 30_000, gas_state_growth: 97_920 },
      { call_frame_id: 2, gas: 29_611, gas_compute: 29_611 },
    ];
    const frames: IntTransactionCallFrame[] = [
      { call_frame_id: 0, call_type: '', opcode_count: 1_272, gas: 135_689, state_gas: 97_920 },
      { call_frame_id: 1, call_type: 'STATICCALL', opcode_count: 0, gas: 3_000, state_gas: 0 },
      { call_frame_id: 2, call_type: 'STATICCALL', opcode_count: 791, gas: 29_611, state_gas: 0 },
    ];

    expect(split(opcodes, frames)).toEqual({ 'State Growth': 97_920, Compute: 37_380, 'Address Access': 33_000 });
  });

  it('counts a new contract’s code deposit as State Growth before Glamsterdam', () => {
    const opcodes: Opcode[] = [{ call_frame_id: 0, gas: 1_080, gas_compute: 1_080 }];
    const frames: IntTransactionCallFrame[] = [
      { call_frame_id: 0, call_type: 'CREATE', opcode_count: 9, gas: 940_280, state_gas: null },
    ];

    expect(split(opcodes, frames)).toEqual({ 'State Growth': 939_200, Compute: 1_080 });
  });

  it('counts a precompile the transaction calls directly as Compute on both sides of the fork', () => {
    const precompile = {
      call_frame_id: 0,
      call_type: '',
      opcode_count: 0,
      gas: 3_000,
      target_address: `0x${'1'.padStart(40, '0')}`,
    };

    expect(split([], [{ ...precompile, state_gas: null }])).toEqual({ Compute: 3_000 });
    expect(split([], [{ ...precompile, state_gas: 0 }])).toEqual({ Compute: 3_000 });
  });

  it('counts hashing a new contract’s code as Compute from Glamsterdam', () => {
    const opcodes: Opcode[] = [{ call_frame_id: 0, gas: 30, gas_compute: 24, gas_memory: 6 }];
    const frames: IntTransactionCallFrame[] = [
      { call_frame_id: 0, call_type: 'CREATE', opcode_count: 9, gas: 249_432, state_gas: 249_390 },
    ];

    expect(split(opcodes, frames)).toEqual({ 'State Growth': 249_390, Compute: 36, Memory: 6 });
  });

  it('leaves the opcodes alone without frames, or when stored opcode gas exceeds the frame’s', () => {
    const opcodes: Opcode[] = [{ call_frame_id: 0, gas: 500, gas_compute: 500 }];

    expect(split(opcodes, [])).toEqual({ Compute: 500 });
    expect(split(opcodes, [{ call_frame_id: 0, opcode_count: 3, gas: 400, state_gas: null }])).toEqual({
      Compute: 500,
    });
  });
});
