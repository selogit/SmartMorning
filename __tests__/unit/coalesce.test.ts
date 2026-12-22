import { coalesced } from '../../src/shared/coalesce';

const gate = () => {
  let open = () => {};
  const wait = new Promise<void>(r => (open = r));
  return { open, wait };
};

describe('coalesced', () => {
  it('wywołania w trakcie pracy dają jedno dodatkowe uruchomienie i zachowują „force”', async () => {
    const g = gate();
    const runs: boolean[] = [];
    const refresh = coalesced(async (force: boolean) => {
      runs.push(force);
      if (runs.length === 1) await g.wait;
    });
    const all = [refresh(false), refresh(true), refresh(false)];
    g.open();
    await Promise.all(all);
    expect(runs).toEqual([false, true]);
  });

  it('po błędzie można uruchomić ponownie', async () => {
    let n = 0;
    const refresh = coalesced(async () => {
      if (++n === 1) throw new Error('raz');
    });
    await expect(refresh()).rejects.toThrow('raz');
    await refresh();
    expect(n).toBe(2);
  });
});
