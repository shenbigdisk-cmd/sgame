import { monthlyLedger } from '@client/store';
import { zh } from './format';

/**
 * 月末结算单（第二十一批）。
 *
 * 原版每到月底先弹一张「岁入 / 岁出」清单再进新月。这里做成一张小黑卡：
 * 左边收（金 / 米），右边支（耗粮 / 折兵），下面三行摘要，右下角「确认」。
 */
export function LedgerView() {
  const l = monthlyLedger.value;
  if (!l) return null;
  const isZh = zh();
  const close = () => (monthlyLedger.value = null);

  const rows: Array<{ label: string; value: string; tone?: 'good' | 'bad' | undefined }> = [];
  if (l.goldIn > 0)
    rows.push({ label: isZh ? '收金' : 'Gold', value: `+${l.goldIn}`, tone: 'good' });
  if (l.riceIn > 0)
    rows.push({ label: isZh ? '收米' : 'Rice', value: `+${l.riceIn}`, tone: 'good' });
  if (l.riceOut > 0)
    rows.push({ label: isZh ? '耗粮' : 'Upkeep', value: `-${l.riceOut}`, tone: 'bad' });
  rows.push({
    label: isZh ? '我军兵力' : 'Our troops',
    value: `${l.troopDelta >= 0 ? '+' : ''}${l.troopDelta}`,
    tone: l.troopDelta < 0 ? 'bad' : undefined,
  });
  rows.push({
    label: isZh ? '城池' : 'Cities',
    value: `${l.cityDelta >= 0 ? '+' : ''}${l.cityDelta}`,
    tone: l.cityDelta < 0 ? 'bad' : l.cityDelta > 0 ? 'good' : undefined,
  });

  return (
    <div class="modal-backdrop ledger-backdrop" onClick={close}>
      <div class="ledger" data-testid="ledger" onClick={(e) => e.stopPropagation()}>
        <header class="ledger-head">
          <span class="ledger-title">{isZh ? '月末结算' : 'Month-end'}</span>
          <span class="ledger-date">
            {l.year} 年 {l.month} 月
          </span>
        </header>

        <div class="ledger-rows">
          {rows.map((r) => (
            <div class={`ledger-row ${r.tone ?? ''}`}>
              <span class="ledger-k">{r.label}</span>
              <span class="ledger-v">{r.value}</span>
            </div>
          ))}
          <div class="ledger-row wide">
            <span class="ledger-k">{isZh ? '天下兵力' : 'World troops'}</span>
            <span class={`ledger-v ${l.worldTroopDelta < 0 ? 'bad' : ''}`}>
              {l.worldTroopDelta >= 0 ? '+' : ''}
              {l.worldTroopDelta}
            </span>
          </div>
        </div>

        {l.highlights.length > 0 && (
          <ul class="ledger-notes">
            {l.highlights.map((h) => (
              <li>{h}</li>
            ))}
          </ul>
        )}

        <div class="ledger-foot">
          <button class="btn primary" data-testid="ledger-ok" onClick={close}>
            {isZh ? '确认' : 'OK'}
          </button>
        </div>
      </div>
    </div>
  );
}
