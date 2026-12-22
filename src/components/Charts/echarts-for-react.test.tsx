import { describe, expect, it, vi } from 'vitest';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import { render } from '@/test-utils';

/** An echarts that finishes drawing when told to */
function fakeEcharts(): { echarts: unknown; finish: () => void; setOption: ReturnType<typeof vi.fn> } {
  const setOption = vi.fn();
  const instances = new Map<Element, object>();
  let finish = (): void => undefined;
  const init = (element: Element): object => {
    const instance = {
      setOption,
      hideLoading: vi.fn(),
      resize: vi.fn(),
      on: (event: string, handler: () => void) => {
        if (event === 'finished') finish = handler;
      },
    };
    instances.set(element, instance);
    return instance;
  };
  const echarts = {
    init,
    dispose: (element: Element) => instances.delete(element),
    // Throws without an element, as echarts does
    getInstanceByDom: (element: Element) => (element.getAttribute('class'), instances.get(element)),
  };
  return { echarts, finish: () => finish(), setOption };
}

const settle = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0));

// patches/echarts-for-react@3.0.6.patch: Vitest fails on the unhandled rejection the unpatched library leaves
describe('echarts-for-react', () => {
  it('leaves a chart alone that unmounts as it finishes initialising', async () => {
    const { echarts, finish, setOption } = fakeEcharts();
    const onChartReady = vi.fn();
    const { unmount } = render(<ReactEChartsCore echarts={echarts} option={{}} onChartReady={onChartReady} />);
    finish();
    unmount();
    await settle();
    expect(setOption).not.toHaveBeenCalled();
    expect(onChartReady).not.toHaveBeenCalled();
  });

  it('draws a chart that stays mounted', async () => {
    const { echarts, finish, setOption } = fakeEcharts();
    render(<ReactEChartsCore echarts={echarts} option={{ series: [] }} />);
    finish();
    await settle();
    expect(setOption).toHaveBeenCalledWith({ series: [] }, expect.anything());
  });
});
