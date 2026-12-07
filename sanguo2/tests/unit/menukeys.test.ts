import { describe, expect, it } from 'vitest';
import { enterBehaviour, nextIndex, stepStage } from '@ui/menuKeys';

describe('FC 式菜单键盘导航', () => {
  it('环形移动光标', () => {
    expect(nextIndex(0, 7, 1)).toBe(1);
    expect(nextIndex(6, 7, 1)).toBe(0);
    expect(nextIndex(0, 7, -1)).toBe(6);
    expect(nextIndex(3, 0, 1)).toBe(0);
    expect(nextIndex(0, 1, -1)).toBe(0);
  });

  it('Esc 退回上一级；Enter 在武将页进入指令页、在指令页下单', () => {
    expect(stepStage('order')).toBe('officer');
    expect(stepStage('officer')).toBe('officer');
    expect(enterBehaviour('officer')).toBe('to-orders');
    expect(enterBehaviour('order')).toBe('submit');
  });
});
